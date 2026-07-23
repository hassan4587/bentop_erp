import { z } from "zod";

export const createProductSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(100),
  unit: z.string().trim().min(1, "unit is required").max(20),
});

export const updateProductSchema = createProductSchema.partial();

export const bomItemSchema = z.object({
  rawMaterialId: z.number().int().positive("rawMaterialId is required"),
  quantityPerUnit: z
    .number()
    .positive("quantityPerUnit must be greater than 0"),
});
