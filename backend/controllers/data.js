import { authorized } from "../services/session";
import { reply } from "../services/http";
import { entry, key } from "../models/entry";
import { list, save, remove } from "../repositories/entries";

const privateController = async (fn, req) =>
  (await authorized()) ? fn(req) : reply("Please sign in", 401);

export const getEntries = () =>
  privateController(async () => reply(await list()));

export const putEntry = (req) =>
  privateController(async () => {
    const result = entry.safeParse(await req.json());
    if (!result.success)
      return reply("Check the title, date and file size", 400);
    await save(result.data);
    return reply(result.data);
  }, req);

export const deleteEntry = (req) =>
  privateController(async () => {
    const result = key.safeParse((await req.json()).id);
    if (!result.success) return reply("Invalid ID", 400);
    await remove(result.data);
    return reply(true);
  }, req);
