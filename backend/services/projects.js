import { randomUUID } from "node:crypto";
import { collection } from "../config/database.js";
import { sendEmail, noticeMessage } from "./project-mail.js";
import { sendInvitation } from "./project-guest.js";
import {
  projects,
  now,
  actor,
  denied,
  invalid,
  visible,
  manager,
  live,
  memberTask,
  projectView,
  checkDates,
  newProject,
  newTask,
  validateTask,
  transition,
  taskEvent,
  taskId,
  update,
  log,
  notify,
} from "./project-workflow.js";

export { guestIdentity, guestList, guestCommand } from "./project-guest.js";
export { uploadProjectFile, downloadProjectFile } from "./project-files.js";
export { runProjectJobs } from "./project-jobs.js";

export async function listProjects(user) {
  const entries = await projects()
    .find({ ...visible(user), deleted: false })
    .sort({ updatedAt: -1 })
    .limit(100)
    .toArray();
  return { userId: user, projects: entries.map((p) => projectView(p, user)) };
}
export async function emailNotice(p, t, message, key = randomUUID()) {
  if (
    t.assignee.type !== "email" ||
    !t.notify ||
    t.draft ||
    !["Sent", "Accepted"].includes(t.invite?.state)
  )
    return null;
  return sendEmail(
    key,
    t.assignee.email,
    noticeMessage(t.name, message),
    p._id,
    t.id,
  );
}
function duplicateProject(p, u, isTemplate) {
  const fields = Object.fromEntries(
    ["description", "color", "icon", "start", "due", "priority", "privacy"].map(
      (key) => [key, p[key]],
    ),
  );
  const copy = newProject(
    {
      ...fields,
      name: p.name.slice(0, 137) + (isTemplate ? " template" : " copy"),
      state: isTemplate ? "Template" : "Planned",
    },
    u,
  );
  const ids = new Map(p.tasks.map((t) => [t.id, taskId()]));
  copy.tasks = p.tasks.map((t) => {
    const {
      name,
      description,
      deliverables,
      priority,
      start,
      due,
      dueTime,
      timezoneOffset,
      estimate,
      tags,
      recurrence,
      approval,
    } = t;
    return newTask(
      {
        name,
        description,
        deliverables,
        priority,
        start,
        due,
        dueTime,
        timezoneOffset,
        estimate,
        tags,
        recurrence,
        approval,
        status: "To Do",
        draft: false,
        internalNotes: "",
        restricted: false,
        notify: false,
        reminder: "",
        assignee: { type: "none" },
        subtasks: t.subtasks.map((s) => ({ ...s, id: taskId(), done: false })),
        dependencies: t.dependencies.map((id) => ids.get(id)).filter(Boolean),
      },
      u,
      ids.get(t.id),
    );
  });
  log(copy, "Copied project structure.", actor(u), false);
  return copy;
}
async function memberAction(p, cmd, user) {
  if (p.owner !== user) throw denied();
  const id =
    cmd.username === String(process.env.OWNER_USERNAME || "").toLowerCase()
      ? "owner"
      : "user:" + cmd.username;
  if (id === p.owner) throw invalid("The owner is already a member.");
  if (cmd.remove) {
    p.members = p.members.filter((item) => item !== id);
    if (p.manager === id) p.manager = "";
    for (const item of p.tasks)
      if (item.assignee.type === "member" && item.assignee.userId === id)
        item.assignee = { type: "none" };
  } else {
    if (p.members.length >= 60) throw invalid("Member limit reached.");
    if (
      id !== "owner" &&
      !(await collection("users").findOne(
        { _id: cmd.username },
        { projection: { _id: 1 } },
      ))
    )
      throw invalid("No Habraac account matches that username.");
    p.members = [...new Set([...p.members, id])];
    p.privacy = "Invited Members Only";
  }
  log(
    p,
    cmd.remove ? "Removed a member." : "Added a member.",
    actor(user),
    false,
  );
}
export async function projectCommand(user, cmd) {
  if (cmd.action === "project.create") {
    checkDates(cmd.fields);
    const p = newProject(cmd.fields, user);
    for (const username of new Set(cmd.members || [])) {
      await memberAction(p, { username, remove: false }, user);
    }
    if (
      cmd.fields.manager &&
      ![p.owner, ...p.members].includes(cmd.fields.manager)
    ) {
      throw invalid("The project manager must be a project member.");
    }
    p.manager = cmd.fields.manager;
    log(p, "Created project.", actor(user));
    await projects().insertOne(p);
    return { projectId: p._id };
  }
  const p = await projects().findOne({
    _id: cmd.projectId,
    deleted: false,
    ...visible(user),
  });
  if (!p) throw denied();
  const name = actor(user),
    canManage = manager(p, user),
    t = p.tasks.find((item) => item.id === cmd.taskId);
  const isTask = cmd.action.startsWith("task.");
  if (isTask && !live(p))
    throw invalid("Restore this project before changing tasks.");
  if (isTask && cmd.action !== "task.create" && (!t || !memberTask(p, t, user)))
    throw denied();
  let message, delivery;
  switch (cmd.action) {
    case "project.edit":
      if (!canManage) throw denied();
      checkDates(cmd.fields);
      if (
        cmd.fields.manager &&
        ![p.owner, ...p.members].includes(cmd.fields.manager)
      )
        throw invalid("The manager must be a project member.");
      if (p.owner !== user && p.manager !== cmd.fields.manager) throw denied();
      Object.assign(p, cmd.fields);
      log(p, "Updated project.", name);
      break;
    case "project.delete":
      if (p.owner !== user) throw denied();
      p.deleted = true;
      break;
    case "project.duplicate":
    case "project.template": {
      if (!canManage) throw denied();
      const copy = duplicateProject(p, user, cmd.action === "project.template");
      await projects().insertOne(copy);
      return { projectId: copy._id };
    }
    case "project.member":
      await memberAction(p, cmd, user);
      break;
    case "project.comment":
      if (!live(p))
        throw invalid("Restore this project before adding comments.");
      if (p.discussion.length >= 250)
        throw invalid("Discussion message limit reached.");
      p.discussion.push({
        id: randomUUID(),
        by: name,
        body: cmd.body,
        at: now(),
      });
      log(p, "Added to the project discussion.", name);
      break;
    case "task.create": {
      if (!canManage) throw denied();
      if (p.tasks.length >= 250)
        throw invalid("This project has reached its task limit.");
      const id = taskId(),
        fields = validateTask(p, cmd.fields, id);
      const item = newTask({ ...fields, status: "To Do" }, user, id);
      p.tasks.push(item);
      if (!fields.draft) transition(p, item, fields.status);
      log(item, "Created task.", name);
      log(p, "Created task · " + item.name, name, false);
      if (!item.draft && item.assignee.type === "member")
        notify(p, item, item.assignee.userId, "Task assigned: " + item.name);
      await update(p);
      if (cmd.send && item.assignee.type === "email")
        delivery = await sendInvitation(p, item, user);
      return { projectId: p._id, taskId: id, delivery };
    }
    case "task.edit": {
      if (!canManage) throw denied();
      const fields = validateTask(p, cmd.fields, t.id);
      if (
        fields.approval &&
        t.status === "Done" &&
        fields.status === "Done" &&
        !t.approvedAt
      )
        throw invalid(
          "Move this task to review before adding an approval requirement.",
        );
      const changed =
        t.assignee.type !== fields.assignee.type ||
        t.assignee.userId !== fields.assignee.userId ||
        t.assignee.email !== fields.assignee.email;
      const deadline = t.due !== fields.due || t.dueTime !== fields.dueTime;
      const published = t.draft && !fields.draft;
      if (changed) {
        t.invite = null;
        t.assignedBy = user;
      }
      if (fields.draft && t.status !== "To Do")
        throw invalid(
          "Move this task to To Do before turning it into a draft.",
        );
      Object.assign(t, { ...fields, status: t.status });
      transition(p, t, fields.status);
      log(
        t,
        changed ? "Updated the assignment." : "Updated task details.",
        name,
        false,
      );
      if (deadline && !t.draft)
        message = "The deadline changed to " + (t.due || "no deadline") + ".";
      if (
        !t.draft &&
        t.assignee.type === "member" &&
        (changed || published || deadline)
      )
        notify(
          p,
          t,
          t.assignee.userId,
          changed || published ? "Task assigned: " + t.name : message,
        );
      break;
    }
    case "task.delete":
      if (!canManage) throw denied();
      p.tasks = p.tasks.filter((item) => item.id !== t.id);
      for (const item of p.tasks)
        item.dependencies = item.dependencies.filter((id) => id !== t.id);
      log(p, "Deleted task · " + t.name, name, false);
      break;
    case "task.invite":
      if (!canManage) throw denied();
      return {
        projectId: p._id,
        taskId: t.id,
        delivery: await sendInvitation(p, t, user),
      };
    case "task.revoke":
      if (!canManage || t.assignee.type !== "email") throw denied();
      t.invite = { state: "Revoked" };
      log(t, "Revoked guest access.", name, false);
      break;
    case "task.review":
      if (!canManage || !t.approval || t.status !== "Review") throw denied();
      if (!cmd.approve && !cmd.feedback)
        throw invalid("Enter feedback before requesting changes.");
      t.feedback = cmd.feedback;
      if (cmd.approve) transition(p, t, "Done", { reviewer: true });
      else t.status = "Changes Required";
      message = cmd.approve
        ? "Approved and completed."
        : "Changes requested. " + cmd.feedback;
      log(t, message, name);
      log(
        p,
        t.name + " · " + (cmd.approve ? "Approved" : "Changes requested"),
        name,
        false,
      );
      if (t.assignee.type === "member")
        notify(p, t, t.assignee.userId, message);
      break;
    case "task.schedule":
      if (!canManage) throw denied();
      checkDates({ start: t.start, due: cmd.due });
      t.due = cmd.due;
      message = "The deadline changed to " + (t.due || "no deadline") + ".";
      log(t, message, name);
      if (t.assignee.type === "member")
        notify(p, t, t.assignee.userId, message);
      break;
    case "task.remind":
      if (!canManage) throw denied();
      message = "Reminder: " + t.name + (t.due ? " is due " + t.due : ".");
      if (t.assignee.type === "member")
        notify(p, t, t.assignee.userId, message);
      else if (
        t.assignee.type !== "email" ||
        !t.notify ||
        !["Sent", "Accepted"].includes(t.invite?.state)
      )
        throw invalid("No active email recipient with notifications enabled.");
      log(t, "Requested a reminder.", name, false);
      break;
    case "task.file.remove":
      if (!canManage || !t.attachments.some((f) => f.id === cmd.fileId))
        throw denied();
      t.attachments = t.attachments.filter((f) => f.id !== cmd.fileId);
      log(t, "Removed an attachment.", name, false);
      break;
    default:
      if (
        !canManage &&
        !(t.assignee.type === "member" && t.assignee.userId === user) &&
        cmd.action !== "task.comment"
      )
        throw denied();
      message = taskEvent(p, t, cmd, user);
  }
  if (t) t.updatedAt = now();
  await update(p);
  const files = collection("habraac_project_files");
  if (cmd.action === "task.file.remove")
    await files.deleteOne({ _id: cmd.fileId, projectId: p._id, taskId: t.id });
  if (cmd.action === "task.delete")
    await files.deleteMany({ projectId: p._id, taskId: t.id });
  if (cmd.action === "project.delete")
    await files.deleteMany({ projectId: p._id });
  if (
    message &&
    t &&
    [
      "task.edit",
      "task.schedule",
      "task.review",
      "task.remind",
      "task.comment",
    ].includes(cmd.action)
  )
    delivery = await emailNotice(p, t, message);
  return { projectId: p._id, taskId: t?.id, delivery };
}
