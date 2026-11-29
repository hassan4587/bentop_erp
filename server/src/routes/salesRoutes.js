import { Router } from "express";
import prisma from "../lib/prisma.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { customerSchema, updateCustomerSchema, saleSchema, confirmSchema, paymentSchema,
  reversalSchema, idSchema, listSchema } from "../validations/sales.js";
import { BusinessError, createSale, updateSale, getSale, cancelSale, confirmSale,
  getInvoice, addPayment, reversePayment, customerBalance, pagination, dateFilter,
  totalItems, invoiceSummary } from "../services/salesService.js";

function router() {
  const result = Router();
  result.param("id", (req, res, next, value) => {
    const parsed = idSchema.safeParse(value);
    if (!parsed.success) return res.status(400).json({ error: "Invalid ID" });
    req.recordId = parsed.data;
    next();
  });
  return result;
}
function list(req, res, next) {
  const parsed = listSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Invalid query", details: parsed.error.issues });
  req.filters = parsed.data;
  next();
}
function finish(router) {
  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof BusinessError) return res.status(error.status).json({ error: error.message, ...error.details });
    if (error.code === "P2025") return res.status(404).json({ error: "Record not found" });
    if (error.code === "P2003" || error.code === "P2002") return res.status(409).json({ error: "Record conflicts with existing data" });
    console.error(error);
    res.status(500).json({ error: "Sales operation failed" });
  });
  return router;
}
function page(data, query) {
  return { data, page: query.page, pageSize: query.pageSize };
}

const customers = router();
customers.post("/", validate(customerSchema), async (req, res) => {
  res.status(201).json(await prisma.customer.create({ data: req.body }));
});
customers.get("/", list, async (req, res) => {
  const q = req.filters;
  const data = await prisma.customer.findMany({ where: q.search ? { name: { contains: q.search, mode: "insensitive" } } : {},
    orderBy: [{ name: "asc" }, { id: "asc" }], ...pagination(q) });
  res.json(page(data, q));
});
customers.get("/:id", async (req, res) => res.json(await customerBalance(req.recordId)));
customers.put("/:id", validate(updateCustomerSchema), async (req, res) => {
  res.json(await prisma.customer.update({ where: { id: req.recordId }, data: req.body }));
});
export const customerRouter = finish(customers);

const sales = router();
sales.post("/", validate(saleSchema), async (req, res) => res.status(201).json(await createSale(req.body, req.user.userId)));
sales.get("/", list, async (req, res) => {
  const q = req.filters;
  const data = await prisma.sale.findMany({ where: { customerId: q.customerId, status: q.status,
    createdAt: dateFilter(q), ...(q.search ? { number: { contains: q.search, mode: "insensitive" } } : {}) },
    include: { items: true, invoice: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...pagination(q) });
  res.json(page(data.map((sale) => ({ ...sale, total: totalItems(sale.items).toFixed(2) })), q));
});
sales.get("/:id", async (req, res) => res.json(await getSale(req.recordId)));
sales.put("/:id", validate(saleSchema), async (req, res) => res.json(await updateSale(req.recordId, req.body)));
sales.post("/:id/cancel", async (req, res) => res.json(await cancelSale(req.recordId)));
sales.post("/:id/confirm", validate(confirmSchema), async (req, res) => res.json(await confirmSale(req.recordId, req.body, req.user.userId)));
export const salesRouter = finish(sales);

const invoices = router();
invoices.get("/", list, async (req, res) => {
  const q = req.filters;
  const data = await prisma.invoice.findMany({ where: { sale: { customerId: q.customerId }, issuedAt: dateFilter(q),
    ...(q.search ? { number: { contains: q.search, mode: "insensitive" } } : {}) },
    include: { payments: true }, orderBy: [{ issuedAt: "desc" }, { id: "desc" }], ...pagination(q) });
  res.json(page(data.map(invoiceSummary), q));
});
invoices.get("/:id", async (req, res) => res.json(await getInvoice(req.recordId)));
invoices.post("/:id/payments", validate(paymentSchema), async (req, res) => {
  res.status(201).json(await addPayment(req.recordId, req.body, req.user.userId));
});
export const invoiceRouter = finish(invoices);

const payments = router();
payments.post("/:id/reverse", validate(reversalSchema), async (req, res) => {
  res.json(await reversePayment(req.recordId, req.body.reason, req.user.userId));
});
export const paymentRouter = finish(payments);
