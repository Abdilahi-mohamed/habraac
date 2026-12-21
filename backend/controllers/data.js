import { authorized } from "../services/session";
import { reply } from "../services/http";
import { entry, key } from "../models/entry";
import { list, save, remove } from "../repositories/entries";

const privateController = async (fn) => {
  const session = await authorized();
  return session ? fn(session.userId) : reply("Please sign in", 401);
};

export const getEntries = () =>
  privateController(async (userId) => reply(await list(userId)));

export const putEntry = (req) =>
  privateController(async (userId) => {
    const result = entry.safeParse(await req.json());
    if (!result.success)
      return reply("Check the title, date and file size", 400);
    await save(userId, result.data);
    return reply(result.data);
  });

export const deleteEntry = (req) =>
  privateController(async (userId) => {
    const result = key.safeParse((await req.json()).id);
    if (!result.success) return reply("Invalid ID", 400);
    await remove(userId, result.data);
    return reply(true);
  });
