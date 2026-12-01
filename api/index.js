
import express from "express";
import cors from "cors";
import helmet from "helmet";
import pg from "pg";

const { Pool } = pg;

const app = express();

app.use(helmet());
app.use(cors({
  origin: [
    "https://ipos5-blond.vercel.app",
    "http://localhost:5173"
  ]
}));
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL
    ? { rejectUnauthorized: false }
    : false
});

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, database: "connected" });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: "Database connection failed"
    });
  }
});

app.get("/api", (req, res) => {
  res.json({ message: "iPOS 5 API aktif" });
});

export default app;
