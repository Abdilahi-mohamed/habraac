import { MongoClient } from "mongodb";
export function collection(name) {
  globalThis.habraacClient ??= new MongoClient(
    process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/habraac",
    { serverSelectionTimeoutMS: 15000 },
  );
  return globalThis.habraacClient.db().collection(name);
}
