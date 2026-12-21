import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import { authorized } from "../services/session";
import { reply } from "../services/http";
import { commands, guestCommands, id } from "../models/projects";
import { ProjectError } from "../services/project-mail";
import { denied } from "../services/project-workflow";
import {
  listProjects,
  projectCommand,
  guestIdentity,
  guestList,
  guestCommand,
  uploadProjectFile,
  downloadProjectFile,
  runProjectJobs,
} from "../services/projects";

const fileIds = z.object({
  projectId: id.optional(),
  taskId: id,
  fileId: id.optional(),
});
function guard(action) {
  return async (req) => {
    if (req.headers.get("x-habraac") !== "1")
      return reply("Access denied.", 403);
    try {
      const result = await action(req);
      return result instanceof Response ? result : reply(result);
    } catch (error) {
      if (error instanceof ProjectError)
        return reply(error.message, error.status);
      if (error instanceof SyntaxError || error instanceof z.ZodError)
        return reply("Check the submitted fields.", 400);
      return reply("Projects service is temporarily unavailable.", 503);
    }
  };
}
async function user() {
  const session = await authorized();
  if (!session) throw new ProjectError("Please sign in.", 401);
  return session.userId;
}
async function guest() {
  const identity = await guestIdentity();
  if (!identity)
    throw new ProjectError("Verify your email to view your tasks.", 401);
  return identity;
}
const json = (req, schema) => req.json().then((data) => schema.parse(data));
const query = (req) => new URL(req.url).searchParams;
const file = async (req, access) => {
  const length = Number(req.headers.get("content-length"));
  if (length > 6 * 1024 * 1024)
    throw new ProjectError("Files must be 5 MB or smaller.", 413);
  const form = await req.formData();
  const input = fileIds.parse(Object.fromEntries(form));
  return uploadProjectFile({
    ...access,
    ...input,
    file: form.get("file"),
    guestVisible: form.get("guestVisible") === "true",
  });
};
const fileGet = (req, access) => {
  const params = query(req);
  const input = fileIds
    .extend({ fileId: id })
    .parse(Object.fromEntries(params));
  return downloadProjectFile({
    ...access,
    ...input,
    preview: params.get("preview") === "1",
  });
};
export const getProjects = guard(async () => listProjects(await user()));
export const changeProjects = guard(async (req) =>
  projectCommand(await user(), await json(req, commands)),
);
export const getGuest = guard(async () => guestList(await guest()));
export const changeGuest = guard(async (req) => {
  const command = await json(req, guestCommands);
  const account =
    command.action === "account.resume" ||
    (command.action === "otp.verify" && command.linkAccount)
      ? await authorized()
      : null;
  return guestCommand(command, account?.userId);
});
export const uploadOwnerFile = guard(async (req) =>
  file(req, { userId: await user() }),
);
export const getOwnerFile = guard(async (req) =>
  fileGet(req, { userId: await user() }),
);
export const uploadGuestFile = guard(async (req) =>
  file(req, { identity: await guest() }),
);
export const getGuestFile = guard(async (req) =>
  fileGet(req, { identity: await guest() }),
);
export const runJobs = guard(async (req) => {
  const key = process.env.PROJECT_JOBS_SECRET;
  if (!key || key.length < 32) throw denied();
  const provided = Buffer.from(req.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + key);
  if (
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  )
    throw denied();
  return runProjectJobs();
});
