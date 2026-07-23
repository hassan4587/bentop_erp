import express from "express";
import prisma from "../lib/prisma.js";
import { validate } from "../middlewares/validateMiddleware.js";
import {
  createProductSchema,
  updateProductSchema,
  bomItemSchema,
} from "../validations/products.js";

const router = express.Router();

// CREATE a product
router.post("/", validate(createProductSchema), async (req, res) => {
  try {
    const { name, unit } = req.body;
    const product = await prisma.product.create({ data: { name, unit } });
    res.status(201).json(product);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to create product" });
  }
});

// LIST all products, with calculated current finished-goods stock
router.get("/", async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      include: { movements: true },
      orderBy: { name: "asc" },
    });

    const result = products.map((p) => {
      const currentStock = p.movements.reduce((sum, m) => sum + m.quantity, 0);
      const { movements, ...rest } = p;
      return { ...rest, currentStock };
    });

    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to fetch products" });
  }
});

// GET one product, with stock + its full recipe (BOM)
router.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        movements: true,
        bomItems: { include: { rawMaterial: true } },
      },
    });

    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }

    const currentStock = product.movements.reduce(
      (sum, m) => sum + m.quantity,
      0,
    );
    const { movements, ...rest } = product;

    res.json({ ...rest, currentStock });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to fetch product" });
  }
});

// UPDATE a product's name/unit
router.put("/:id", validate(updateProductSchema), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const updated = await prisma.product.update({
      where: { id },
      data: req.body,
    });
    res.json(updated);
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Product not found" });
    }
    console.error(error);
    res.status(500).json({ error: "Failed to update product" });
  }
});

// DELETE a product
router.delete("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    await prisma.product.delete({ where: { id } });
    res.status(204).send();
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Product not found" });
    }
    if (error.code === "P2003") {
      return res.status(409).json({
        error:
          "Cannot delete: this product has related records (recipe, stock, or sales history)",
      });
    }
    console.error(error);
    res.status(500).json({ error: "Failed to delete product" });
  }
});

// ---- Bill of Materials (recipe) management ----

// ADD or UPDATE an ingredient in a product's recipe
router.post("/:id/bom", validate(bomItemSchema), async (req, res) => {
  try {
    const productId = Number(req.params.id);
    const { rawMaterialId, quantityPerUnit } = req.body;

    const product = await prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }

    const rawMaterial = await prisma.rawMaterial.findUnique({
      where: { id: rawMaterialId },
    });
    if (!rawMaterial) {
      return res.status(404).json({ error: "Raw material not found" });
    }

    // upsert: create if it doesn't exist, update quantityPerUnit if it does
    const bomItem = await prisma.bomItem.upsert({
      where: { productId_rawMaterialId: { productId, rawMaterialId } },
      update: { quantityPerUnit },
      create: { productId, rawMaterialId, quantityPerUnit },
    });

    res.status(201).json(bomItem);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to update recipe" });
  }
});

// REMOVE an ingredient from a product's recipe
router.delete("/:id/bom/:rawMaterialId", async (req, res) => {
  try {
    const productId = Number(req.params.id);
    const rawMaterialId = Number(req.params.rawMaterialId);

    await prisma.billOfMaterials.delete({
      where: { productId_rawMaterialId: { productId, rawMaterialId } },
    });

    res.status(204).send();
  } catch (error) {
    if (error.code === "P2025") {
      return res
        .status(404)
        .json({ error: "This ingredient is not part of the recipe" });
    }
    console.error(error);
    res.status(500).json({ error: "Failed to remove ingredient" });
  }
});

export default router;
