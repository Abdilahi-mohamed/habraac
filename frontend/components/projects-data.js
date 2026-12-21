export const statuses = [
  "To Do",
  "In Progress",
  "Review",
  "Done",
  "Blocked",
  "Changes Required",
];
export const priorities = ["Urgent", "High", "Medium", "Low"];
export const colors = ["mint", "blue", "violet", "rose", "amber"];
export const icons = ["folder", "code", "design", "briefcase", "target"];
export const label = (id) =>
  id === "owner" ? "Owner" : id?.replace(/^user:/, "") || "—";
export const assigned = (t) =>
  t.assignee?.type === "email"
    ? t.assignee.email
    : t.assignee?.type === "member"
      ? label(t.assignee.userId)
      : t.assignee?.type === "external"
        ? "Guest"
        : "Unassigned";
export const localDate = (date = new Date()) =>
  new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const prettyDate = (date) =>
  date
    ? new Intl.DateTimeFormat("en", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(date + "T00:00:00Z"))
    : "—";
export const timestamp = (value) =>
  value
    ? new Date(value).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
export const complete = (t) => t.status === "Done";
export const overdue = (t) =>
  !t.draft && !complete(t) && t.due && t.due < localDate();
export function progress(tasks) {
  const published = tasks.filter((t) => !t.draft);
  const done = published.filter(complete).length;
  return {
    done,
    total: published.length,
    percent: published.length ? Math.round((done / published.length) * 100) : 0,
  };
}
export function newProject() {
  return {
    name: "",
    description: "",
    color: "mint",
    icon: "folder",
    start: "",
    due: "",
    priority: "Medium",
    privacy: "Private",
    state: "Active",
    manager: "",
  };
}
export function newTask(status = "To Do") {
  return {
    name: "",
    description: "",
    deliverables: "",
    internalNotes: "",
    status,
    priority: "Medium",
    start: "",
    due: "",
    dueTime: "",
    timezoneOffset: new Date().getTimezoneOffset(),
    estimate: 0,
    tags: [],
    assignee: { type: "none" },
    subtasks: [],
    restricted: false,
    approval: false,
    notify: true,
    draft: false,
    reminder: "",
    recurrence: { kind: "none", days: 1 },
    dependencies: [],
  };
}
export async function request(path, data, signal) {
  const form = data instanceof FormData;
  const r = await fetch("/api/" + path, {
    method: data === undefined ? "GET" : "POST",
    cache: "no-store",
    signal,
    headers: {
      "x-habraac": "1",
      ...(form || data === undefined
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body: data === undefined ? undefined : form ? data : JSON.stringify(data),
  });
  const value = await r
    .json()
    .catch(() => "The project service did not return a response.");
  if (!r.ok)
    throw Object.assign(
      new Error(typeof value === "string" ? value : "Request failed."),
      { status: r.status },
    );
  return value;
}
export async function upload(path, ids, file, guestVisible = false) {
  const form = new FormData();
  for (const [k, v] of Object.entries(ids)) form.set(k, v);
  form.set("file", file);
  form.set("guestVisible", String(guestVisible));
  return request(path + "/files", form);
}
export async function readFile(path, ids, file, preview = false) {
  const params = new URLSearchParams({
    ...ids,
    fileId: file.id,
    ...(preview ? { preview: "1" } : {}),
  });
  const r = await fetch("/api/" + path + "/files?" + params, {
    headers: { "x-habraac": "1" },
    cache: "no-store",
  });
  if (!r.ok) throw new Error("Access denied or file unavailable.");
  const object = URL.createObjectURL(await r.blob());
  if (preview) return object;
  const link = Object.assign(document.createElement("a"), {
    href: object,
    download: file.name,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(object), 1000);
}
