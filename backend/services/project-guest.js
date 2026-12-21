import { randomBytes, randomInt, createHash, createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { collection } from "../config/database.js";
import {
  ProjectError,
  invitationMessage,
  codeMessage,
  sendEmail,
} from "./project-mail.js";
import {
  projects,
  now,
  denied,
  invalid,
  actor,
  live,
  guestAssigned,
  guestQuery,
  guestView,
  update,
  log,
  notify,
  taskEvent,
} from "./project-workflow.js";

const sessions = () => collection("habraac_guest_sessions");
const cookie = "habraac_guest";
const sha = (value) => createHash("sha256").update(value).digest("hex");
const validTTL = (ms) => new Date(Date.now() + ms).toISOString();
function secret() {
  const key = process.env.PROJECT_GUEST_OTP_SECRET;
  if (!key || key.length < 32)
    throw new ProjectError("Guest email verification is not configured.", 503);
  return key;
}
const otpHash = (token, code) =>
  createHmac("sha256", secret())
    .update(token + ":" + code)
    .digest("hex");

export async function sendInvitation(p, t, userId) {
  if (!live(p) || t.draft || t.assignee.type !== "email")
    throw invalid("Choose an email assignee and publish the task first.");
  if (
    ["Pending", "Sent"].includes(t.invite?.state) &&
    t.invite.sentAt > validTTL(-60000)
  )
    throw invalid("Wait a minute before resending a task invitation.");
  const token = randomBytes(32).toString("hex"),
    digest = sha(token);
  let message;
  try {
    secret();
    message = invitationMessage(t, actor(userId), token);
  } catch (e) {
    if (!(e instanceof ProjectError)) throw e;
    if (!["Sent", "Accepted"].includes(t.invite?.state))
      t.invite = { state: "Failed", reason: e.message };
    await update(p);
    return { state: "Failed", reason: e.message };
  }
  const previous = t.invite;
  t.invite = {
    state: previous?.state === "Accepted" ? "Accepted" : "Pending",
    digest,
    expires: validTTL(259200000),
    sentAt: now(),
  };
  await update(p);
  const outcome = await sendEmail(
    "invite-" + digest,
    t.assignee.email,
    message,
    p._id,
    t.id,
  );
  const invite =
    outcome.state === "Failed" && previous?.state === "Accepted"
      ? previous
      : { ...t.invite, state: outcome.state, reason: outcome.reason || "" };
  await projects().updateOne(
    {
      _id: p._id,
      deleted: false,
      tasks: { $elemMatch: { id: t.id, "invite.digest": digest } },
    },
    { $set: { "tasks.$.invite": invite }, $inc: { version: 1 } },
  );
  return outcome;
}
export async function guestIdentity() {
  const token = (await cookies()).get(cookie)?.value;
  return token && /^[a-f0-9]{64}$/.test(token)
    ? sessions().findOne({ _id: sha(token), expires: { $gt: new Date() } })
    : null;
}
export async function guestList(identity) {
  const results = await projects()
    .find(guestQuery(identity.email))
    .limit(100)
    .toArray();
  return {
    tasks: results.flatMap((p) =>
      p.tasks.filter((t) => guestAssigned(t, identity.email)).map(guestView),
    ),
  };
}
export async function guestMatch(identity, id) {
  if (!identity) throw denied();
  const p = await projects().findOne({
    ...guestQuery(identity.email),
    "tasks.id": id,
  });
  const t = p?.tasks.find((item) => item.id === id);
  if (!t || !guestAssigned(t, identity.email)) throw denied();
  return { p, t };
}
async function inviteMatch(token) {
  const digest = sha(token);
  const p = await projects().findOne({
    deleted: false,
    state: { $nin: ["Archived", "Template"] },
    tasks: {
      $elemMatch: {
        "invite.digest": digest,
        "invite.state": "Sent",
        "invite.expires": { $gt: now() },
        draft: false,
      },
    },
  });
  const t = p?.tasks.find(
    (item) =>
      item.invite?.digest === digest &&
      item.invite.state === "Sent" &&
      item.invite.expires > now(),
  );
  if (!t || t.assignee.type !== "email") throw denied();
  return { p, t, digest };
}
async function startGuestSession(email) {
  const token = randomBytes(32).toString("hex"),
    expires = new Date(Date.now() + 86400000);
  const jar = await cookies(),
    old = jar.get(cookie)?.value;
  if (old) await sessions().deleteOne({ _id: sha(old) });
  await sessions().insertOne({
    _id: sha(token),
    email,
    expires,
  });
  jar.set(cookie, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires,
    secure: process.env.HABRAAC_PUBLIC_URL?.startsWith("https:") || false,
  });
}

export async function guestCommand(cmd, userId) {
  if (cmd.action === "account.resume") {
    if (!userId) throw denied();
    const link = await collection("habraac_guest_account_links").findOne({
      _id: userId,
    });
    if (
      !link ||
      !(await projects().findOne(guestQuery(link.email), {
        projection: { _id: 1 },
      }))
    )
      throw denied();
    await startGuestSession(link.email);
    return {};
  }
  if (cmd.action === "otp.send") {
    const { p, t, digest } = await inviteMatch(cmd.token);
    const count = t.invite.otp?.sends || 0;
    if (count >= 5 || t.invite.otp?.sentAt > validTTL(-60000))
      throw new ProjectError(
        "Wait before requesting another code, or ask for a new invitation.",
        429,
      );
    const code = String(randomInt(10000000, 100000000));
    t.invite.otp = {
      digest: otpHash(cmd.token, code),
      expires: validTTL(600000),
      sentAt: now(),
      sends: count + 1,
      attempts: 0,
    };
    await update(p);
    const result = await sendEmail(
      "otp-" + digest + "-" + (count + 1),
      t.assignee.email,
      codeMessage(code),
      p._id,
      t.id,
    );
    if (result.state !== "Sent") throw new ProjectError(result.reason, 503);
    return { sent: true };
  }
  if (cmd.action === "otp.verify") {
    const { p, t } = await inviteMatch(cmd.token);
    const challenge = t.invite.otp;
    if (!challenge || challenge.expires < now() || challenge.attempts >= 5)
      throw denied();
    if (otpHash(cmd.token, cmd.code) !== challenge.digest) {
      challenge.attempts++;
      await update(p);
      throw denied();
    }
    t.invite = { state: "Accepted", acceptedAt: now() };
    log(t, "Verified the assigned email.", "Guest");
    notify(p, t, p.owner, "Invitation accepted: " + t.name);
    await update(p);
    let linked = false;
    if (cmd.linkAccount && userId) {
      try {
        await collection("habraac_guest_account_links").updateOne(
          { _id: userId, email: t.assignee.email },
          { $setOnInsert: { email: t.assignee.email, verifiedAt: new Date() } },
          { upsert: true },
        );
        linked = true;
      } catch (e) {
        if (e.code !== 11000) throw e;
      }
    }
    await startGuestSession(t.assignee.email);
    return { taskId: t.id, linked };
  }
  const identity = await guestIdentity();
  if (cmd.action === "logout") {
    if (identity) await sessions().deleteOne({ _id: identity._id });
    (await cookies()).delete(cookie);
    return {};
  }
  const { p, t } = await guestMatch(identity, cmd.taskId);
  taskEvent(p, t, cmd, "guest", { guest: true });
  await update(p);
  return guestView(t);
}
