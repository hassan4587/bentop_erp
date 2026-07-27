import { z } from "zod";

export const createBatchSchema = z.object({
  productId: z.number().int().positive("productId is required"),
  quantity: z.number().positive("quantity must be greater than 0"),
  note: z.string().trim().max(500).optional(),
});
