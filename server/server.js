import dotenv from "dotenv";
dotenv.config();
import express from "express";
import rawMaterialRouter from "./src/routes/rawMaterialRoutes.js";
import stockMovementRouter from "./src/routes/stockMovmenetRoutes.js";

const PORT = process.env.PORT || 5000;
const app = express();

app.use(express.json());
app.use("/api/raw-materials", stockMovementRouter);
app.use("/api/raw-materials", rawMaterialRouter);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
