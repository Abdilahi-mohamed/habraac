import { promisify } from "node:util";
import { createHash, scrypt, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { collection } from "../config/database";
const hash = (s) => createHash("sha256").update(s).digest();
export async function login({ username, password }) {
  const expected = process.env.OWNER_USERNAME;
  const [salt, digest] = (process.env.OWNER_HASH || "").split(":");
  if (!expected || !salt || !digest) throw Error("Setup required");
  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    password.length > 512
  )
    return false;
  const key = await promisify(scrypt)(password, salt, 64);
  if (
    !timingSafeEqual(key, Buffer.from(digest, "hex")) ||
    username.trim().toLowerCase() !== expected.trim().toLowerCase()
  )
    return false;
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 86400000);
  await collection("sessions").updateOne(
    { _id: "owner" },
    { $set: { digest: hash(token).toString("hex"), expires } },
    { upsert: true },
  );
  (await cookies()).set("habraac", token, {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    expires,
    secure:
      process.env.NODE_ENV !== "development" &&
      process.env.HTTPS_ONLY === "true",
  });
  return true;
}
export async function authorized() {
  const token = (await cookies()).get("habraac")?.value;
  return (
    token &&
    (await collection("sessions").findOne({
      _id: "owner",
      digest: hash(token).toString("hex"),
      expires: { $gt: new Date() },
    }))
  );
}
export async function logout() {
  const jar = await cookies();
  await collection("sessions").deleteOne({
    _id: "owner",
    digest: hash(jar.get("habraac")?.value || "").toString("hex"),
  });
  jar.delete("habraac");
}
