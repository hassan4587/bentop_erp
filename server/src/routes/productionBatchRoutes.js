import express from "express";
import prisma from "../lib/prisma.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { createBatchSchema } from "../validations/productionBatch.js";

const router = express.Router();

router.post("/", validate(createBatchSchema), async (req, res) => {
  try {
    const { productId, quantity, note } = req.body;

    const batch = await prisma.$transaction(async (tx) => {
      // Serialize finished stock changes with sales confirmations.
      const products = await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} FOR UPDATE`;
      if (!products.length) throw new Error("PRODUCT_NOT_FOUND");
      // 1. Fetch the product's recipe
      const bomItems = await tx.bomItem.findMany({
        where: { productId },
        include: { rawMaterial: true },
      });

      if (bomItems.length === 0) {
        const err = new Error("NO_RECIPE");
        throw err;
      }

      // 2. Lock every raw material row involved, in a consistent order
      //    (locking in a consistent order — here, by id — avoids two concurrent
      //    batches locking the same rows in opposite order and deadlocking each other)
      const rawMaterialIds = bomItems
        .map((b) => b.rawMaterialId)
        .sort((a, b) => a - b);

      await tx.$queryRaw`
        SELECT * FROM "RawMaterial" WHERE id = ANY(${rawMaterialIds}) ORDER BY id FOR UPDATE
      `;

      // 3. Calculate required quantity of each raw material, and check stock
      const shortages = [];
      const requiredByMaterial = [];

      for (const item of bomItems) {
        const required = item.quantityPerUnit * quantity;

        const existingMovements = await tx.stockMovement.findMany({
          where: { rawMaterialId: item.rawMaterialId },
        });
        const currentStock = existingMovements.reduce(
          (sum, m) => sum + m.quantity,
          0,
        );

        if (required > currentStock) {
          shortages.push({
            rawMaterial: item.rawMaterial.name,
            required,
            available: currentStock,
            unit: item.rawMaterial.unit,
          });
        }

        requiredByMaterial.push({
          rawMaterialId: item.rawMaterialId,
          required,
        });
      }

      if (shortages.length > 0) {
        const err = new Error("INSUFFICIENT_STOCK");
        err.shortages = shortages;
        throw err;
      }

      // 4. All good — consume each raw material
      for (const req of requiredByMaterial) {
        await tx.stockMovement.create({
          data: {
            rawMaterialId: req.rawMaterialId,
            type: "CONSUMPTION",
            quantity: -req.required,
            note: `Used in production batch (product #${productId})`,
          },
        });
      }

      // 5. Add the finished goods
      await tx.productMovement.create({
        data: {
          productId,
          type: "PRODUCTION",
          quantity,
          note: note || "Production batch",
        },
      });

      // 6. Record the batch itself
      return tx.productionBatch.create({
        data: { productId, quantity, note },
      });
    });

    res.status(201).json(batch);
  } catch (error) {
    if (error.message === "PRODUCT_NOT_FOUND") {
      return res.status(404).json({ error: "Product not found" });
    }
    if (error.message === "NO_RECIPE") {
      return res
        .status(400)
        .json({ error: "This product has no recipe (BOM) defined yet" });
    }
    if (error.message === "INSUFFICIENT_STOCK") {
      return res.status(409).json({
        error: "Not enough raw material stock to produce this batch",
        shortages: error.shortages,
      });
    }
    console.error(error);
    res.status(500).json({ error: "Failed to create production batch" });
  }
});

// LIST batch history for a product
router.get("/product/:productId", async (req, res) => {
  try {
    const productId = Number(req.params.productId);
    const batches = await prisma.productionBatch.findMany({
      where: { productId },
      orderBy: { createdAt: "desc" },
    });
    res.json(batches);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to fetch batch history" });
  }
});

export default router;
