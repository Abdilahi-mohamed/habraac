import { collection } from "../config/database";
const entries = () => collection("entries");
export const list = () =>
  entries()
    .find({}, { projection: { _id: 0 } })
    .sort({ date: -1 })
    .toArray();
export const save = (row) =>
  entries().replaceOne({ _id: row.id }, row, { upsert: true });
export const remove = (id) => entries().deleteOne({ _id: id });
