import { useState } from "react";
import { ArrowDown, ArrowUp, Paperclip, Plus, Send, X } from "lucide-react";
import { Modal } from "./TradeEditor";
import {
  colors,
  icons,
  label,
  newProject,
  newTask,
  priorities,
  statuses,
  upload,
} from "./projects-data";

export function Input({
  label,
  type = "text",
  options,
  value,
  change,
  ...props
}) {
  return (
    <label>
      {label}
      {options ? (
        <select
          value={value}
          onChange={(e) => change(e.target.value)}
          {...props}
        >
          {options.map((opt) => {
            const [key, name] = Array.isArray(opt) ? opt : [opt, opt];
            return (
              <option key={key} value={key}>
                {name}
              </option>
            );
          })}
        </select>
      ) : type === "textarea" ? (
        <textarea
          value={value}
          onChange={(e) => change(e.target.value)}
          {...props}
        />
      ) : (
        <input
          type={type}
          value={type === "checkbox" ? undefined : value}
          checked={type === "checkbox" ? !!value : undefined}
          onChange={(e) =>
            change(
              type === "checkbox"
                ? e.target.checked
                : type === "number"
                  ? Number(e.target.value)
                  : e.target.value,
            )
          }
          {...props}
        />
      )}
    </label>
  );
}
const accessor = (data, set) => (key, name, props) => (
  <Input
    key={key}
    label={name}
    value={data[key]}
    change={(value) => set((current) => ({ ...current, [key]: value }))}
    {...props}
  />
);
function Top({ title, close }) {
  return (
    <div className="pm-line">
      <h2>{title}</h2>
      <button type="button" onClick={close} aria-label="Close">
        <X />
      </button>
    </div>
  );
}
export function ProjectForm({ project, close, command }) {
  const [data, set] = useState(() =>
    Object.fromEntries(
      Object.entries(newProject()).map(([k, v]) => [k, project?.[k] ?? v]),
    ),
  );
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  const field = accessor(data, set);
  const title = project ? "Edit project" : "New project";
  const [members, setMembers] = useState("");
  const usernames = [
    ...new Set(
      members
        .split(",")
        .map((name) => name.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  const managerOptions =
    project?.members || usernames.map((name) => "user:" + name);
  return (
    <Modal close={close} title={title}>
      <form
        className="pm-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          lock(true);
          warn("");
          try {
            await command({
              action: project ? "project.edit" : "project.create",
              projectId: project?.id,
              fields: data,
              members: project ? undefined : usernames,
            });
            close();
          } catch (error) {
            warn(error.message);
          } finally {
            lock(false);
          }
        }}
      >
        <Top {...{ title, close }} />
        {field("name", "Project name", { required: true, maxLength: 150 })}
        {field("description", "Description", {
          type: "textarea",
          rows: 3,
          maxLength: 8000,
        })}
        {!project && (
          <Input
            label="Invite existing Habraac usernames (comma separated)"
            value={members}
            change={(value) => {
              setMembers(value);
              set((current) => ({ ...current, manager: "" }));
            }}
          />
        )}
        <div className="pm-fields">
          {field("icon", "Project icon", { options: icons })}
          {field("color", "Project color", { options: colors })}
          <label>
            Project owner
            <input value={project?.ownerName || "Me"} readOnly />
          </label>
          {field("manager", "Project manager", {
            options: [
              ["", "Owner"],
              ...managerOptions.map((m) => [m, label(m)]),
            ],
            disabled: !!project && !project.isOwner,
          })}
          {field("start", "Start date", { type: "date" })}
          {field("due", "Deadline", {
            type: "date",
            min: data.start || undefined,
          })}
          {field("priority", "Priority", { options: priorities })}
          {field("privacy", "Privacy", {
            options: ["Private", "Invited Members Only"],
          })}
          {field("state", "Status", {
            options: ["Active", "Planned", "Completed", "Archived", "Template"],
          })}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="pm-actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {project ? "Save project" : "Create project"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
const timeField = (s) =>
  s
    ? new Date(Date.parse(s) - new Date(s).getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16)
    : "";
export function TaskForm({
  project,
  task,
  startStatus,
  projects,
  userId,
  close,
  submit,
}) {
  const [projectId, pick] = useState(project.id);
  const [data, set] = useState(() =>
    Object.fromEntries(
      Object.entries(newTask(startStatus)).map(([k, v]) => [k, task?.[k] ?? v]),
    ),
  );
  const [assigneeMode, mode] = useState(() =>
    task?.assignee?.type === "email"
      ? "email"
      : task?.assignee?.type === "member" && task.assignee.userId === userId
        ? "self"
        : task?.assignee?.type || "none",
  );
  const [email, setEmail] = useState(task?.assignee?.email || "");
  const [member, setMember] = useState(task?.assignee?.userId || "");
  const [tags, setTags] = useState(data.tags.join(", "));
  const [queued, queue] = useState([]);
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  const chosen = projects.find((p) => p.id === projectId) || project;
  const field = accessor(data, set);
  const patch = (items) => set((d) => ({ ...d, subtasks: items }));
  const title = task ? "Edit task" : "New task";
  const pickFiles = (files) =>
    queue((items) => [...items, ...Array.from(files)].slice(0, 25));
  async function save(intent) {
    if (busy) return;
    lock(true);
    warn("");
    const assignee =
      assigneeMode === "self"
        ? { type: "member", userId }
        : assigneeMode === "member"
          ? { type: "member", userId: member }
          : assigneeMode === "email"
            ? { type: "email", email }
            : { type: "none" };
    try {
      const fields = {
        ...data,
        assignee,
        tags: tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        timezoneOffset: data.due
          ? new Date(
              data.due + "T" + (data.dueTime || "23:59"),
            ).getTimezoneOffset()
          : new Date().getTimezoneOffset(),
        draft: intent === "draft",
        status: intent === "draft" ? "To Do" : data.status,
        subtasks: data.subtasks.filter((s) => s.name.trim()),
      };
      await submit(
        {
          action: task ? "task.edit" : "task.create",
          projectId,
          taskId: task?.id,
          fields,
          send: false,
        },
        queued,
        intent === "send",
      );
      close();
    } catch (error) {
      warn(error.message);
    } finally {
      lock(false);
    }
  }
  const shift = (index, by) => {
    const items = [...data.subtasks];
    [items[index], items[index + by]] = [items[index + by], items[index]];
    patch(items);
  };
  return (
    <Modal
      close={() => {
        if (!busy) close();
      }}
      title={title}
    >
      <form
        className="pm-form"
        onSubmit={(e) => {
          e.preventDefault();
          save(e.nativeEvent.submitter?.value || "save");
        }}
      >
        <Top
          title={title}
          close={() => {
            if (!busy) close();
          }}
        />
        {field("name", "Task name", { required: true, maxLength: 150 })}
        <div className="pm-fields">
          <Input
            label="Project"
            options={projects.map((p) => [p.id, p.name])}
            value={projectId}
            change={(value) => {
              pick(value);
              setMember("");
              set((d) => ({ ...d, dependencies: [] }));
            }}
            disabled={!!task}
          />
          <Input
            label="Assignment"
            options={[
              ["none", "Unassigned"],
              ["self", "Assign to myself"],
              ["member", "Existing member"],
              ["email", "Email address"],
            ]}
            value={assigneeMode}
            change={mode}
          />
          {assigneeMode === "member" && (
            <Input
              label="Assign to"
              options={[
                ["", "Choose a member"],
                ...[chosen.owner, ...chosen.members].map((u) => [u, label(u)]),
              ]}
              value={member}
              change={setMember}
              required
            />
          )}
          {assigneeMode === "email" && (
            <Input
              label="Recipient email"
              type="email"
              value={email}
              change={setEmail}
              required
              maxLength={254}
            />
          )}
          {field("status", "Status", {
            options: statuses.filter(
              (s) => s !== "Changes Required" || data.status === s,
            ),
          })}
          {field("priority", "Priority", { options: priorities })}
          {field("start", "Start date", { type: "date" })}
          {field("due", "Due date", {
            type: "date",
            min: data.start || undefined,
          })}
          {field("dueTime", "Due time", { type: "time" })}
          {field("estimate", "Estimated hours", {
            type: "number",
            min: 0,
            step: 0.25,
            max: 10000,
          })}
          <Input
            label="Tags (comma separated)"
            value={tags}
            change={setTags}
            maxLength={450}
          />
        </div>
        {field("description", "Description", {
          type: "textarea",
          rows: 3,
          maxLength: 12000,
        })}
        {field("deliverables", "Expected deliverables", {
          type: "textarea",
          rows: 2,
          maxLength: 6000,
        })}
        <fieldset>
          <legend>Subtasks</legend>
          <div className="pm-checklist">
            {data.subtasks.map((item, i) => (
              <div key={item.id}>
                <input
                  aria-label={"Complete subtask " + (i + 1)}
                  type="checkbox"
                  checked={item.done}
                  onChange={(e) =>
                    patch(
                      data.subtasks.map((s) =>
                        s.id === item.id ? { ...s, done: e.target.checked } : s,
                      ),
                    )
                  }
                />
                <input
                  aria-label={"Subtask " + (i + 1)}
                  value={item.name}
                  maxLength={150}
                  onChange={(e) =>
                    patch(
                      data.subtasks.map((s) =>
                        s.id === item.id ? { ...s, name: e.target.value } : s,
                      ),
                    )
                  }
                />
                <button
                  type="button"
                  aria-label="Move subtask up"
                  disabled={!i}
                  onClick={() => shift(i, -1)}
                >
                  <ArrowUp />
                </button>
                <button
                  type="button"
                  aria-label="Move subtask down"
                  disabled={i === data.subtasks.length - 1}
                  onClick={() => shift(i, 1)}
                >
                  <ArrowDown />
                </button>
                <button
                  type="button"
                  aria-label="Remove subtask"
                  onClick={() =>
                    patch(data.subtasks.filter((s) => s.id !== item.id))
                  }
                >
                  <X />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="link"
            disabled={data.subtasks.length >= 400}
            onClick={() =>
              patch([
                ...data.subtasks,
                { id: crypto.randomUUID(), name: "", done: false },
              ])
            }
          >
            <Plus /> Add subtask
          </button>
        </fieldset>
        <fieldset
          className="pm-upload"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pickFiles(e.dataTransfer.files);
          }}
        >
          <legend>Attachments</legend>
          <label>
            <Paperclip /> Attach files or drop them here
            <input
              type="file"
              multiple
              accept=".png,.jpg,.jpeg,.webp,.pdf,.docx"
              onChange={(e) => {
                pickFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {queued.map((file, i) => (
            <div key={i} className="pm-line">
              <span>{file.name}</span>
              <button
                type="button"
                aria-label={"Remove " + file.name}
                onClick={() => queue(queued.filter((_, j) => i !== j))}
              >
                <X />
              </button>
            </div>
          ))}
        </fieldset>
        <details>
          <summary>Workflow and reminders</summary>
          <div className="pm-fields">
            {field("notify", "Email updates", { type: "checkbox" })}
            <Input
              label="Only the assignee and project administrators can access this task"
              type="checkbox"
              value={assigneeMode === "email" || data.restricted}
              change={(restricted) => set((d) => ({ ...d, restricted }))}
              disabled={assigneeMode === "email"}
            />
            {field("approval", "Require approval before completion", {
              type: "checkbox",
            })}
            <Input
              label="Remind at (local time)"
              type="datetime-local"
              value={timeField(data.reminder)}
              change={(value) =>
                set((d) => ({
                  ...d,
                  reminder: value ? new Date(value).toISOString() : "",
                }))
              }
            />
            {data.due && (
              <Input
                label="Quick reminder"
                options={[
                  ["", "Select lead time"],
                  ["1", "1 hour before"],
                  ["24", "1 day before"],
                  ["72", "3 days before"],
                ]}
                value=""
                change={(hours) => {
                  if (hours)
                    set((d) => ({
                      ...d,
                      reminder: new Date(
                        +new Date(d.due + "T" + (d.dueTime || "23:59")) -
                          Number(hours) * 3600000,
                      ).toISOString(),
                    }));
                }}
              />
            )}
            <Input
              label="Repeat after completion"
              options={["none", "daily", "weekly", "monthly", "custom"]}
              value={data.recurrence.kind}
              change={(kind) =>
                set((d) => ({ ...d, recurrence: { ...d.recurrence, kind } }))
              }
            />
            {data.recurrence.kind === "custom" && (
              <Input
                label="Repeat every (days)"
                type="number"
                min={1}
                max={365}
                required
                value={data.recurrence.days}
                change={(days) =>
                  set((d) => ({ ...d, recurrence: { ...d.recurrence, days } }))
                }
              />
            )}
            <label>
              Task dependencies
              <select
                multiple
                value={data.dependencies}
                onChange={(e) =>
                  set((d) => ({
                    ...d,
                    dependencies: [...e.target.selectedOptions].map(
                      (o) => o.value,
                    ),
                  }))
                }
              >
                {chosen.tasks
                  .filter((t) => t.id !== task?.id && !t.draft)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {field("internalNotes", "Internal notes", {
            type: "textarea",
            rows: 2,
            maxLength: 6000,
          })}
        </details>
        {error && <p role="alert">{error}</p>}
        <div className="pm-actions">
          <button type="button" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button type="submit" value="draft" disabled={busy}>
            Save draft
          </button>
          <button
            className="primary"
            type="submit"
            value="save"
            disabled={busy}
          >
            {task ? "Save task" : "Create task"}
          </button>
          {assigneeMode === "email" && (
            <button
              className="primary"
              type="submit"
              value="send"
              disabled={busy}
            >
              <Send /> {task ? "Save & send" : "Create & send task"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
