import { Prisma } from "@prisma/client";
import prisma from "../lib/prisma.js";

const Decimal = Prisma.Decimal;
const MAX_TOTAL = new Decimal("9999999999999999.99");
const includeSale = { items: { orderBy: { id: "asc" } }, invoice: true };
export class BusinessError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
const fail = (status, message, details) => { throw new BusinessError(status, message, details); };
export const currency = () => {
  const value = process.env.SALES_CURRENCY || "PKR";
  if (!/^[A-Z]{3}$/.test(value)) throw new Error("SALES_CURRENCY must be three uppercase letters");
  return value;
};
export function totalItems(items) {
  return items.reduce((total, item) => total.plus(item.lineTotal), new Decimal(0));
}
export function invoiceSummary(invoice) {
  const paid = invoice.payments.filter((p) => !p.reversedAt)
    .reduce((total, p) => total.plus(p.amount), new Decimal(0));
  const balance = new Decimal(invoice.total).minus(paid);
  return { ...invoice, paidAmount: paid.toFixed(2), balanceDue: balance.toFixed(2),
    paymentStatus: balance.isZero() ? "PAID" : paid.isZero() ? "UNPAID" : "PARTIALLY_PAID" };
}
const invoiceInclude = { sale: { include: { items: { orderBy: { id: "asc" } } } }, payments: { orderBy: { id: "asc" } } };
export async function getInvoice(id, db = prisma) {
  const invoice = await db.invoice.findUnique({ where: { id }, include: invoiceInclude });
  if (!invoice) fail(404, "Invoice not found");
  return invoiceSummary(invoice);
}
export async function getSale(id, db = prisma) {
  const sale = await db.sale.findUnique({ where: { id }, include: includeSale });
  if (!sale) fail(404, "Sale not found");
  return { ...sale, total: totalItems(sale.items).toFixed(2) };
}
async function lockSale(tx, id) {
  const rows = await tx.$queryRaw`SELECT id FROM "Sale" WHERE id = ${id} FOR UPDATE`;
  if (!rows.length) fail(404, "Sale not found");
  return getSale(id, tx);
}
async function activeCustomer(tx, id) {
  // Also serializes customer edits/archiving with confirmation.
  const rows = await tx.$queryRaw`SELECT * FROM "Customer" WHERE id = ${id} FOR UPDATE`;
  if (!rows.length) fail(404, "Customer not found");
  if (!rows[0].active) fail(409, "Customer is archived");
  return rows[0];
}
async function makeItems(tx, items) {
  const products = await tx.product.findMany({ where: { id: { in: items.map((i) => i.productId) } } });
  const byId = new Map(products.map((p) => [p.id, p]));
  const result = items.map((item) => {
    const product = byId.get(item.productId);
    if (!product) fail(404, `Product ${item.productId} not found`);
    const unitPrice = new Decimal(item.unitPrice);
    const lineTotal = unitPrice.mul(String(item.quantity)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    return { ...item, unitPrice, lineTotal, productName: product.name, unit: product.unit };
  });
  if (totalItems(result).gt(MAX_TOTAL)) fail(400, "Sale total exceeds the supported amount");
  return result;
}
export async function createSale(input, userId) {
  return prisma.$transaction(async (tx) => {
    await activeCustomer(tx, input.customerId);
    const items = await makeItems(tx, input.items);
    const sale = await tx.sale.create({ data: { customerId: input.customerId, note: input.note,
      currency: currency(), createdById: userId, items: { create: items } } });
    return getSale(sale.id, tx);
  });
}
export async function updateSale(id, input) {
  return prisma.$transaction(async (tx) => {
    const sale = await lockSale(tx, id);
    if (sale.status !== "DRAFT") fail(409, "Only draft sales can be edited");
    await activeCustomer(tx, input.customerId);
    const items = await makeItems(tx, input.items);
    await tx.saleItem.deleteMany({ where: { saleId: id } });
    await tx.sale.update({ where: { id }, data: { customerId: input.customerId,
      note: input.note ?? null, items: { create: items } } });
    return getSale(id, tx);
  });
}
export async function cancelSale(id) {
  return prisma.$transaction(async (tx) => {
    const sale = await lockSale(tx, id);
    if (sale.status === "CONFIRMED") fail(409, "Confirmed sales require a return/credit workflow and cannot be cancelled");
    await tx.sale.update({ where: { id }, data: { status: "CANCELLED" } });
    return getSale(id, tx);
  });
}
function samePayment(existing, input) {
  return new Decimal(existing.amount).eq(input.amount) && existing.method === input.method
    && existing.reference === (input.reference ?? null)
    && (!input.paidAt || existing.paidAt.getTime() === new Date(input.paidAt).getTime());
}
async function recordPayment(tx, invoiceId, input, userId) {
  const rows = await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${invoiceId} FOR UPDATE`;
  if (!rows.length) fail(404, "Invoice not found");
  const existing = await tx.payment.findUnique({ where: { invoiceId_idempotencyKey: {
    invoiceId, idempotencyKey: input.idempotencyKey } } });
  if (existing) {
    if (!samePayment(existing, input)) fail(409, "Idempotency key was already used for a different payment");
    return existing;
  }
  const invoice = await getInvoice(invoiceId, tx);
  if (new Decimal(input.amount).gt(invoice.balanceDue)) fail(409, "Payment exceeds the outstanding balance");
  return tx.payment.create({ data: { invoiceId, amount: input.amount, method: input.method,
    reference: input.reference, idempotencyKey: input.idempotencyKey,
    paidAt: input.paidAt ? new Date(input.paidAt) : new Date(), recordedById: userId } });
}
export async function confirmSale(id, input, userId) {
  return prisma.$transaction(async (tx) => {
    const sale = await lockSale(tx, id);
    if (sale.status === "CANCELLED") fail(409, "Cancelled sales cannot be confirmed");
    if (sale.status === "CONFIRMED") {
      if (input.dueDate && sale.invoice.dueDate?.toISOString().slice(0, 10) !== input.dueDate) {
        fail(409, "Sale is already confirmed with a different due date");
      }
      if (input.payment) {
        const payment = await tx.payment.findUnique({ where: { invoiceId_idempotencyKey: {
          invoiceId: sale.invoice.id, idempotencyKey: input.payment.idempotencyKey } } });
        if (!payment || !samePayment(payment, input.payment)) {
          fail(409, "Sale is already confirmed; record new payments on its invoice");
        }
      }
      return { ...sale, invoice: await getInvoice(sale.invoice.id, tx) };
    }
    const customer = await activeCustomer(tx, sale.customerId);
    // Every stock-out writer must take these same locks, in this order.
    const productIds = sale.items.map((i) => i.productId);
    const products = await tx.$queryRaw`
      SELECT * FROM "Product" WHERE id IN (${Prisma.join(productIds)}) ORDER BY id FOR UPDATE
    `;
    const shortages = [];
    for (const item of sale.items) {
      const product = products.find((p) => p.id === item.productId);
      if (product.unit !== item.unit) fail(409, "A product unit changed; edit the draft before confirming");
      const stock = await tx.productMovement.aggregate({ where: { productId: item.productId }, _sum: { quantity: true } });
      const available = stock._sum.quantity ?? 0;
      if (item.quantity > available) shortages.push({ productId: item.productId,
        product: product.name, required: item.quantity, available, unit: product.unit });
    }
    if (shortages.length) fail(409, "Not enough finished product stock", { shortages });
    for (const item of sale.items) {
      await tx.productMovement.create({ data: { productId: item.productId, saleItemId: item.id,
        type: "SALE", quantity: -item.quantity, note: sale.number } });
    }
    const invoice = await tx.invoice.create({ data: { saleId: id, customerName: customer.name,
      customerPhone: customer.phone, customerEmail: customer.email, billingAddress: customer.billingAddress,
      currency: sale.currency, total: sale.total,
      dueDate: input.dueDate ? new Date(input.dueDate) : null } });
    await tx.sale.update({ where: { id }, data: { status: "CONFIRMED", confirmedAt: new Date(), confirmedById: userId } });
    if (input.payment) await recordPayment(tx, invoice.id, input.payment, userId);
    return { ...await getSale(id, tx), invoice: await getInvoice(invoice.id, tx) };
  }, { maxWait: 10000, timeout: 20000 });
}
export async function addPayment(invoiceId, input, userId) {
  return prisma.$transaction((tx) => recordPayment(tx, invoiceId, input, userId));
}
export async function reversePayment(id, reason, userId) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { id } });
    if (!payment) fail(404, "Payment not found");
    await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${payment.invoiceId} FOR UPDATE`;
    const current = await tx.payment.findUnique({ where: { id } });
    if (current.reversedAt) {
      if (current.reversalReason !== reason) fail(409, "Payment was already reversed with a different reason");
      return current;
    }
    return tx.payment.update({ where: { id }, data: {
      reversedAt: new Date(), reversalReason: reason, reversedById: userId,
    } });
  });
}
export function pagination(query) {
  return { skip: (query.page - 1) * query.pageSize, take: query.pageSize };
}
export function dateFilter(query) {
  return { ...(query.from ? { gte: new Date(query.from) } : {}),
    ...(query.to ? { lt: new Date(new Date(query.to).getTime() + 86400000) } : {}) };
}
export async function customerBalance(id) {
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) fail(404, "Customer not found");
  const invoices = await prisma.invoice.findMany({ where: { sale: { customerId: id } }, include: { payments: true } });
  const balances = {};
  for (const invoice of invoices) {
    balances[invoice.currency] = new Decimal(balances[invoice.currency] ?? 0)
      .plus(invoiceSummary(invoice).balanceDue).toFixed(2);
  }
  return { ...customer, balances };
}
