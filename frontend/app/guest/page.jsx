"use client";
import { useCallback, useEffect, useState } from "react";
import { ClipboardList, LogOut } from "lucide-react";
import { TaskDetails, Badge } from "../../components/ProjectTask";
import { Input } from "../../components/ProjectForms";
import {
  overdue,
  prettyDate,
  priorities,
  request,
  statuses,
} from "../../components/projects-data";
import "../../components/projects.css";

export default function GuestPortal() {
  const [token, setToken] = useState("");
  const [tasks, setTasks] = useState(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [linkAccount, setLinkAccount] = useState(false);
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  const [active, setActive] = useState("");
  function pick(id) {
    setActive(id);
    const url = new URL(location.href);
    if (id) url.searchParams.set("task", id);
    else url.searchParams.delete("task");
    history.replaceState(null, "", url.pathname + url.search);
  }
  const [filters, filter] = useState({
    search: "",
    status: "",
    priority: "",
    deadline: "",
  });
  const refresh = useCallback(async () => {
    try {
      const data = await request("guest-tasks");
      setTasks(data.tasks);
    } catch (e) {
      setTasks(null);
      if (e.status !== 401) warn(e.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const value = location.hash.slice(1);
    setActive(new URLSearchParams(location.search).get("task") || "");
    if (value) {
      setToken(value);
      history.replaceState(null, "", location.pathname + location.search);
    }
    refresh();
  }, [refresh]);
  useEffect(() => {
    if (!tasks) return;
    function focused() {
      if (!document.hidden) refresh();
    }
    const timer = setInterval(focused, 12000);
    return () => clearInterval(timer);
  }, [tasks !== null, refresh]);
  async function command(data) {
    lock(true);
    warn("");
    try {
      const value = await request("guest-tasks", data);
      if (data.action === "otp.send") setSent(true);
      else if (data.action === "logout") {
        setTasks(null);
        pick("");
        setToken("");
        setSent(false);
        setCode("");
      } else {
        if (data.action === "otp.verify") {
          setToken("");
          pick(value.taskId);
        }
        await refresh();
      }
      return value;
    } catch (e) {
      warn(e.message);
      if (e.status === 403 && data.action.startsWith("task.")) await refresh();
      throw e;
    } finally {
      lock(false);
    }
  }
  if (loading)
    return (
      <main className="login" aria-busy="true">
        Habraac
      </main>
    );
  if (!tasks || token)
    return (
      <main className="login">
        <form
          className="pm-form"
          onSubmit={(e) => {
            e.preventDefault();
            command({
              action: sent ? "otp.verify" : "otp.send",
              token,
              ...(sent ? { code, linkAccount } : {}),
            }).catch(() => {});
          }}
        >
          <h1>Habraac</h1>
          <h2>{token ? "Verify your email" : "Guest access"}</h2>
          <p>
            {token
              ? sent
                ? "Enter the 8-digit code sent to the assigned email address."
                : "Request a verification code for the email address on this assignment."
              : "Open your invitation email and select View My Task. Ask the sender for a fresh invitation if yours has expired."}
          </p>
          {sent && (
            <Input
              label="Verification code"
              value={code}
              change={setCode}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{8}"
              required
              maxLength={8}
            />
          )}
          {error && <div role="alert">{error}</div>}
          {token && (
            <button className="primary" disabled={busy}>
              {sent ? "Verify and view tasks" : "Send verification code"}
            </button>
          )}
          {sent && (
            <label className="pm-inline-check">
              <input
                type="checkbox"
                checked={linkAccount}
                onChange={(e) => setLinkAccount(e.target.checked)}
              />{" "}
              Link this verified email to my signed-in Habraac account
            </label>
          )}
          {!token && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                command({ action: "account.resume" }).catch(() => {})
              }
            >
              Use my linked Habraac account
            </button>
          )}
          {sent && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                command({ action: "otp.send", token }).catch(() => {})
              }
            >
              Send another code
            </button>
          )}
          {token && tasks && (
            <button type="button" onClick={() => setToken("")}>
              Return to my tasks
            </button>
          )}
        </form>
      </main>
    );
  const task = tasks.find((t) => t.id === active);
  const counts = [
    ["Assigned tasks", tasks.length],
    ["In progress", tasks.filter((t) => t.status === "In Progress").length],
    ["Awaiting review", tasks.filter((t) => t.status === "Review").length],
    ["Completed", tasks.filter((t) => t.status === "Done").length],
    ["Overdue", tasks.filter(overdue).length],
  ];
  const items = tasks.filter(
    (t) =>
      (!filters.status || t.status === filters.status) &&
      (!filters.priority || t.priority === filters.priority) &&
      (!filters.deadline || t.due === filters.deadline) &&
      t.name.toLowerCase().includes(filters.search.trim().toLowerCase()),
  );
  return (
    <main className="pm-guest">
      <aside aria-label="Guest navigation">
        <strong>Habraac</strong>
        <button className="active" onClick={() => pick("")}>
          <ClipboardList /> My tasks
        </button>
        <button onClick={() => command({ action: "logout" }).catch(() => {})}>
          <LogOut /> Log out
        </button>
      </aside>
      <article>
        <div className="pm-shell">
          {task ? (
            <TaskDetails
              guest
              task={task}
              busy={busy}
              back={() => pick("")}
              command={command}
              refresh={refresh}
            />
          ) : (
            <>
              <h1>My tasks</h1>
              {active && (
                <p role="alert">
                  Access denied. This task is no longer assigned to your
                  verified email.
                </p>
              )}
              {error && <p role="alert">{error}</p>}
              <div className="pm-stats">
                {counts.map(([name, n]) => (
                  <section key={name}>
                    <small>{name}</small>
                    <b>{n}</b>
                  </section>
                ))}
              </div>
              <section>
                <div className="pm-fields">
                  {[
                    ["search", "Search tasks"],
                    ["status", "Status", ["", ...statuses]],
                    ["priority", "Priority", ["", ...priorities]],
                    ["deadline", "Deadline"],
                  ].map(([key, name, options]) => (
                    <Input
                      key={key}
                      label={name}
                      type={key === "deadline" ? "date" : "text"}
                      options={options}
                      value={filters[key]}
                      change={(value) => filter({ ...filters, [key]: value })}
                    />
                  ))}
                </div>
                {items.length ? (
                  items.map((t) => (
                    <button
                      className="pm-guest-task"
                      key={t.id}
                      onClick={() => pick(t.id)}
                    >
                      <b>{t.name}</b>
                      <Badge value={t.priority} />
                      <Badge value={t.status} />
                      <span className={overdue(t) ? "loss" : ""}>
                        {prettyDate(t.due)}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="pm-empty">No tasks match these filters.</p>
                )}
              </section>
            </>
          )}
        </div>
      </article>
    </main>
  );
}
