import { Router } from "express";
const router = Router();
import prisma from "../lib/prisma.js";
import { validate } from "../middlewares/validateMiddleware.js";
import {
  createRawMaterialSchema,
  updateRawMaterialSchema,
} from "../validations/rawMaterial.js";

// CREATE a new raw material
router.post("/", validate(createRawMaterialSchema), async (req, res) => {
  try {
    const { name, unit, reorderLevel } = req.body; // already validated + cleaned
    const rawMaterial = await prisma.rawMaterial.create({
      data: { name, unit, reorderLevel: reorderLevel ?? 0 },
    });
    res.status(201).json(rawMaterial);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to create raw material" });
  }
});
// LIST all raw materials, with calculated current stock
router.get("/", async (req, res) => {
  try {
    const rawMaterials = await prisma.rawMaterial.findMany({
      include: { movements: true },
      orderBy: { name: "asc" },
    });

    const result = rawMaterials.map((material) => {
      const currentStock = material.movements.reduce(
        (sum, m) => sum + m.quantity,
        0,
      );
      const { movements, ...rest } = material;
      return { ...rest, currentStock };
    });

    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to fetch raw materials" });
  }
});

// GET a single raw material by id, with calculated current stock
router.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    const material = await prisma.rawMaterial.findUnique({
      where: { id },
      include: { movements: true },
    });

    if (!material) {
      return res.status(404).json({ error: "Raw material not found" });
    }

    const currentStock = material.movements.reduce(
      (sum, m) => sum + m.quantity,
      0,
    );
    const { movements, ...rest } = material;

    res.json({ ...rest, currentStock, movements });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to fetch raw material" });
  }
});

// UPDATE a raw material's definition (name, unit, reorderLevel — NOT stock)
router.put("/:id", validate(updateRawMaterialSchema), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, unit, reorderLevel } = req.body;

    const updated = await prisma.rawMaterial.update({
      where: { id },
      data: { name, unit, reorderLevel },
    });

    res.json(updated);
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Raw material not found" });
    }
    console.error(error);
    res.status(500).json({ error: "Failed to update raw material" });
  }
});

// DELETE a raw material
router.delete("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    await prisma.rawMaterial.delete({ where: { id } });

    res.status(204).send();
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Raw material not found" });
    }
    if (error.code === "P2003") {
      return res.status(409).json({
        error: "Cannot delete: this material has stock movement history",
      });
    }
    console.error(error);
    res.status(500).json({ error: "Failed to delete raw material" });
  }
});

export default router;
