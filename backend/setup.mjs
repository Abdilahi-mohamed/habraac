import { randomBytes, scryptSync } from "node:crypto";
import { writeFileSync } from "node:fs";
const username = "abdilahi";
const password = randomBytes(20).toString("hex");
const salt = randomBytes(16).toString("hex");
const hash = scryptSync(password, salt, 64).toString("hex");
writeFileSync(
  new URL(".env.local", import.meta.url),
  `MONGODB_URI=mongodb://127.0.0.1:27017/habraac
OWNER_USERNAME=${username}
OWNER_HASH=${salt}:${hash}
HTTPS_ONLY=false
`,
  { flag: "wx", mode: 0o600 },
);
console.log("Username:", username, "Private password:", password);
