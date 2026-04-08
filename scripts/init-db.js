const fs = require("fs");
const path = require("path");
const { getPool, closePool } = require("../db");

async function init() {
  const schema = fs.readFileSync(path.join(__dirname, "..", "db", "schema.sql"), "utf8");
  const statements = schema
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);

  const pool = getPool();

  for (const statement of statements) {
    await pool.query(statement);
  }

  console.log("Database schema initialized successfully.");
}

init()
  .catch((error) => {
    console.error("Failed to initialize database schema:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
