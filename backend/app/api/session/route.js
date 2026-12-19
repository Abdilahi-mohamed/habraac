import { createSession, deleteSession } from "../../../controllers/session";
import { handle } from "../../../services/http";

export const POST = handle(createSession);
export const DELETE = handle(deleteSession);
