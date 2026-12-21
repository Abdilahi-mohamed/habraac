import { allowed } from "../services/attempts";
import { login, logout, register } from "../services/session";
import { reply } from "../services/http";

export async function createSession(req) {
  const credentials = await req.json();
  const username =
    typeof credentials?.username === "string"
      ? credentials.username.trim().toLowerCase().slice(0, 512)
      : "";
  const registering = req.method === "PUT";
  if (!(await allowed(registering ? "registration" : "login:" + username)))
    return reply("Too many attempts. Try again in five minutes.", 429);
  if (registering) {
    const error = await register(credentials);
    if (error) return reply(error, 400);
  }
  return (await login(credentials))
    ? reply(true)
    : reply("Incorrect username or password", 401);
}

export const deleteSession = async () => {
  await logout();
  return reply(true);
};
