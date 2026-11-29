import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";

// Never fall back to DATABASE_URL: this suite destroys only an explicitly selected test DB.
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith("_test")) {
  throw new Error("Set TEST_DATABASE_URL to a dedicated PostgreSQL database whose name ends in _test (its data will be cleared)");
}
process.env.DATABASE_URL = testUrl;
process.env.JWT_SECRET = "sales-integration-test-secret";
process.env.SALES_CURRENCY = "PKR";
const { default: prisma } = await import("../src/lib/prisma.js");
const { default: app } = await import("../app.js");
let server, base, cookie, user, customer, product;
async function api(method, path, body, authenticated = true) {
  const response = await fetch(`${base}/api${path}`, { method,
    headers: { "Content-Type": "application/json", ...(authenticated ? { Cookie: cookie } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}
async function ok(method, path, body, status = 200) {
  const response = await api(method, path, body);
  assert.equal(response.status, status, JSON.stringify(response.body));
  return response.body;
}
async function draft(quantity = 2, price = "12.50", customerId = customer.id, items) {
  return ok("POST", "/sales", { customerId,
    items: items ?? [{ productId: product.id, quantity, unitPrice: price }] }, 201);
}
async function stock() {
  return (await ok("GET", `/products/${product.id}`)).currentStock;
}
const payment = (amount, key = "payment-0001") => ({ amount, method: "CASH", idempotencyKey: key });
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE "Payment", "Invoice", "ProductMovement", "SaleItem", "Sale", "Customer", "ProductionBatch", "BomItem", "StockMovement", "Product", "RawMaterial", "User" RESTART IDENTITY CASCADE');
  user = await prisma.user.create({ data: { email: "test@example.com", passwordHash: "unused" } });
  cookie = `token=${jwt.sign({ userId: user.id, email: user.email }, process.env.JWT_SECRET)}`;
  customer = await prisma.customer.create({ data: { name: "Juice Shop", billingAddress: "Main Road" } });
  product = await prisma.product.create({ data: { name: "Mango bottle", unit: "bottle" } });
  await prisma.productMovement.create({ data: { productId: product.id, type: "PRODUCTION", quantity: 10 } });
});

test("all new API areas require authentication; IDs and inputs are validated", async () => {
  for (const path of ["/customers", "/sales", "/invoices", "/payments/1/reverse"]) {
    assert.equal((await api(path.includes("reverse") ? "POST" : "GET", path, undefined, false)).status, 401);
  }
  assert.equal((await api("GET", "/sales/not-an-id")).status, 400);
  assert.equal((await api("GET", "/sales?pageSize=101")).status, 400);
  assert.equal((await api("POST", "/sales", { customerId: customer.id, items: [] })).status, 400);
  for (const [quantity, unitPrice] of [[0, "1"], [-1, "1"], [1, "-1"], [1, "1.001"]]) {
    assert.equal((await api("POST", "/sales", { customerId: customer.id,
      items: [{ productId: product.id, quantity, unitPrice }] })).status, 400);
  }
  const item = { productId: product.id, quantity: 1, unitPrice: "1" };
  assert.equal((await api("POST", "/sales", { customerId: customer.id, items: [item, item] })).status, 400);
  assert.equal((await api("POST", "/sales", { customerId: customer.id, items: [item], total: 0 })).status, 400);
  assert.equal((await api("POST", "/sales", { customerId: 99999, items: [item] })).status, 404);
  assert.equal((await api("POST", "/sales", { customerId: customer.id, items: [{ ...item, productId: 99999 }] })).status, 404);
});

test("customer create, update, archive and balances", async () => {
  const c = await ok("POST", "/customers", { name: "  Retailer  ", email: "shop@example.com" }, 201);
  assert.equal(c.name, "Retailer");
  await ok("PUT", `/customers/${c.id}`, { active: false });
  assert.equal((await api("POST", "/sales", { customerId: c.id,
    items: [{ productId: product.id, quantity: 1, unitPrice: 10 }] })).status, 409);
  assert.deepEqual((await ok("GET", `/customers/${c.id}`)).balances, {});
  assert.equal((await api("PUT", `/customers/${c.id}`, { name: "" })).status, 400);
  assert.equal((await api("GET", "/customers/99999")).status, 404);
});

test("draft creation/edit/cancellation has no inventory or invoice effect", async () => {
  const sale = await draft();
  assert.match(sale.number, /^SAL-\d+$/);
  assert.equal(sale.total, "25.00");
  assert.equal(sale.status, "DRAFT");
  assert.equal(sale.invoice, null);
  const edited = await ok("PUT", `/sales/${sale.id}`, { customerId: customer.id,
    items: [{ productId: product.id, quantity: 3, unitPrice: "0.10" }] });
  assert.equal(edited.total, "0.30");
  assert.equal(await stock(), 10);
  await ok("POST", `/sales/${sale.id}/cancel`);
  await ok("POST", `/sales/${sale.id}/cancel`);
  assert.equal((await api("POST", `/sales/${sale.id}/confirm`, {})).status, 409);
  assert.equal(await prisma.invoice.count(), 0);
});

test("confirmation posts one linked stock-out and immutable invoice; payment does not consume raw materials", async () => {
  const material = await prisma.rawMaterial.create({ data: { name: "Sugar", unit: "kg" } });
  await prisma.stockMovement.create({ data: { rawMaterialId: material.id, type: "PURCHASE", quantity: 20 } });
  const sale = await draft(3, "10.00");
  const confirmed = await ok("POST", `/sales/${sale.id}/confirm`, {});
  assert.equal(confirmed.status, "CONFIRMED");
  assert.equal(confirmed.confirmedById, user.id);
  assert.equal(confirmed.invoice.balanceDue, "30.00");
  assert.match(confirmed.invoice.number, /^INV-\d+$/);
  assert.equal(await stock(), 7);
  const movement = await prisma.productMovement.findUnique({ where: { saleItemId: sale.items[0].id } });
  assert.equal(movement.quantity, -3);
  assert.equal(movement.type, "SALE");
  await ok("POST", `/invoices/${confirmed.invoice.id}/payments`, payment("30"), 201);
  assert.equal(await stock(), 7);
  assert.equal((await prisma.stockMovement.aggregate({ _sum: { quantity: true } }))._sum.quantity, 20);
  await ok("PUT", `/customers/${customer.id}`, { name: "New name", billingAddress: "New address" });
  await ok("PUT", `/products/${product.id}`, { name: "Renamed juice" });
  const invoice = await ok("GET", `/invoices/${confirmed.invoice.id}`);
  assert.equal(invoice.customerName, "Juice Shop");
  assert.equal(invoice.billingAddress, "Main Road");
  assert.equal(invoice.sale.items[0].productName, "Mango bottle");
  assert.equal(invoice.paymentStatus, "PAID");
  assert.equal((await api("POST", `/sales/${sale.id}/cancel`)).status, 409);
  assert.equal((await api("PUT", `/sales/${sale.id}`, { customerId: customer.id,
    items: [{ productId: product.id, quantity: 1, unitPrice: "1" }] })).status, 409);
  assert.equal((await api("DELETE", `/products/${product.id}`)).status, 409);
});

test("shortage rolls back entire multi-product confirmation", async () => {
  const other = await prisma.product.create({ data: { name: "Orange", unit: "bottle" } });
  const sale = await draft(1, "1", customer.id, [
    { productId: product.id, quantity: 2, unitPrice: "10" },
    { productId: other.id, quantity: 1, unitPrice: "10" },
  ]);
  const response = await api("POST", `/sales/${sale.id}/confirm`, {});
  assert.equal(response.status, 409);
  assert.equal(response.body.shortages[0].productId, other.id);
  assert.equal(await stock(), 10);
  assert.equal(await prisma.invoice.count(), 0);
  assert.equal((await ok("GET", `/sales/${sale.id}`)).status, "DRAFT");
});

test("failure after stock writes rolls back invoice, sale and movements", async () => {
  const sale = await draft(2, "10");
  assert.equal((await api("POST", `/sales/${sale.id}/confirm`, { payment: payment("21") })).status, 409);
  assert.equal(await stock(), 10);
  assert.equal(await prisma.invoice.count(), 0);
  assert.equal(await prisma.payment.count(), 0);
  assert.equal((await ok("GET", `/sales/${sale.id}`)).status, "DRAFT");
});

test("simultaneous confirmations of the same sale post once", async () => {
  const sale = await draft(2, "10");
  const results = await Promise.all(Array.from({ length: 4 }, () => api("POST", `/sales/${sale.id}/confirm`, {})));
  assert.ok(results.every((r) => r.status === 200), JSON.stringify(results));
  assert.equal(new Set(results.map((r) => r.body.invoice.id)).size, 1);
  assert.equal(await stock(), 8);
  assert.equal(await prisma.invoice.count(), 1);
  assert.equal(await prisma.productMovement.count({ where: { type: "SALE" } }), 1);
});

test("different customers concurrently buying the last stock cannot oversell", async () => {
  const otherCustomer = await prisma.customer.create({ data: { name: "Second customer" } });
  const a = await draft(7, "10");
  const b = await draft(7, "10", otherCustomer.id);
  const results = await Promise.all([a, b].map((s) => api("POST", `/sales/${s.id}/confirm`, {})));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(await stock(), 3);
  assert.equal(await prisma.invoice.count(), 1);
});

test("opposite product line ordering does not deadlock concurrent sales", async () => {
  const second = await prisma.product.create({ data: { name: "Orange", unit: "bottle" } });
  await prisma.productMovement.create({ data: { productId: second.id, type: "PRODUCTION", quantity: 10 } });
  const otherCustomer = await prisma.customer.create({ data: { name: "Second customer" } });
  const items = [product, second].map((p) => ({ productId: p.id, quantity: 2, unitPrice: "1" }));
  const a = await draft(1, "1", customer.id, items);
  const b = await draft(1, "1", otherCustomer.id, [...items].reverse());
  const results = await Promise.all([a, b].map((s) => api("POST", `/sales/${s.id}/confirm`, {})));
  assert.ok(results.every((r) => r.status === 200), JSON.stringify(results));
  assert.equal(await stock(), 6);
});

test("cash confirmation retries do not duplicate payment; changed retry is rejected", async () => {
  const sale = await draft(2, "10");
  const body = { payment: payment("20"), dueDate: "2026-12-31" };
  const results = await Promise.all([api("POST", `/sales/${sale.id}/confirm`, body), api("POST", `/sales/${sale.id}/confirm`, body)]);
  assert.ok(results.every((r) => r.status === 200), JSON.stringify(results));
  assert.equal(await prisma.payment.count(), 1);
  assert.equal(await stock(), 8);
  assert.equal((await api("POST", `/sales/${sale.id}/confirm`, { payment: payment("10", "different-key") })).status, 409);
  assert.equal((await api("POST", `/sales/${sale.id}/confirm`, { dueDate: "2027-01-01" })).status, 409);
});

test("partial payments, balances and audited reversals", async () => {
  const sale = await draft(2, "10");
  const { invoice } = await ok("POST", `/sales/${sale.id}/confirm`, {});
  const first = await ok("POST", `/invoices/${invoice.id}/payments`, payment("5.25"), 201);
  let current = await ok("GET", `/invoices/${invoice.id}`);
  assert.equal(current.paymentStatus, "PARTIALLY_PAID");
  assert.equal(current.balanceDue, "14.75");
  assert.equal((await ok("GET", `/customers/${customer.id}`)).balances.PKR, "14.75");
  await ok("POST", `/payments/${first.id}/reverse`, { reason: "Entered twice" });
  await ok("POST", `/payments/${first.id}/reverse`, { reason: "Entered twice" });
  current = await ok("GET", `/invoices/${invoice.id}`);
  assert.equal(current.balanceDue, "20.00");
  assert.equal(current.payments[0].reversedById, user.id);
  assert.equal(current.payments[0].reversalReason, "Entered twice");
  // Retrying the original payment must not reactivate a reversed payment.
  await ok("POST", `/invoices/${invoice.id}/payments`, payment("5.25"), 201);
  assert.equal((await ok("GET", `/invoices/${invoice.id}`)).balanceDue, "20.00");
  await ok("POST", `/invoices/${invoice.id}/payments`, payment("20", "replacement-key"), 201);
  assert.equal((await ok("GET", `/invoices/${invoice.id}`)).paymentStatus, "PAID");
  assert.equal(await stock(), 8);
});

test("concurrent payment retries post once and conflicting reuse fails", async () => {
  const sale = await draft(2, "10");
  const { invoice } = await ok("POST", `/sales/${sale.id}/confirm`, {});
  const results = await Promise.all(Array.from({ length: 4 }, () => api("POST", `/invoices/${invoice.id}/payments`, payment("10"))));
  assert.ok(results.every((r) => r.status === 201), JSON.stringify(results));
  assert.equal(await prisma.payment.count(), 1);
  assert.equal((await api("POST", `/invoices/${invoice.id}/payments`, payment("11"))).status, 409);
  assert.equal((await api("POST", `/invoices/${invoice.id}/payments`, payment("0"))).status, 400);
  assert.equal((await api("POST", `/invoices/${invoice.id}/payments`, { ...payment("1", "future-key"), paidAt: "2999-01-01T00:00:00Z" })).status, 400);
});

test("concurrent different payments cannot overpay", async () => {
  const sale = await draft(2, "10");
  const { invoice } = await ok("POST", `/sales/${sale.id}/confirm`, {});
  const results = await Promise.all(["payment-key-a", "payment-key-b"].map((key) => api("POST", `/invoices/${invoice.id}/payments`, payment("15", key))));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await ok("GET", `/invoices/${invoice.id}`)).balanceDue, "5.00");
});

test("archived customers and changed product units block draft confirmation", async () => {
  const sale = await draft();
  await ok("PUT", `/customers/${customer.id}`, { active: false });
  assert.equal((await api("POST", `/sales/${sale.id}/confirm`, {})).status, 409);
  await ok("PUT", `/customers/${customer.id}`, { active: true });
  await ok("PUT", `/products/${product.id}`, { unit: "carton" });
  assert.equal((await api("POST", `/sales/${sale.id}/confirm`, {})).status, 409);
  assert.equal(await stock(), 10);
});

test("decimal rounding, zero-price products and existing fractional quantities", async () => {
  const sale = await draft(0.5, "0.01");
  assert.equal(sale.total, "0.01");
  await ok("POST", `/sales/${sale.id}/confirm`, {});
  assert.equal(await stock(), 9.5);
  const free = await draft(1, "0");
  const { invoice } = await ok("POST", `/sales/${free.id}/confirm`, {});
  assert.equal(invoice.balanceDue, "0.00");
  assert.equal(invoice.paymentStatus, "PAID");
});

test("paginated sales and invoices support customer, status and date filters", async () => {
  const a = await draft();
  await draft();
  await ok("POST", `/sales/${a.id}/confirm`, {});
  const list = await ok("GET", `/sales?customerId=${customer.id}&status=CONFIRMED&pageSize=1`);
  assert.equal(list.data.length, 1);
  assert.equal(list.data[0].id, a.id);
  assert.equal((await ok("GET", "/invoices?from=2000-01-01&to=2000-01-02")).data.length, 0);
  assert.equal((await api("GET", "/sales?from=2026-12-31&to=2026-01-01")).status, 400);
});

test("existing purchase -> recipe -> production -> sale flow remains compatible", async () => {
  const material = await ok("POST", "/raw-materials", { name: "Concentrate", unit: "litre" }, 201);
  await ok("POST", `/stock-movement/${material.id}/movements`, { type: "PURCHASE", quantity: 5 }, 201);
  await ok("POST", `/products/${product.id}/bom`, { rawMaterialId: material.id, quantityPerUnit: 0.5 }, 201);
  await ok("POST", "/production-batches", { productId: product.id, quantity: 4 }, 201);
  assert.equal((await ok("GET", `/raw-materials/${material.id}`)).currentStock, 3);
  assert.equal(await stock(), 14);
  const sale = await draft(12, "10");
  await ok("POST", `/sales/${sale.id}/confirm`, {});
  assert.equal(await stock(), 2);
  assert.equal((await ok("GET", `/raw-materials/${material.id}`)).currentStock, 3);
  assert.equal((await ok("GET", `/production-batches/product/${product.id}`)).length, 1);
  assert.equal((await api("POST", "/production-batches", { productId: product.id, quantity: 100 })).status, 409);
  assert.equal(await stock(), 2);
});
