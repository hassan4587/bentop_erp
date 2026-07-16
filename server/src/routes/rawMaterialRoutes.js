import { Router } from "express";
const router = Router();
import prisma from "../lib/prisma.js";

// CREATE a new raw material
router.post("/", async (req, res) => {
  try {
    const { name, unit, reorderLevel } = req.body;

    if (!name || !unit) {
      return res.status(400).json({ error: "name and unit are required" });
    }

    const rawMaterial = await prisma.rawMaterial.create({
      data: {
        name,
        unit,
        reorderLevel: reorderLevel ?? 0,
      },
    });

    res.status(201).json(rawMaterial);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to create raw material" });
  }
});

export default router;
