import dotenv from "dotenv";
dotenv.config();
import express from "express";
import rawMaterialRouter from "./src/routes/rawMaterialRoutes.js";
const PORT = process.env.PORT || 5000;

const app = express();

app.use(express.json());
app.use("/api/raw-materials", rawMaterialRouter);
app.get("/", (req, res) => {
  res.send("API running");
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
