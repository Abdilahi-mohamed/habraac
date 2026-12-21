import { createHash } from "node:crypto";
import { collection } from "../config/database.js";
import { sendEmail, noticeMessage } from "./project-mail.js";
import {
  projects,
  now,
  complete,
  dueAt,
  notify,
  update,
} from "./project-workflow.js";

const jobs = () => collection("habraac_project_jobs");
export async function runProjectJobs() {
  const at = now();
  const cursor = projects().find({
    deleted: false,
    state: { $nin: ["Archived", "Template"] },
    "tasks.0": { $exists: true },
  });
  let processed = 0,
    failures = 0;
  for await (const p of cursor)
    for (const t of p.tasks) {
      if (t.draft || complete(t)) continue;
      const due = dueAt(t);
      const alarms = [
        ["reminder", t.reminder, "Reminder: " + t.name],
        [
          "due-soon",
          due && new Date(Date.parse(due) - 86400000).toISOString(),
          "Deadline approaching: " + t.name,
        ],
        ["overdue", due, "Task overdue: " + t.name],
      ];
      for (const [kind, when, message] of alarms) {
        if (!when || when > at || (kind === "due-soon" && due < at)) continue;
        const key =
          "alarm-" +
          createHash("sha256")
            .update(p._id + ":" + t.id + ":" + kind + ":" + when)
            .digest("hex");
        const claim = await jobs()
          .updateOne(
            { _id: key },
            { $setOnInsert: { createdAt: new Date() } },
            { upsert: true },
          )
          .catch((e) => (e.code === 11000 ? null : Promise.reject(e)));
        if (!claim?.upsertedCount) continue;
        const fresh = await projects().findOne({
          _id: p._id,
          deleted: false,
          state: { $nin: ["Archived", "Template"] },
        });
        const task = fresh?.tasks.find((item) => item.id === t.id);
        if (
          !task ||
          task.draft ||
          complete(task) ||
          (kind === "reminder"
            ? task.reminder !== t.reminder
            : dueAt(task) !== due)
        )
          continue;
        try {
          notify(fresh, task, fresh.owner, message, key);
          if (
            task.assignee.type === "member" &&
            task.assignee.userId !== fresh.owner
          )
            notify(fresh, task, task.assignee.userId, message, key + "-member");
          await update(fresh);
        } catch (e) {
          await jobs().deleteOne({ _id: key });
          if (e.status !== 409) throw e;
          continue;
        }
        const email =
          task.assignee.type === "email" &&
          task.notify &&
          ["Sent", "Accepted"].includes(task.invite?.state)
            ? await sendEmail(
                key,
                task.assignee.email,
                noticeMessage(task.name, message),
                p._id,
                task.id,
              )
            : null;
        if (email?.state === "Failed") failures++;
        await jobs().updateOne(
          { _id: key },
          {
            $set: {
              completedAt: new Date(),
              delivery: email?.state || "In-app",
            },
          },
        );
        processed++;
      }
    }
  return { processed, failures };
}
