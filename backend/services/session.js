import { promisify } from "node:util";
import { createHash, scrypt, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { collection } from "../config/database";

const derive = promisify(scrypt);
const hash = (value) => createHash("sha256").update(value).digest("hex");
const normalize = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";
const owner = () => normalize(process.env.OWNER_USERNAME);

export async function register(credentials) {
  const username = normalize(credentials?.username);
  const password = credentials?.password;
  if (
    !/^[a-z0-9_.-]{3,32}$/.test(username) ||
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 512
  )
    return "Use a 3–32 character username and a password of 12–512 characters.";
  if (username === owner()) return "Username is already taken.";
  const salt = randomBytes(16).toString("hex");
  const digest = (await derive(password, salt, 64)).toString("hex");
  try {
    await collection("users").insertOne({ _id: username, salt, digest });
  } catch (error) {
    if (error.code === 11000) return "Username is already taken.";
    throw error;
  }
}

export async function login(credentials) {
  const username = normalize(credentials?.username);
  const password = credentials?.password;
  if (
    !username ||
    username.length > 512 ||
    typeof password !== "string" ||
    password.length > 512
  )
    return false;

  const isOwner = !!owner() && username === owner();
  const [ownerSalt, ownerDigest] = (process.env.OWNER_HASH || "").split(":");
  const account = isOwner
    ? { salt: ownerSalt, digest: ownerDigest }
    : await collection("users").findOne({ _id: username });
  const key = await derive(
    password,
    account?.salt || "habraac-invalid-account",
    64,
  );
  if (
    !/^[a-f0-9]{128}$/i.test(account?.digest || "") ||
    !timingSafeEqual(key, Buffer.from(account.digest, "hex"))
  )
    return false;

  const jar = await cookies();
  const previous = jar.get("habraac")?.value;
  if (previous) await collection("sessions").deleteOne({ _id: hash(previous) });
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 86400000);
  await collection("sessions").insertOne({
    _id: hash(token),
    userId: isOwner ? "owner" : "user:" + username,
    expires,
  });
  jar.set("habraac", token, {
    httpOnly: true,
    sameSite: "lax",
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
  if (!token) return null;
  const digest = hash(token);
  const session = await collection("sessions").findOne({
    _id: { $in: [digest, "owner"] },
    expires: { $gt: new Date() },
    $or: [{ _id: digest }, { _id: "owner", digest }],
  });
  return session && { id: digest, userId: session.userId || "owner" };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get("habraac")?.value;
  if (token) {
    const digest = hash(token);
    await collection("sessions").deleteOne({
      $or: [{ _id: digest }, { _id: "owner", digest }],
    });
  }
  jar.delete("habraac");
}
