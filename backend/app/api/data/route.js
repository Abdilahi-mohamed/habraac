import { authorized } from "../../../services/session";
import { handle, reply } from "../../../services/http";
import { entry, key } from "../../../models/entry";
import { list, save, remove } from "../../../repositories/entries";
const privateRoute = (fn) =>
  handle(async (req) =>
    (await authorized()) ? fn(req) : reply("Please sign in", 401),
  );
export const GET = privateRoute(async () => reply(await list()));
export const PUT = privateRoute(async (req) => {
  const result = entry.safeParse(await req.json());
  if (!result.success) return reply("Check the title, date and file size", 400);
  await save(result.data);
  return reply(result.data);
});
export const DELETE = privateRoute(async (req) => {
  const result = key.safeParse((await req.json()).id);
  if (!result.success) return reply("Invalid ID", 400);
  await remove(result.data);
  return reply(true);
});
