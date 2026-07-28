import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { pool } from "../config/db.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(here, "../../database/migrations");
const migrations = fs.readdirSync(migrationsDir).filter((file) => file.endsWith(".sql")).sort();

try {
  for (const migration of migrations) {
    const sql = fs.readFileSync(path.join(migrationsDir, migration), "utf8");
    await pool.query(sql);
    console.log(`Migration completed: ${migration}`);
  }
} finally {
  await pool.end();
}
