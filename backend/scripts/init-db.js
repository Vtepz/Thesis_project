import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { pool } from "../config/db.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const databaseDir = path.resolve(here, "../../database");
const migrationsDir = path.join(databaseDir, "migrations");

try {
  const { rows: schemaCheck } = await pool.query("SELECT to_regclass('public.users') AS exists");
  if (schemaCheck[0].exists === null) {
    console.log("No existing schema found — running database/schema.sql");
    const schemaSql = fs.readFileSync(path.join(databaseDir, "schema.sql"), "utf8");
    await pool.query(schemaSql);
    console.log("Schema created.");
  } else {
    console.log("Schema already present — skipping database/schema.sql");
  }

  const migrations = fs.readdirSync(migrationsDir).filter((file) => file.endsWith(".sql")).sort();
  for (const migration of migrations) {
    const sql = fs.readFileSync(path.join(migrationsDir, migration), "utf8");
    await pool.query(sql);
    console.log(`Migration completed: ${migration}`);
  }

  const { rows: adminCheck } = await pool.query("SELECT 1 FROM users WHERE email = $1", ["admin@hospital.com"]);
  if (adminCheck.length === 0) {
    console.log("No admin user found — running database/seed.sql");
    const seedSql = fs.readFileSync(path.join(databaseDir, "seed.sql"), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(seedSql);
      await client.query("COMMIT");
      console.log("Seed data inserted.");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } else {
    console.log("Admin user already exists — skipping database/seed.sql");
  }

  console.log("Database bootstrap complete.");
} finally {
  await pool.end();
}
