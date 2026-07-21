import express from "express";
import prisma from "../lib/prisma.js";

const router = express.Router();

import { validate } from "../middlewares/validateMiddleware.js";
import { createStockMovementSchema } from "../validations/stockMovement.js";

// RECORD a stock movement for a specific raw material
router.post(
  "/:rawMaterialId/movements",
  validate(createStockMovementSchema),
  async (req, res) => {
    try {
      const rawMaterialId = Number(req.params.rawMaterialId);
      const { type, quantity, note } = req.body;

      const material = await prisma.rawMaterial.findUnique({
        where: { id: rawMaterialId },
      });
      if (!material) {
        return res.status(404).json({ error: "Raw material not found" });
      }

      const signedQuantity = type === "PURCHASE" ? quantity : -quantity;

      const movement = await prisma.stockMovement.create({
        data: { rawMaterialId, type, quantity: signedQuantity, note },
      });

      res.status(201).json(movement);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to record stock movement" });
    }
  },
);
// LIST movement history for a specific raw material
router.get("/:rawMaterialId/movements", async (req, res) => {
  try {
    const rawMaterialId = Number(req.params.rawMaterialId);

    const movements = await prisma.stockMovement.findMany({
      where: { rawMaterialId },
      orderBy: { createdAt: "desc" },
    });

    res.json(movements);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to fetch stock movements" });
  }
});

export default router;
