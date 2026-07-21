import { z } from "zod";

export const createRawMaterialSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(100),
  unit: z.string().trim().min(1, "unit is required").max(20),
  reorderLevel: z
    .number()
    .nonnegative("reorderLevel cannot be negative")
    .optional(),
});

export const updateRawMaterialSchema = createRawMaterialSchema.partial();
