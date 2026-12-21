import { z } from "zod";

export const id = z.uuid();
const short = z.string().trim().min(1).max(150);
const text = (max) => z.string().trim().max(max);
const date = z.iso.date().or(z.literal(""));
const datetime = z.iso.datetime().or(z.literal(""));
export const priority = z.enum(["Urgent", "High", "Medium", "Low"]);
export const status = z.enum([
  "To Do",
  "In Progress",
  "Review",
  "Done",
  "Blocked",
  "Changes Required",
]);
const account = z.string().regex(/^(owner|user:[a-z0-9_.-]{3,32})$/);
const assignee = z.discriminatedUnion("type", [
  z.object({ type: z.literal("none") }),
  z.object({ type: z.literal("member"), userId: account }),
  z.object({
    type: z.literal("email"),
    email: z
      .email()
      .max(254)
      .transform((s) => s.toLowerCase()),
  }),
]);
const schedule = z.object({
  kind: z.enum(["none", "daily", "weekly", "monthly", "custom"]),
  days: z.number().int().min(1).max(365),
});
export const projectFields = z.object({
  name: short,
  description: text(8000),
  color: z.enum(["mint", "blue", "violet", "rose", "amber"]),
  icon: z.enum(["folder", "code", "design", "briefcase", "target"]),
  start: date,
  due: date,
  priority,
  privacy: z.enum(["Private", "Invited Members Only"]),
  state: z.enum(["Active", "Planned", "Completed", "Archived", "Template"]),
  manager: account.or(z.literal("")),
});
export const taskFields = z.object({
  name: short,
  description: text(12000),
  deliverables: text(6000),
  internalNotes: text(6000),
  status,
  priority,
  start: date,
  due: date,
  dueTime: z.iso.time({ precision: -1 }).or(z.literal("")),
  timezoneOffset: z.number().int().min(-840).max(840),
  estimate: z.number().min(0).max(10000),
  tags: z.array(text(36)).max(12),
  assignee,
  subtasks: z
    .array(z.object({ id, name: short, done: z.boolean() }))
    .max(400)
    .refine(
      (items) => new Set(items.map((item) => item.id)).size === items.length,
    ),
  restricted: z.boolean(),
  approval: z.boolean(),
  notify: z.boolean(),
  draft: z.boolean(),
  reminder: datetime,
  recurrence: schedule,
  dependencies: z.array(id).max(50),
});
const task = { projectId: id, taskId: id };
export const commands = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("project.create"),
    fields: projectFields,
    members: z
      .array(
        z
          .string()
          .trim()
          .toLowerCase()
          .regex(/^[a-z0-9_.-]{3,32}$/),
      )
      .max(60)
      .optional(),
  }),
  z.object({
    action: z.literal("project.edit"),
    projectId: id,
    fields: projectFields,
  }),
  z.object({
    action: z.enum(["project.delete", "project.duplicate", "project.template"]),
    projectId: id,
  }),
  z.object({
    action: z.literal("project.member"),
    projectId: id,
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_.-]{3,32}$/),
    remove: z.boolean(),
  }),
  z.object({
    action: z.literal("project.comment"),
    projectId: id,
    body: short.max(150),
  }),
  z.object({
    action: z.literal("task.create"),
    projectId: id,
    fields: taskFields,
    send: z.boolean(),
  }),
  z.object({ action: z.literal("task.edit"), ...task, fields: taskFields }),
  z.object({
    action: z.enum([
      "task.delete",
      "task.invite",
      "task.revoke",
      "task.remind",
    ]),
    ...task,
  }),
  z.object({
    action: z.literal("task.move"),
    ...task,
    status,
    before: id.optional(),
  }),
  z.object({ action: z.literal("task.schedule"), ...task, due: date }),
  z.object({
    action: z.literal("task.review"),
    ...task,
    approve: z.boolean(),
    feedback: text(4000),
  }),
  z.object({
    action: z.literal("task.check"),
    ...task,
    subtaskId: id,
    done: z.boolean(),
  }),
  z.object({
    action: z.literal("task.comment"),
    ...task,
    body: text(4000).min(1),
    replyTo: id.optional(),
    fileIds: z.array(id).max(5).optional(),
  }),
  z.object({
    action: z.literal("task.time"),
    ...task,
    minutes: z.number().int().min(1).max(1440),
  }),
  z.object({
    action: z.literal("task.timer"),
    ...task,
    mode: z.enum(["start", "pause", "stop"]),
  }),
  z.object({ action: z.literal("task.file.remove"), ...task, fileId: id }),
]);
export const guestCommands = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("otp.send"),
    token: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  z.object({
    action: z.literal("otp.verify"),
    token: z.string().regex(/^[a-f0-9]{64}$/),
    code: z.string().regex(/^\d{8}$/),
    linkAccount: z.boolean().optional(),
  }),
  z.object({ action: z.literal("account.resume") }),
  z.object({ action: z.literal("logout") }),
  z.object({ action: z.literal("task.move"), taskId: id, status }),
  z.object({
    action: z.literal("task.check"),
    taskId: id,
    subtaskId: id,
    done: z.boolean(),
  }),
  z.object({
    action: z.literal("task.comment"),
    taskId: id,
    body: text(4000).min(1),
    replyTo: id.optional(),
    fileIds: z.array(id).max(5).optional(),
  }),
]);
