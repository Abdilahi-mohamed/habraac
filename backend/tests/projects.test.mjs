import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { MongoClient } from "mongodb";

const supplied = process.env.PROJECTS_TEST_MONGODB_URI;
if (!supplied)
  throw Error(
    "Set PROJECTS_TEST_MONGODB_URI to an isolated test database URI.",
  );
const uri = new URL(supplied);
const isolation = "habraac_projects_test_" + randomBytes(6).toString("hex");
uri.pathname = "/" + isolation;
const client = new MongoClient(uri.toString(), {
  serverSelectionTimeoutMS: 12000,
});
const temp = join(tmpdir(), isolation);
await mkdir(temp);
const spool = join(temp, "mail.ndjson");
const hook = join(temp, "resend.cjs");
await writeFile(
  hook,
  `
const {appendFileSync}=require("node:fs");
const original=global.fetch;
global.fetch=(url,options)=>{
  if(String(url)==="https://api.resend.com/emails"){
    appendFileSync(process.env.PROJECTS_TEST_MAIL,options.body+"\\n");
    return Promise.resolve(Response.json({id:"sandbox-"+Date.now()}));
  }
  return original(url,options);
};
`,
);
const salt = randomBytes(16).toString("hex"),
  password = randomBytes(20).toString("hex");
const port = 3081,
  base = "http://127.0.0.1:" + port;
const worker = spawn(
  process.execPath,
  [
    createRequire(import.meta.url).resolve("next/dist/bin/next"),
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    String(port),
  ],
  {
    cwd: "backend",
    stdio: "inherit",
    windowsHide: true,
    env: {
      ...process.env,
      MONGODB_URI: uri.toString(),
      OWNER_USERNAME: "projectowner",
      OWNER_HASH: salt + ":" + scryptSync(password, salt, 64).toString("hex"),
      HTTPS_ONLY: "false",
      HABRAAC_PUBLIC_URL: base,
      PROJECT_EMAIL_FROM: "Habraac <sandbox@example.test>",
      RESEND_API_KEY: "sandbox-only",
      PROJECT_GUEST_OTP_SECRET: randomBytes(32).toString("hex"),
      PROJECT_JOBS_SECRET: "job-sandbox-secret-only-0123456789",
      PROJECTS_TEST_MAIL: spool,
      NODE_OPTIONS:
        '--require "' + hook.split(String.fromCharCode(92)).join("/") + '"',
    },
  },
);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let owner = "",
  guest = "";
async function http(
  path,
  { data, cookie = owner, method, extraHeaders = {}, expect = 200 } = {},
) {
  const form = data instanceof FormData;
  const response = await fetch(base + "/api/" + path, {
    method: method || (data === undefined ? "GET" : "POST"),
    headers: {
      "x-habraac": "1",
      cookie,
      ...extraHeaders,
      ...(!form && data !== undefined
        ? { "content-type": "application/json" }
        : {}),
    },
    body: form ? data : data === undefined ? undefined : JSON.stringify(data),
  });
  const raw = await response.text();
  assert.equal(response.status, expect, path + " " + raw);
  return {
    body: response.headers.get("content-type")?.includes("json")
      ? JSON.parse(raw)
      : raw,
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}
const change = (data, expect = 200) =>
  http("projects", { data, expect }).then((r) => r.body);
const guestAction = (data, expect = 200, cookie = guest) =>
  http("guest-tasks", { data, cookie, expect });
const mail = async () =>
  JSON.parse((await readFile(spool, "utf8")).trim().split("\n").at(-1));
const project = {
  name: "Demo delivery",
  description: "Private project summary",
  icon: "folder",
  color: "mint",
  start: "",
  due: "",
  priority: "Medium",
  privacy: "Private",
  state: "Active",
  manager: "",
};
const fields = {
  name: "Prepare handoff",
  description: "Share a draft.",
  deliverables: "One PDF.",
  internalNotes: "OWNER_ONLY_NOTE",
  status: "To Do",
  priority: "High",
  start: "",
  due: "",
  dueTime: "",
  timezoneOffset: 0,
  estimate: 2,
  tags: ["handoff"],
  assignee: { type: "email", email: "sandbox@example.test" },
  subtasks: [{ id: randomUUID(), name: "Prepare draft", done: false }],
  restricted: false,
  approval: true,
  notify: true,
  draft: false,
  reminder: "",
  recurrence: { kind: "none", days: 1 },
  dependencies: [],
};
try {
  await client.connect();
  for (let i = 0; i < 45; i++) {
    try {
      await http("projects", { cookie: "", expect: 401 });
      break;
    } catch (e) {
      if (i === 44) throw e;
      await pause(350);
    }
  }
  owner = (
    await http("session", {
      data: { username: "projectowner", password },
      cookie: "",
    })
  ).cookie;
  assert(owner?.startsWith("habraac="));
  const first = (await change({ action: "project.create", fields: project }))
    .projectId;
  const second = (
    await change({
      action: "project.create",
      fields: { ...project, name: "Second project" },
    })
  ).projectId;
  const last = (
    await change({
      action: "project.create",
      fields: { ...project, name: "Unrelated" },
    })
  ).projectId;
  const a = await change({
    action: "task.create",
    projectId: first,
    fields,
    send: true,
  });
  assert.equal(a.delivery.state, "Sent");
  const inviteEmail = await mail();
  assert(inviteEmail.html.includes("View My Task"));
  assert(!inviteEmail.html.includes("OWNER_ONLY_NOTE"));
  const token = inviteEmail.html.match(/\/guest#([a-f0-9]{64})/)[1];
  const b = await change({
    action: "task.create",
    projectId: second,
    fields: { ...fields, name: "Second handoff" },
    send: true,
  });
  const unrelated = await change({
    action: "task.create",
    projectId: last,
    fields: {
      ...fields,
      name: "Other recipient",
      assignee: { type: "email", email: "other@example.test" },
    },
    send: true,
  });
  const ids = { projectId: first, taskId: a.taskId };
  await change({ action: "task.move", ...ids, status: "Done" }, 400);
  await guestAction(
    {
      action: "task.check",
      taskId: a.taskId,
      subtaskId: fields.subtasks[0].id,
      done: true,
    },
    403,
    "",
  );
  await guestAction({ action: "otp.send", token });
  const verification = await mail();
  const code = verification.html.match(/<b>(\d{8})<\/b>/)[1];
  const wrong = code === "11111111" ? "22222222" : "11111111";
  await guestAction({ action: "otp.verify", token, code: wrong }, 403, "");
  guest = (
    await guestAction(
      { action: "otp.verify", token, code, linkAccount: true },
      200,
      owner,
    )
  ).cookie;
  assert(guest?.startsWith("habraac_guest="));
  const resumed = await guestAction({ action: "account.resume" }, 200, owner);
  assert(resumed.cookie?.startsWith("habraac_guest="));
  await guestAction({ action: "otp.verify", token, code }, 403, "");
  await http("projects", { cookie: guest, expect: 401 });
  await http("data", { cookie: guest, expect: 401 });
  const visible = (await http("guest-tasks", { cookie: guest })).body.tasks;
  assert.deepEqual(
    new Set(visible.map((t) => t.id)),
    new Set([a.taskId, b.taskId]),
  );
  assert(!JSON.stringify(visible).includes("OWNER_ONLY_NOTE"));
  assert(!JSON.stringify(visible).includes(first));
  await guestAction(
    { action: "task.move", taskId: unrelated.taskId, status: "In Progress" },
    403,
  );
  await guestAction(
    { action: "task.move", taskId: a.taskId, status: "Done" },
    400,
  );
  await guestAction({
    action: "task.check",
    taskId: a.taskId,
    subtaskId: fields.subtasks[0].id,
    done: true,
  });
  const upload = (name, shared) => {
    const file = new FormData();
    file.set("taskId", a.taskId);
    file.set("projectId", first);
    file.set("guestVisible", String(shared));
    file.set(
      "file",
      new Blob(["%PDF-1.7 fake sandbox body"], { type: "application/pdf" }),
      name,
    );
    return file;
  };
  const privateId = (
    await http("projects/files", { data: upload("private.pdf", false) })
  ).body.id;
  const sharedId = (
    await http("guest-tasks/files", {
      data: upload("deliverable.pdf", true),
      cookie: guest,
    })
  ).body.id;
  await http("guest-tasks/files?taskId=" + a.taskId + "&fileId=" + privateId, {
    cookie: guest,
    expect: 403,
  });
  assert(
    (
      await http(
        "guest-tasks/files?taskId=" + a.taskId + "&fileId=" + sharedId,
        { cookie: guest },
      )
    ).body.startsWith("%PDF"),
  );
  await guestAction({
    action: "task.comment",
    taskId: a.taskId,
    body: "Draft ready.",
  });
  await guestAction({
    action: "task.move",
    taskId: a.taskId,
    status: "Review",
  });
  await change({
    action: "task.review",
    ...ids,
    approve: false,
    feedback: "Add a summary.",
  });
  assert((await mail()).html.includes("Add a summary."));
  await guestAction({
    action: "task.move",
    taskId: a.taskId,
    status: "Review",
  });
  await change({ action: "task.review", ...ids, approve: true, feedback: "" });
  const projects = (await http("projects")).body.projects;
  const ready = projects.find((p) => p.id === first).tasks[0];
  assert.equal(ready.status, "Done");
  assert(ready.approvedAt);
  assert.equal(projects.find((p) => p.id === second).tasks.length, 1);
  await change(
    {
      action: "task.edit",
      projectId: second,
      taskId: b.taskId,
      fields: { ...fields, dependencies: [b.taskId] },
    },
    400,
  );
  await change({ action: "task.revoke", ...ids });
  await http("guest-tasks/files?taskId=" + a.taskId + "&fileId=" + sharedId, {
    cookie: guest,
    expect: 403,
  });
  await guestAction(
    { action: "task.comment", taskId: a.taskId, body: "Should be denied." },
    403,
  );
  assert.deepEqual(
    (await http("guest-tasks", { cookie: guest })).body.tasks.map((t) => t.id),
    [b.taskId],
  );
  await change({
    action: "task.create",
    projectId: second,
    fields: {
      ...fields,
      name: "Job check",
      assignee: { type: "none" },
      reminder: new Date(Date.now() - 1000).toISOString(),
    },
    send: false,
  });
  const jobHeaders = {
    authorization: "Bearer job-sandbox-secret-only-0123456789",
  };
  const firstRun = await http("projects/jobs", {
    method: "POST",
    extraHeaders: jobHeaders,
  });
  assert.equal(firstRun.body.processed, 1);
  const nextRun = await http("projects/jobs", {
    method: "POST",
    extraHeaders: jobHeaders,
  });
  assert.equal(nextRun.body.processed, 0);
  const snapshot = process.env.PROJECTS_TEST_SNAPSHOT;
  if (snapshot)
    await writeFile(
      snapshot,
      JSON.stringify({
        projects: (await http("projects")).body,
        guest: (await http("guest-tasks", { cookie: guest })).body,
      }),
    );
  console.log(
    "Projects integration assertions passed with MongoDB and a captured email transport.",
  );
} finally {
  worker.kill();
  if (
    client.topology?.isConnected() &&
    /^habraac_projects_test_[a-f0-9]{12}$/.test(isolation)
  )
    await client.db(isolation).dropDatabase();
  await client.close();
  await rm(hook, { force: true });
  await rm(spool, { force: true });
}
