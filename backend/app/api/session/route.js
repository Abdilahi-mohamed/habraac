import { allowed } from "../../../services/attempts";
import { login, logout } from "../../../services/session";
import { handle, reply } from "../../../services/http";
export const POST = handle(async (req) =>
  !(await allowed())
    ? reply("Too many attempts. Try again in five minutes.", 429)
    : (await login(await req.json()))
      ? reply(true)
      : reply("Incorrect username or password", 401),
);
export const DELETE = handle(async () => {
  await logout();
  return reply(true);
});
