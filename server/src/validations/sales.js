import { z } from "zod";

export const idSchema = z.coerce.number().int().positive().max(2147483647);
const id = z.number().int().positive().max(2147483647);
const optionalText = (max) => z.string().trim().max(max).nullable().optional();
// Accept numbers for existing clients, but prefer decimal strings for money.
export const moneySchema = z.union([z.string(), z.number().finite()])
  .transform(String)
  .pipe(z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, "Use a nonnegative amount with at most two decimal places"));
export const customerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  phone: optionalText(50),
  email: z.string().trim().email().max(254).nullable().optional(),
  billingAddress: optionalText(1000),
  active: z.boolean().optional(),
}).strict();
export const updateCustomerSchema = customerSchema.partial().refine(
  (value) => Object.keys(value).length > 0, "Provide at least one field",
);
const saleItemSchema = z.object({
  productId: id,
  quantity: z.number().finite().positive().max(1_000_000_000),
  unitPrice: moneySchema,
}).strict();
export const saleSchema = z.object({
  customerId: id,
  note: optionalText(500),
  items: z.array(saleItemSchema).min(1).max(100).refine(
    (items) => new Set(items.map((item) => item.productId)).size === items.length,
    "Each product may appear only once",
  ),
}).strict();
export const paymentSchema = z.object({
  amount: moneySchema.refine((amount) => Number(amount) > 0, "Payment must be positive"),
  method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "OTHER"]),
  reference: optionalText(200),
  idempotencyKey: z.string().trim().min(8).max(100),
  paidAt: z.iso.datetime({ offset: true }).refine(
    (value) => new Date(value).getTime() <= Date.now(), "Payment date cannot be in the future",
  ).optional(),
}).strict();
export const confirmSchema = z.object({
  dueDate: z.iso.date().optional(),
  payment: paymentSchema.optional(),
}).strict();
export const reversalSchema = z.object({ reason: z.string().trim().min(1).max(500) }).strict();
export const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  customerId: idSchema.optional(),
  status: z.enum(["DRAFT", "CONFIRMED", "CANCELLED"]).optional(),
  search: z.string().trim().max(100).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).strict().refine((v) => !v.from || !v.to || v.from <= v.to, "from must not be after to");
