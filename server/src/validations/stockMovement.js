import { z } from "zod";

export const createStockMovementSchema = z.object({
  type: z.enum(["PURCHASE", "CONSUMPTION", "ADJUSTMENT"], {
    errorMap: () => ({
      message: "type must be PURCHASE or CONSUMPTION or ADJUSTMENT",
    }),
  }),
  quantity: z.number().positive("quantity must be a positive number"),
  note: z.string().trim().max(500).optional(),
});
