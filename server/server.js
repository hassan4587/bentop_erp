import dotenv from "dotenv";
dotenv.config();
import express from "express";
import rawMaterialRouter from "./src/routes/rawMaterialRoutes.js";
import stockMovementRouter from "./src/routes/stockMovmenetRoutes.js";
import productRouter from "./src/routes/productRoutes.js";
import authRouter from "./src/routes/authRoutes.js";
import productionBatchRouter from "./src/routes/productionBatchRoutes.js";
import { authenticate } from "./src/middlewares/authMiddleware.js";
import cors from "cors";
import cookieParser from "cookie-parser";

const PORT = process.env.PORT || 5000;
const app = express();

app.use(
  cors({
    origin: "http://localhost:5173", // your React dev server
    credentials: true, // allows cookies to be sent/received cross-origin
  }),
);
app.use(cookieParser());
app.use(express.json());
app.use("/api/auth", authRouter);
app.use("/api/stock-movement", authenticate, stockMovementRouter);
app.use("/api/raw-materials", authenticate, rawMaterialRouter);
app.use("/api/products", authenticate, productRouter);
app.use("/api/production-batches", authenticate, productionBatchRouter);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
