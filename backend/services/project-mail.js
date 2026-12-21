import { collection } from "../config/database.js";

const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[ch],
  );
export class ProjectError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function portalLink(token) {
  const base = process.env.HABRAAC_PUBLIC_URL;
  if (!base)
    throw new ProjectError("HABRAAC_PUBLIC_URL is not configured.", 503);
  const origin = new URL(base);
  if (
    origin.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(origin.hostname)
  )
    throw new ProjectError(
      "The guest portal requires a public HTTPS URL.",
      503,
    );
  const url = new URL("/guest", origin);
  if (token) url.hash = token;
  return url.toString();
}
const emailHtml = (body, button) =>
  '<div style="background:#080F20;color:#F8FAFC;padding:28px;font:16px Arial,sans-serif">' +
  '<div style="max-width:540px;margin:auto;background:#101A2E;border:1px solid #2D3B54;border-radius:16px;padding:24px">' +
  '<div style="color:#63F5AE;font-weight:bold;font-size:25px">Habraac</div>' +
  body +
  (button
    ? '<p><a style="display:inline-block;padding:12px 18px;border-radius:10px;background:#63F5AE;color:#080F20;font-weight:bold;text-decoration:none" href="' +
      escape(button) +
      '">View My Task</a></p>'
    : "") +
  '<p style="color:#94A3B8">Projects &amp; Tasks Management</p></div></div>';

export function invitationMessage(task, sender, token) {
  return {
    subject: "Habraac — New Task Assigned: " + task.name,
    html: emailHtml(
      "<p>Hello,</p><p>You have been assigned a task by " +
        escape(sender) +
        ".</p>" +
        "<p><b>Task:</b> " +
        escape(task.name) +
        "<br><b>Priority:</b> " +
        escape(task.priority) +
        "<br><b>Start date:</b> " +
        escape(task.start || "—") +
        "<br><b>Deadline:</b> " +
        escape(task.due || "—") +
        "</p><p>" +
        escape(task.description).replaceAll("\n", "<br>") +
        "</p><p>Verify your email to access your task securely.</p>",
      portalLink(token),
    ),
  };
}
export function codeMessage(code) {
  return {
    subject: "Habraac — Your verification code",
    html: emailHtml(
      '<p>Enter this code in the guest portal. It expires in 10 minutes.</p><p style="font-size:26px;letter-spacing:4px"><b>' +
        code +
        "</b></p>",
    ),
  };
}
export function noticeMessage(taskName, message) {
  return {
    subject: "Habraac — " + taskName,
    html: emailHtml("<p>" + escape(message) + "</p>"),
  };
}
export async function sendEmail(key, to, message, projectId, taskId) {
  const log = collection("habraac_project_mail");
  let outcome;
  if (!process.env.RESEND_API_KEY || !process.env.PROJECT_EMAIL_FROM) {
    outcome = { state: "Failed", reason: "Resend is not configured." };
  } else {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + process.env.RESEND_API_KEY,
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify({
          from: process.env.PROJECT_EMAIL_FROM,
          to,
          ...message,
        }),
        signal: AbortSignal.timeout(10000),
      });
      const result = await response.json();
      outcome =
        response.ok && typeof result.id === "string"
          ? { state: "Sent", providerId: result.id }
          : {
              state: "Failed",
              reason: "Resend rejected the request (" + response.status + ").",
            };
    } catch {
      outcome = {
        state: "Failed",
        reason: "The email provider could not be reached.",
      };
    }
  }
  await log.updateOne(
    { _id: key },
    { $set: { projectId, taskId, ...outcome, updatedAt: new Date() } },
    { upsert: true },
  );
  return outcome;
}
