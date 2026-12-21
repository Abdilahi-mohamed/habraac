import { collection } from "../config/database";
const entries = () => collection("entries");

const entryId = (userId, id) => (userId === "owner" ? id : userId + ":" + id);
const workspace = (userId) =>
  userId === "owner" ? { userId: { $exists: false } } : { userId };

export const list = (userId) =>
  entries()
    .find(workspace(userId), { projection: { _id: 0, userId: 0 } })
    .sort({ date: -1 })
    .toArray();
export const save = (userId, row) =>
  entries().replaceOne(
    { _id: entryId(userId, row.id), ...workspace(userId) },
    userId === "owner" ? row : { ...row, userId },
    { upsert: true },
  );
export const remove = (userId, id) =>
  entries().deleteOne({ _id: entryId(userId, id), ...workspace(userId) });
