import { test, expect } from "@playwright/test";
import process from "node:process";
import bcrypt from "../../server/node_modules/bcryptjs/index.js";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
const { default: prisma } = await import("../../server/src/lib/prisma.js");
const stamp = Date.now();
const email = `browser-${stamp}@example.com`;
const password = "Test-sales-only-123";
let product, customer;
const customerName = `Browser Retailer ${stamp}`;

test.beforeAll(async () => {
  await prisma.user.create({ data: { email, passwordHash: await bcrypt.hash(password, 10) } });
  const material = await prisma.rawMaterial.create({ data: { name: `Test concentrate ${stamp}`, unit: "litre",
    movements: { create: { type: "PURCHASE", quantity: 100 } } } });
  product = await prisma.product.create({ data: { name: `Test juice ${stamp}`, unit: "bottle",
    bomItems: { create: { rawMaterialId: material.id, quantityPerUnit: 0.5 } } } });
  customer = await prisma.customer.create({ data: { name: `Shortage customer ${stamp}` } });
});
test.afterAll(async () => { await prisma.$disconnect(); });
async function login(page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/raw-materials/);
}

test("production, customer, draft, invoice, payments, retry and reversal", async ({ page }) => {
  await login(page);
  await page.goto(`/products/${product.id}`);
  await page.getByLabel("Quantity (bottle)").fill("20");
  await page.getByRole("button", { name: "Produce", exact: true }).click();
  await expect(page.getByText("20 bottle currently in stock")).toBeVisible();

  await page.getByRole("link", { name: "Customers", exact: true }).click();
  await page.getByRole("link", { name: "Add customer", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill(customerName);
  await page.getByLabel("Billing address").fill("Test main road");
  await page.getByRole("button", { name: "Save customer" }).click();
  await expect(page).toHaveURL(/\/customers$/);
  await page.getByLabel("Search by name").fill(customerName);
  await expect(page.getByRole("link", { name: customerName, exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Sales", exact: true }).click();
  await page.getByRole("link", { name: "New sale", exact: true }).click();
  await page.getByLabel("Customer", { exact: true }).selectOption({ label: customerName });
  await page.getByLabel("Product 1", { exact: true }).selectOption(String(product.id));
  await page.getByLabel("Quantity", { exact: true }).fill("3");
  await page.getByLabel("Unit price", { exact: true }).fill("150");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText("Total: PKR 450.00")).toBeVisible();
  await page.getByRole("link", { name: "Edit draft", exact: true }).click();
  await page.getByLabel("Quantity", { exact: true }).fill("4");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText("Total: PKR 600.00")).toBeVisible();
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Confirm & issue invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/\d+$/);
  const invoiceUrl = page.url();
  await page.screenshot({ path: test.info().outputPath("invoice.png"), fullPage: true });
  await page.getByLabel("Amount (PKR)").fill("150");
  await page.getByRole("button", { name: "Record payment", exact: true }).click();
  await expect(page.getByText("PARTIALLY PAID", { exact: true })).toBeVisible();
  await expect(page.getByText("Outstanding: PKR 450.00")).toBeVisible();

  // Commit the payment server-side but lose its response: reload must retain the request key.
  await page.route("**/api/invoices/*/payments", async (route) => {
    const request = route.request();
    const response = await fetch(request.url().replace("localhost", "127.0.0.1"), {
      method: request.method(), headers: await request.allHeaders(), body: request.postData(),
    });
    expect(response.status).toBe(201);
    await response.text();
    await route.abort("failed");
  }, { times: 1 });
  await page.getByLabel("Amount (PKR)").fill("450");
  await page.getByRole("button", { name: "Record payment", exact: true }).click();
  await expect(page.getByRole("button", { name: "Retry payment" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Retry payment" }).click();
  await expect(page.getByText("This invoice is fully paid.")).toBeVisible();
  const invoiceId = Number(new URL(invoiceUrl).pathname.split("/").pop());
  expect(await prisma.payment.count({ where: { invoiceId } })).toBe(2);

  await page.getByText("Reverse entry", { exact: true }).first().click();
  await page.getByLabel("Reason", { exact: true }).first().fill("Test correction");
  await page.getByRole("button", { name: "Confirm reversal" }).first().click();
  await expect(page.getByText("Outstanding: PKR 150.00")).toBeVisible();
  await expect(page.getByText("REVERSED", { exact: true })).toBeVisible();
  await page.goto(`/products/${product.id}`);
  await expect(page.getByText("16 bottle currently in stock")).toBeVisible();
});

test("insufficient stock keeps the sale in draft and displays shortage", async ({ page }) => {
  await login(page);
  await page.goto("/sales/new");
  await page.getByLabel("Customer", { exact: true }).selectOption(String(customer.id));
  await page.getByLabel("Product 1", { exact: true }).selectOption(String(product.id));
  await page.getByLabel("Quantity", { exact: true }).fill("1000");
  await page.getByLabel("Unit price", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Confirm & issue invoice" }).click();
  await expect(page.getByRole("alert")).toContainText("Not enough finished product stock");
  await expect(page.getByRole("alert")).toContainText("need 1000 bottle");
  await expect(page.getByText("DRAFT", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Cancel draft", exact: true }).click();
  await expect(page.getByText("CANCELLED", { exact: true })).toBeVisible();
});

test("protected routes redirect and customer form fits mobile viewport", async ({ page }) => {
  await page.goto("/sales");
  await expect(page).toHaveURL(/\/login$/);
  await login(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/customers/new");
  await expect(page.getByRole("heading", { name: "New customer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save customer" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
