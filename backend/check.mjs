import { MongoClient } from "mongodb";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
const file = fileURLToPath(new URL(".env.local", import.meta.url));
if (existsSync(file)) process.loadEnvFile(file);
const { OWNER_USERNAME, OWNER_HASH, MONGODB_URI, HTTPS_ONLY } = process.env;
if (
  !OWNER_USERNAME ||
  !/^([a-f0-9]{32}):[a-f0-9]{128}$/.test(OWNER_HASH) ||
  !MONGODB_URI ||
  !["true", "false"].includes(HTTPS_ONLY)
)
  throw Error("Invalid environment. See backend/.env.example");
if (process.argv.includes("--production") && HTTPS_ONLY !== "true")
  throw Error("Use HTTPS_ONLY=true behind TLS");
try {
  const db = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
  try {
    await db.db().command({ ping: 1 });
    await db.db().collection("entries").createIndex({ date: -1 });
    await db
      .db()
      .collection("sessions")
      .createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
    console.log("Database and environment ready");
  } finally {
    await db.close();
  }
} catch {
  console.error("Verify MongoDB URI, permissions, network and IP allowlist.");
  process.exitCode = 1;
}
