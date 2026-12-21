import { useEffect, useState } from "react";
import {
  Activity,
  CalendarDays,
  Check,
  ChevronLeft,
  ClipboardList,
  Download,
  Eye,
  FileText,
  Flag,
  Info,
  MessageCircle,
  Paperclip,
  Pause,
  Pencil,
  Play,
  Send,
  Square,
  Users,
  X,
} from "lucide-react";
import { Modal } from "./TradeEditor";
import {
  assigned,
  complete,
  label,
  prettyDate,
  readFile,
  timestamp,
  upload,
} from "./projects-data";

export const classNameFor = (value) => value.toLowerCase().replaceAll(" ", "-");
export function Badge({ value }) {
  return <span className={"pm-badge pm-" + classNameFor(value)}>{value}</span>;
}
export function Progress({ done, total, percent }) {
  return (
    <div className="pm-progress">
      <span>
        {done} of {total} completed
      </span>
      <progress max="100" value={percent} aria-label="Progress" />
      <b>{percent}%</b>
    </div>
  );
}
export function Timeline({ activity }) {
  return activity.length ? (
    <ol className="pm-timeline">
      {activity.map((event) => (
        <li key={event.id}>
          <b>{event.by}</b> {event.message}
          <small>{timestamp(event.at)}</small>
        </li>
      ))}
    </ol>
  ) : (
    <p className="pm-empty">No activity yet.</p>
  );
}
export function Person({ name }) {
  return (
    <span className="pm-person">
      <span className="pm-avatar" aria-hidden="true">
        {name.slice(0, 1).toUpperCase()}
      </span>
      {name}
    </span>
  );
}
export function TaskFiles({
  files,
  ids,
  path,
  busy,
  onRefresh,
  canUpload,
  canRemove,
  remove,
}) {
  const [error, warn] = useState("");
  const [loading, lock] = useState(false);
  const [preview, setPreview] = useState(null);
  const [shared, setShared] = useState(true);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  async function add(list) {
    if (!canUpload || loading) return;
    lock(true);
    warn("");
    try {
      for (const file of list) await upload(path, ids, file, shared);
    } catch (error) {
      warn(error.message);
    } finally {
      lock(false);
      await onRefresh();
    }
  }
  async function open(file, show) {
    warn("");
    try {
      const url = await readFile(path, ids, file, show);
      if (show) setPreview({ url, name: file.name });
    } catch (error) {
      warn(error.message);
    }
  }
  return (
    <div
      className="pm-files"
      onDragOver={(e) => {
        if (canUpload) e.preventDefault();
      }}
      onDrop={(e) => {
        if (canUpload) {
          e.preventDefault();
          add(e.dataTransfer.files);
        }
      }}
    >
      {!files.length && <small>No attachments yet.</small>}
      {files.map((file) => (
        <div key={file.id} className="pm-line">
          <div>
            <b>{file.name}</b>
            <small>
              {Math.ceil(file.size / 1024)} KB
              {file.guestVisible === false ? " · Private" : ""}
            </small>
          </div>
          <div className="pm-actions">
            {file.type.startsWith("image/") && (
              <button
                aria-label={"Preview " + file.name}
                onClick={() => open(file, true)}
              >
                <Eye />
              </button>
            )}
            <button
              aria-label={"Download " + file.name}
              onClick={() => open(file, false)}
            >
              <Download />
            </button>
            {canRemove && (
              <button
                disabled={busy}
                aria-label={"Remove " + file.name}
                onClick={() => remove(file.id)}
              >
                <X />
              </button>
            )}
          </div>
        </div>
      ))}
      {canUpload && (
        <div className="pm-upload">
          <label>
            <Paperclip /> Upload files or drop them here
            <input
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.pdf,.docx"
              disabled={loading || busy}
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {canRemove && (
            <label className="pm-inline-check">
              <input
                type="checkbox"
                checked={shared}
                onChange={(e) => setShared(e.target.checked)}
              />{" "}
              Visible to the assigned guest
            </label>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {preview && (
        <Modal title={preview.name} close={() => setPreview(null)}>
          <section className="pm-preview">
            <div className="pm-line">
              <h2>{preview.name}</h2>
              <button
                aria-label="Close preview"
                onClick={() => setPreview(null)}
              >
                <X />
              </button>
            </div>
            <img src={preview.url} alt={preview.name} />
          </section>
        </Modal>
      )}
    </div>
  );
}
function Thread({ comments, busy, post, ids, path, attachments, canUpload }) {
  const [file, setFile] = useState(null);
  const [posting, setPosting] = useState(false);
  const [value, set] = useState("");
  const [reply, setReply] = useState(null);
  const [error, warn] = useState("");
  async function send(e) {
    e.preventDefault();
    if (!value.trim() || busy || posting) return;
    setPosting(true);
    try {
      const uploaded = file ? await upload(path, ids, file, true) : null;
      await post(value, reply?.id, uploaded ? [uploaded.id] : []);
      setFile(null);
      set("");
      setReply(null);
      warn("");
    } catch (error) {
      warn(error.message);
    } finally {
      setPosting(false);
    }
  }
  return (
    <div className="pm-thread">
      {comments.map((c) => (
        <div className="pm-comment" key={c.id}>
          <div className="pm-line">
            <Person name={c.by} />
            <small>{timestamp(c.at)}</small>
          </div>
          {c.replyTo && (
            <small>
              Reply to{" "}
              {comments.find((item) => item.id === c.replyTo)?.by || "comment"}
            </small>
          )}
          <p>{c.body}</p>
          {c.fileIds?.map((id) => {
            const attachment = attachments.find((f) => f.id === id);
            return (
              attachment && (
                <button
                  key={id}
                  className="link"
                  onClick={() =>
                    readFile(path, ids, attachment).catch((e) =>
                      warn(e.message),
                    )
                  }
                >
                  <Download /> {attachment.name}
                </button>
              )
            );
          })}
          <button className="link" onClick={() => setReply(c)}>
            Reply
          </button>
        </div>
      ))}
      <form className="pm-inline-form" onSubmit={send}>
        {reply && (
          <small>
            Replying to {reply.by}{" "}
            <button
              type="button"
              aria-label="Cancel reply"
              onClick={() => setReply(null)}
            >
              <X />
            </button>
          </small>
        )}
        <label className="pm-comment-input">
          <span className="pm-sr-only">Write a comment</span>
          <textarea
            placeholder="Write a comment…"
            maxLength={4000}
            rows={2}
            value={value}
            onChange={(e) => set(e.target.value)}
            required
          />
        </label>
        {canUpload && (
          <label className="pm-comment-file">
            <Paperclip /> {file?.name || "Attach file"}
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf,.docx"
              onChange={(e) => {
                setFile(e.target.files[0] || null);
                e.target.value = "";
              }}
            />
          </label>
        )}
        {file && (
          <button
            type="button"
            aria-label="Remove comment attachment"
            onClick={() => setFile(null)}
          >
            <X />
          </button>
        )}
        <button
          className="primary"
          aria-label="Send comment"
          disabled={posting || busy || !value.trim()}
        >
          <Send />
        </button>
      </form>
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
export function TaskDetails({
  project,
  task,
  guest = false,
  userId,
  busy,
  back,
  edit,
  command,
  refresh,
}) {
  const [review, reviewMode] = useState("");
  const [feedback, setFeedback] = useState("");
  const [minutes, setMinutes] = useState(15);
  const [error, warn] = useState("");
  const [confirm, confirmDelete] = useState(false);
  const manager = !!project?.canManage;
  const work = guest || manager || task.assignee?.userId === userId;
  const locked = complete(task) || (guest && task.status === "Review");
  const checked = task.subtasks.filter((s) => s.done).length;
  const ids = guest
    ? { taskId: task.id }
    : { projectId: project.id, taskId: task.id };
  const run = async (action, fields = {}) => {
    try {
      warn("");
      return await command({ action, ...ids, ...fields });
    } catch (error) {
      warn(error.message);
      throw error;
    }
  };
  const act = (action, fields) => run(action, fields).catch(() => {});
  return (
    <div className="pm-task-details">
      <div className="pm-line pm-breadcrumb">
        <button onClick={back}>
          <ChevronLeft /> {guest ? "My tasks" : project.name}
        </button>
        <span>Task #{task.id.slice(0, 8)}</span>
      </div>
      <div className="pm-line pm-heading">
        <h1>{task.name}</h1>
        <div className="pm-actions">
          {manager && (
            <button className="pm-outline" onClick={edit}>
              <Pencil /> Edit
            </button>
          )}
          {work &&
            !task.draft &&
            !locked &&
            task.status !== "Review" &&
            (task.status === "To Do" || task.status === "Blocked") && (
              <button
                className="pm-outline"
                disabled={busy}
                onClick={() => act("task.move", { status: "In Progress" })}
              >
                <Play /> Start work
              </button>
            )}
          {work && !task.draft && !locked && task.status !== "Review" && (
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                act("task.move", { status: task.approval ? "Review" : "Done" })
              }
            >
              <Send /> {task.approval ? "Submit for review" : "Mark complete"}
            </button>
          )}
          {manager && (
            <details className="pm-menu">
              <summary aria-label="More task actions">⋯</summary>
              <div>
                {task.assignee.type === "email" && (
                  <>
                    <button disabled={busy} onClick={() => act("task.invite")}>
                      Resend invitation
                    </button>
                    <button disabled={busy} onClick={() => act("task.remind")}>
                      Send reminder
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm("Revoke guest access to this task?"))
                          act("task.revoke");
                      }}
                    >
                      Revoke access
                    </button>
                  </>
                )}
                <button className="loss" onClick={() => confirmDelete(true)}>
                  Delete task
                </button>
              </div>
            </details>
          )}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {confirm && (
        <section className="pm-line">
          <span>Delete this task?</span>
          <div className="pm-actions">
            <button onClick={() => confirmDelete(false)}>Cancel</button>
            <button
              className="loss"
              disabled={busy}
              onClick={async () => {
                try {
                  await run("task.delete");
                  back();
                } catch {}
              }}
            >
              Delete
            </button>
          </div>
        </section>
      )}
      {manager && task.approval && task.status === "Review" && (
        <section>
          <h2>Owner review</h2>
          <div className="pm-actions">
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                act("task.review", { approve: true, feedback: "" })
              }
            >
              <Check /> Approve &amp; complete
            </button>
            <button
              className="pm-outline"
              onClick={() => reviewMode("changes")}
            >
              Request changes
            </button>
          </div>
          {review && (
            <form
              className="pm-inline-form"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await run("task.review", { approve: false, feedback });
                  reviewMode("");
                  setFeedback("");
                } catch {}
              }}
            >
              <label className="pm-comment-input">
                Review feedback
                <textarea
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  required
                  maxLength={4000}
                />
              </label>
              <button className="primary" disabled={busy}>
                Send feedback
              </button>
            </form>
          )}
        </section>
      )}
      {task.feedback && (
        <section>
          <h2>Review feedback</h2>
          <div className="pm-prose">{task.feedback}</div>
        </section>
      )}
      <div className="pm-details-grid">
        <div>
          <section>
            <h2>
              <FileText /> Description
            </h2>
            <div className="pm-prose">
              {task.description || "No description."}
            </div>
            {task.deliverables && (
              <>
                <h3>Expected deliverables</h3>
                <div className="pm-prose">{task.deliverables}</div>
              </>
            )}
          </section>
          <section>
            <h2>
              <ClipboardList /> Subtasks
            </h2>
            <Progress
              done={checked}
              total={task.subtasks.length}
              percent={
                task.subtasks.length
                  ? Math.round((checked / task.subtasks.length) * 100)
                  : 0
              }
            />
            <div className="pm-checklist">
              {task.subtasks.map((s) => (
                <label key={s.id}>
                  <input
                    type="checkbox"
                    checked={s.done}
                    disabled={busy || !work || locked}
                    onChange={(e) =>
                      act("task.check", {
                        subtaskId: s.id,
                        done: e.target.checked,
                      })
                    }
                  />
                  {s.name}
                </label>
              ))}
            </div>
          </section>
          <section>
            <h2>
              <Paperclip /> Attachments
            </h2>
            <TaskFiles
              files={task.attachments}
              ids={ids}
              path={guest ? "guest-tasks" : "projects"}
              onRefresh={refresh}
              canUpload={work && !locked}
              canRemove={manager}
              remove={(fileId) => act("task.file.remove", { fileId })}
              busy={busy}
            />
          </section>
          <section>
            <h2>
              <MessageCircle /> Comments
            </h2>
            <Thread
              comments={task.comments}
              busy={busy}
              ids={ids}
              path={guest ? "guest-tasks" : "projects"}
              attachments={task.attachments}
              canUpload={work && !locked}
              post={(body, replyTo, fileIds) =>
                run("task.comment", { body, replyTo, fileIds })
              }
            />
          </section>
          {manager && task.internalNotes && (
            <section>
              <h2>Internal notes</h2>
              <div className="pm-prose">{task.internalNotes}</div>
            </section>
          )}
        </div>
        <div>
          <section>
            <h2>
              <Info /> Details
            </h2>
            <dl className="pm-facts">
              <div>
                <dt>Status</dt>
                <dd>
                  <Badge value={task.status} />
                </dd>
              </div>
              {!guest && (
                <>
                  <div>
                    <dt>
                      <Users /> Assigned to
                    </dt>
                    <dd>
                      <Person name={assigned(task)} />
                    </dd>
                  </div>
                  <div>
                    <dt>Assigned by</dt>
                    <dd>{label(task.assignedBy)}</dd>
                  </div>
                </>
              )}
              <div>
                <dt>
                  <Flag /> Priority
                </dt>
                <dd>
                  <Badge value={task.priority} />
                </dd>
              </div>
              <div>
                <dt>
                  <CalendarDays /> Start date
                </dt>
                <dd>{prettyDate(task.start)}</dd>
              </div>
              <div>
                <dt>
                  <CalendarDays /> Due date
                </dt>
                <dd>
                  {prettyDate(task.due)} {task.dueTime}
                </dd>
              </div>
              <div>
                <dt>Estimated time</dt>
                <dd>{task.estimate || 0} h</dd>
              </div>
              {!guest && (
                <>
                  <div>
                    <dt>Actual time</dt>
                    <dd>{task.timeMinutes} min</dd>
                  </div>
                  <div>
                    <dt>Project</dt>
                    <dd>{project.name}</dd>
                  </div>
                  {task.invitation && (
                    <div>
                      <dt>Invitation</dt>
                      <dd>
                        {task.invitation.state}
                        {task.invitation.reason && (
                          <small>{task.invitation.reason}</small>
                        )}
                      </dd>
                    </div>
                  )}
                </>
              )}
            </dl>
            {!guest && work && (
              <div className="pm-actions">
                <button
                  className="pm-outline"
                  disabled={busy || (!task.timerStarted && locked)}
                  onClick={() =>
                    act("task.timer", {
                      mode: task.timerStarted ? "stop" : "start",
                    })
                  }
                >
                  {task.timerStarted ? <Square /> : <Play />}
                  {task.timerStarted
                    ? "Stop timer"
                    : task.timerPaused
                      ? "Resume timer"
                      : "Start timer"}
                </button>
                {task.timerStarted && (
                  <button
                    disabled={busy}
                    onClick={() => act("task.timer", { mode: "pause" })}
                  >
                    <Pause /> Pause
                  </button>
                )}
                {task.timerPaused && (
                  <button
                    disabled={busy}
                    onClick={() => act("task.timer", { mode: "stop" })}
                  >
                    <Square /> Stop
                  </button>
                )}
                <label className="pm-minutes">
                  Minutes
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={minutes}
                    onChange={(e) => setMinutes(Number(e.target.value))}
                  />
                </label>
                <button
                  disabled={busy || minutes < 1 || minutes > 1440}
                  onClick={() => act("task.time", { minutes })}
                >
                  Log time
                </button>
              </div>
            )}
            {!guest && task.dependencies?.length > 0 && (
              <div>
                <h3>Dependencies</h3>
                {task.dependencies.map((id) => (
                  <small key={id}>
                    {project.tasks.find((t) => t.id === id)?.name ||
                      "Restricted task"}
                  </small>
                ))}
              </div>
            )}
            {task.tags?.length > 0 && (
              <div className="pm-actions">
                {task.tags.map((tag, i) => (
                  <Badge key={i} value={tag} />
                ))}
              </div>
            )}
          </section>
          <section>
            <h2>
              <Activity /> Activity
            </h2>
            <Timeline activity={task.activity} />
          </section>
        </div>
      </div>
    </div>
  );
}
