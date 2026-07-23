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

      const movement = await prisma.$transaction(async (tx) => {
        // Lock this specific raw material row until the transaction ends.
        // Any other transaction trying to lock the same row will wait here.
        const locked = await tx.$queryRaw`
        SELECT * FROM "RawMaterial" WHERE id = ${rawMaterialId} FOR UPDATE
      `;
        const material = locked[0];

        if (!material) {
          const err = new Error("NOT_FOUND");
          throw err;
        }

        // Now that we hold the lock, this read reflects the true current state —
        // no other transaction can sneak in a write between this and our create() below.
        const movements = await tx.stockMovement.findMany({
          where: { rawMaterialId },
        });
        const currentStock = movements.reduce((sum, m) => sum + m.quantity, 0);

        const signedQuantity = type === "PURCHASE" ? quantity : -quantity;

        if (type === "CONSUMPTION" && quantity > currentStock) {
          const err = new Error(
            `Cannot consume ${quantity} ${material.unit} — only ${currentStock} ${material.unit} available`,
          );
          err.code = "INSUFFICIENT_STOCK";
          throw err;
        }

        return tx.stockMovement.create({
          data: { rawMaterialId, type, quantity: signedQuantity, note },
        });
      });

      res.status(201).json(movement);
    } catch (error) {
      if (error.message === "NOT_FOUND") {
        return res.status(404).json({ error: "Raw material not found" });
      }
      if (error.code === "INSUFFICIENT_STOCK") {
        return res.status(409).json({ error: error.message });
      }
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
