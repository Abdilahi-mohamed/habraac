import { randomUUID } from "node:crypto";
import { BSON } from "mongodb";
import { collection } from "../config/database.js";
import { ProjectError } from "./project-mail.js";

export const projects = () => collection("habraac_projects");
export const now = () => new Date().toISOString();
export const denied = () => new ProjectError("Access denied.", 403);
export const invalid = (message) => new ProjectError(message);
export const visible = (u) => ({
  $or: [{ owner: u }, { members: u, privacy: "Invited Members Only" }],
});
export const actor = (u) =>
  u === "owner"
    ? process.env.OWNER_USERNAME || "Owner"
    : u.replace(/^user:/, "");
export const manager = (p, u) =>
  p.owner === u ||
  (p.privacy === "Invited Members Only" &&
    p.manager === u &&
    p.members.includes(u));
export const live = (p) =>
  !p.deleted && !["Archived", "Template"].includes(p.state);
export const guestAssigned = (t, email) =>
  !t.draft &&
  t.assignee.type === "email" &&
  t.assignee.email === email &&
  ["Sent", "Accepted"].includes(t.invite?.state);
export const guestQuery = (email) => ({
  deleted: false,
  state: { $nin: ["Archived", "Template"] },
  tasks: {
    $elemMatch: {
      "assignee.type": "email",
      "assignee.email": email,
      "invite.state": { $in: ["Sent", "Accepted"] },
      draft: false,
    },
  },
});
export const memberTask = (p, t, u) =>
  manager(p, u) ||
  (!t.draft &&
    (!t.restricted ||
      (t.assignee.type === "member" && t.assignee.userId === u)));
export const complete = (t) =>
  t.status === "Done" && (!t.approval || !!t.approvedAt);
export const dueAt = (t) =>
  t.due
    ? new Date(
        Date.parse(t.due + "T" + (t.dueTime || "23:59") + ":00Z") +
          t.timezoneOffset * 60000,
      ).toISOString()
    : "";
export const taskId = () => randomUUID();

export function log(target, message, by, guestSafe = true) {
  target.activity = [
    { id: randomUUID(), message, by, at: now(), guestSafe },
    ...target.activity,
  ].slice(0, 150);
}
export function notify(p, t, audience, message, id = randomUUID()) {
  p.notifications = [
    { id, taskId: t.id, audience, message, at: now() },
    ...(p.notifications || []),
  ].slice(0, 150);
}
export async function update(p) {
  if (BSON.calculateObjectSize(p) > 12 * 1024 * 1024)
    throw new ProjectError(
      "This project has reached its storage limit. Remove unused task content before continuing.",
      413,
    );
  const { _id, version, ...rest } = p;
  const result = await projects().updateOne(
    { _id, version, deleted: false },
    { $set: { ...rest, updatedAt: now() }, $inc: { version: 1 } },
  );
  if (!result.modifiedCount)
    throw new ProjectError(
      "This project changed elsewhere. Refresh and try again.",
      409,
    );
  p.version++;
}
export function guestView(t) {
  const {
    id,
    name,
    description,
    deliverables,
    status,
    priority,
    start,
    due,
    dueTime,
    estimate,
    subtasks,
    comments,
    feedback,
    approval,
    updatedAt,
  } = t;
  return {
    id,
    name,
    description,
    deliverables,
    status,
    priority,
    start,
    due,
    dueTime,
    estimate,
    subtasks,
    comments,
    feedback,
    approval,
    updatedAt,
    attachments: t.attachments
      .filter((f) => f.guestVisible)
      .map(({ id, name, type, size }) => ({ id, name, type, size })),
    activity: t.activity.filter((e) => e.guestSafe),
  };
}
function taskMemberView(p, t, u) {
  const { invite, ...view } = t;
  if (!manager(p, u)) {
    delete view.internalNotes;
    view.activity = view.activity.filter((e) => e.guestSafe);
    view.attachments = view.attachments.filter((f) => f.guestVisible);
    if (view.assignee.type === "email") view.assignee = { type: "external" };
  }
  const state =
    invite?.state === "Sent" && invite.expires < now()
      ? "Expired"
      : invite?.state;
  return {
    ...view,
    invitation:
      manager(p, u) && invite ? { state, reason: invite.reason } : null,
  };
}
export function projectView(p, u) {
  const { _id, version, deleted, notifications = [], ...view } = p;
  return {
    ...view,
    id: _id,
    ownerName: actor(p.owner),
    isOwner: p.owner === u,
    canManage: manager(p, u),
    notifications: notifications.filter(
      (n) =>
        n.audience === u &&
        p.tasks.some((t) => t.id === n.taskId && memberTask(p, t, u)),
    ),
    activity: manager(p, u)
      ? p.activity
      : p.activity.filter((e) => e.guestSafe),
    tasks: p.tasks
      .filter((t) => memberTask(p, t, u))
      .map((t) => taskMemberView(p, t, u)),
  };
}
export function newProject(fields, u) {
  return {
    ...fields,
    _id: randomUUID(),
    owner: u,
    manager: "",
    members: [],
    tasks: [],
    activity: [],
    discussion: [],
    version: 0,
    deleted: false,
    createdAt: now(),
    updatedAt: now(),
  };
}
export function newTask(fields, u, id = randomUUID()) {
  return {
    ...fields,
    id,
    assignedBy: u,
    createdAt: now(),
    updatedAt: now(),
    approvedAt: "",
    completedAt: "",
    feedback: "",
    comments: [],
    activity: [],
    attachments: [],
    invite: null,
    timeMinutes: 0,
    timerStarted: "",
    timerPaused: false,
    recurrenceCreated: false,
  };
}
export function checkDates(fields) {
  if (fields.start && fields.due && fields.start > fields.due)
    throw invalid("The deadline must be on or after the start date.");
}
export function validateTask(p, fields, id) {
  checkDates(fields);
  const { assignee } = fields;
  if (
    assignee.type === "member" &&
    ![p.owner, ...p.members].includes(assignee.userId)
  )
    throw invalid("Choose a member of this project.");
  const dependencies = [...new Set(fields.dependencies)];
  const queue = [...dependencies],
    visited = new Set();
  while (queue.length) {
    const dep = queue.pop();
    if (dep === id) throw invalid("A circular task dependency is not allowed.");
    if (visited.has(dep)) continue;
    const task = p.tasks.find((t) => t.id === dep);
    if (!task || task.draft)
      throw invalid("Choose a published dependency in this project.");
    visited.add(dep);
    queue.push(...task.dependencies);
  }
  return {
    ...fields,
    dependencies,
    restricted: fields.restricted || assignee.type === "email",
  };
}
function nextDate(value, rule) {
  if (!value) return "";
  const d = new Date(value + "T00:00:00Z");
  if (rule.kind === "monthly") {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + 1);
    d.setUTCDate(
      Math.min(
        day,
        new Date(
          Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
        ).getUTCDate(),
      ),
    );
  } else
    d.setUTCDate(
      d.getUTCDate() +
        (rule.kind === "weekly" ? 7 : rule.kind === "custom" ? rule.days : 1),
    );
  return d.toISOString().slice(0, 10);
}
function recur(p, t) {
  if (
    !t.due ||
    t.recurrence.kind === "none" ||
    t.recurrenceCreated ||
    p.tasks.length >= 250
  )
    return;
  t.recurrenceCreated = true;
  const {
    name,
    description,
    deliverables,
    internalNotes,
    priority,
    start,
    due,
    dueTime,
    timezoneOffset,
    estimate,
    tags,
    assignee,
    subtasks,
    restricted,
    approval,
    notify: emailUpdates,
    recurrence,
  } = t;
  const next = newTask(
    {
      name,
      description,
      deliverables,
      internalNotes,
      priority,
      dueTime,
      timezoneOffset,
      estimate,
      tags,
      assignee,
      restricted,
      approval,
      notify: emailUpdates,
      recurrence,
      start: nextDate(start, recurrence),
      due: nextDate(due, recurrence),
      subtasks: subtasks.map((item) => ({
        ...item,
        id: randomUUID(),
        done: false,
      })),
      status: "To Do",
      draft: false,
      reminder: "",
      dependencies: [],
    },
    t.assignedBy,
  );
  log(next, "Created recurring task.", "Habraac");
  p.tasks.push(next);
  if (assignee.type === "member")
    notify(p, next, assignee.userId, "Recurring task assigned: " + next.name);
}
export function transition(
  p,
  t,
  status,
  { reviewer = false, guest = false } = {},
) {
  if (t.draft && status !== "To Do")
    throw invalid("Publish the draft before moving it.");
  if (t.status === status) return false;
  if (
    guest &&
    (!["In Progress", "Review", "Done", "Blocked"].includes(status) ||
      ["Review", "Done"].includes(t.status))
  )
    throw denied();
  if (status === "Done" && t.approval && !reviewer)
    throw invalid("Submit this task for review before completing it.");
  if (status === "Changes Required")
    throw invalid("Use Request Changes and enter feedback.");
  if (
    ["In Progress", "Review", "Done"].includes(status) &&
    t.dependencies.some(
      (id) => !p.tasks.some((task) => task.id === id && complete(task)),
    )
  )
    throw invalid("Complete the dependent tasks first.");
  t.status = status;
  t.approvedAt = status === "Done" && reviewer ? now() : "";
  t.completedAt = status === "Done" ? now() : "";
  if (status === "Done") {
    stopTimer(t);
    t.timerPaused = false;
    recur(p, t);
  }
  return true;
}
function stopTimer(t) {
  if (!t.timerStarted) return;
  t.timeMinutes += Math.max(
    0,
    Math.floor((Date.now() - Date.parse(t.timerStarted)) / 60000),
  );
  t.timerStarted = "";
}
export function taskEvent(p, t, cmd, user, { guest = false } = {}) {
  const by = guest ? "Guest" : actor(user);
  let message;
  switch (cmd.action) {
    case "task.move": {
      if (transition(p, t, cmd.status, { guest }))
        message = "Moved to " + cmd.status + ".";
      if (!guest) {
        const before =
          cmd.before && cmd.before !== t.id
            ? p.tasks.find(
                (item) =>
                  item.id === cmd.before &&
                  item.status === t.status &&
                  !item.draft,
              )
            : null;
        if (cmd.before && !before)
          throw invalid("Choose a task in the destination column.");
        p.tasks = p.tasks.filter((item) => item.id !== t.id);
        p.tasks.splice(before ? p.tasks.indexOf(before) : p.tasks.length, 0, t);
      }
      break;
    }
    case "task.check": {
      const sub = t.subtasks.find((item) => item.id === cmd.subtaskId);
      if (!sub) throw denied();
      if (complete(t) || (guest && t.status === "Review"))
        throw invalid("The checklist is locked.");
      sub.done = cmd.done;
      message = (cmd.done ? "Completed " : "Reopened ") + sub.name + ".";
      break;
    }
    case "task.comment":
      if (t.comments.length >= 250) throw invalid("Comment limit reached.");
      if (cmd.replyTo && !t.comments.some((c) => c.id === cmd.replyTo))
        throw denied();
      const fileIds = [...new Set(cmd.fileIds || [])];
      if (
        fileIds.some(
          (id) => !t.attachments.some((f) => f.id === id && f.guestVisible),
        )
      )
        throw denied();
      t.comments.push({
        fileIds,
        id: randomUUID(),
        body: cmd.body,
        by,
        at: now(),
        replyTo: cmd.replyTo || null,
      });
      message = "Added a comment.";
      break;
    case "task.time":
      t.timeMinutes += cmd.minutes;
      message = "Logged working time.";
      break;
    case "task.timer":
      if (cmd.mode === "start") {
        if (complete(t) || t.timerStarted)
          throw invalid("This timer cannot be started.");
        t.timerStarted = now();
        message = t.timerPaused ? "Resumed the timer." : "Started the timer.";
        t.timerPaused = false;
      } else {
        if (!t.timerStarted && !t.timerPaused)
          throw invalid("The timer has not been started.");
        stopTimer(t);
        t.timerPaused = cmd.mode === "pause";
        message = t.timerPaused ? "Paused the timer." : "Stopped the timer.";
      }
      break;
    default:
      throw invalid("Unknown action.");
  }
  t.updatedAt = now();
  if (message) {
    log(t, message, by);
    log(p, t.name + " · " + message, by, false);
    if (guest || user !== p.owner)
      notify(p, t, p.owner, t.name + " · " + message);
    if (
      !guest &&
      t.assignee.type === "member" &&
      t.assignee.userId !== user &&
      t.assignee.userId !== p.owner
    )
      notify(p, t, t.assignee.userId, t.name + " · " + message);
  }
  return message;
}
