import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import morgan from "morgan";
import { query } from "./config/db.js";
import { errorHandler, notFound } from "./middleware/error.js";
import routes from "./routes/index.js";

dotenv.config();
const app = express();

const allowedOrigins = [process.env.CLIENT_URL, process.env.PUBLIC_APP_URL, "http://localhost:5173"].filter(Boolean);
app.use(cors({ origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)) }));
app.use(express.json());
app.use(morgan("dev"));
app.get("/", (_req, res) => {
  res.json({
    message: "MedShift backend is running",
    website: process.env.CLIENT_URL || "http://localhost:5173",
    health: "/api/health",
  });
});
app.get("/api/health", async (_req, res, next) => {
  try {
    await query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    next(error);
  }
});
app.use("/api", routes);
app.use(notFound);
app.use(errorHandler);

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`Hospital API running on http://localhost:${port}`));
