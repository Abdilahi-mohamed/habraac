import { randomUUID } from "node:crypto";
import { Binary } from "mongodb";
import { collection } from "../config/database.js";
import { guestMatch } from "./project-guest.js";
import {
  projects,
  now,
  denied,
  invalid,
  visible,
  manager,
  live,
  memberTask,
  update,
  log,
  notify,
  actor,
} from "./project-workflow.js";

const storage = () => collection("habraac_project_files");
const signatures = {
  "image/png": (b) =>
    b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
  "image/jpeg": (b) => b.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")),
  "image/webp": (b) =>
    b.toString("ascii", 0, 4) === "RIFF" &&
    b.toString("ascii", 8, 12) === "WEBP",
  "application/pdf": (b) => b.toString("ascii", 0, 5) === "%PDF-",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": (
    b,
  ) =>
    b.toString("hex", 0, 4) === "504b0304" &&
    b.includes(Buffer.from("word/document.xml")),
};
export async function uploadProjectFile({
  userId,
  identity,
  projectId,
  taskId,
  file,
  guestVisible,
}) {
  let p, t;
  if (identity) {
    ({ p, t } = await guestMatch(identity, taskId));
    if (["Review", "Done"].includes(t.status))
      throw invalid("Uploads are locked during review or after completion.");
  } else {
    p = await projects().findOne({
      _id: projectId,
      deleted: false,
      ...visible(userId),
    });
    t = p?.tasks.find((item) => item.id === taskId);
    if (
      !p ||
      !t ||
      !live(p) ||
      (!manager(p, userId) &&
        !(t.assignee.type === "member" && t.assignee.userId === userId))
    )
      throw denied();
  }
  if (
    !file ||
    typeof file.arrayBuffer !== "function" ||
    file.size < 4 ||
    file.size > 5 * 1024 * 1024 ||
    !Object.hasOwn(signatures, file.type)
  )
    throw invalid("Upload a PNG, JPEG, WebP, PDF or DOCX file up to 5 MB.");
  if (t.attachments.length >= 25) throw invalid("Attachment limit reached.");
  const data = Buffer.from(await file.arrayBuffer());
  if (!signatures[file.type](data))
    throw invalid("File content does not match its type.");
  const meta = {
    id: randomUUID(),
    name:
      file.name.replace(/[\x00-\x1f\x7f/\\]/g, "_").slice(0, 150) ||
      "attachment",
    type: file.type,
    size: file.size,
    guestVisible: !!identity || !!guestVisible,
  };
  await storage().insertOne({
    _id: meta.id,
    projectId: p._id,
    taskId,
    data: new Binary(data),
    createdAt: new Date(),
  });
  t.attachments.push(meta);
  t.updatedAt = now();
  log(
    t,
    "Uploaded an attachment.",
    identity ? "Guest" : actor(userId),
    meta.guestVisible,
  );
  if (identity || userId !== p.owner)
    notify(p, t, p.owner, "New attachment: " + t.name);
  try {
    await update(p);
  } catch (error) {
    await storage().deleteOne({ _id: meta.id });
    throw error;
  }
  return { id: meta.id };
}
export async function downloadProjectFile({
  userId,
  identity,
  projectId,
  taskId,
  fileId,
  preview,
}) {
  let p,
    t,
    canManage = false;
  if (identity) ({ p, t } = await guestMatch(identity, taskId));
  else {
    p = await projects().findOne({
      _id: projectId,
      deleted: false,
      ...visible(userId),
    });
    t = p?.tasks.find((item) => item.id === taskId);
    if (!p || !t || !memberTask(p, t, userId)) throw denied();
    canManage = manager(p, userId);
  }
  const meta = t.attachments.find(
    (item) => item.id === fileId && (canManage || item.guestVisible),
  );
  if (!meta) throw denied();
  const file = await storage().findOne({
    _id: fileId,
    projectId: p._id,
    taskId,
  });
  if (!file) throw denied();
  const inline = preview && meta.type.startsWith("image/");
  return new Response(file.data.buffer, {
    headers: {
      "Content-Type": inline ? meta.type : "application/octet-stream",
      "Content-Disposition":
        (inline ? "inline" : "attachment") +
        "; filename*=UTF-8''" +
        encodeURIComponent(meta.name).replace(
          /['()*]/g,
          (ch) => "%" + ch.charCodeAt(0).toString(16),
        ),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "Cache-Control": "private, no-store",
    },
  });
}
