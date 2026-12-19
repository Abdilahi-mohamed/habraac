import { deleteEntry, getEntries, putEntry } from "../../../controllers/data";
import { handle } from "../../../services/http";

export const GET = handle(getEntries);
export const PUT = handle(putEntry);
export const DELETE = handle(deleteEntry);
