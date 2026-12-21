"use client";
import { useState, useEffect } from "react";
import {
  Bell,
  Wallet,
  BookOpen,
  HeartPulse,
  Folder,
  House,
  SquareCheck,
  Layers,
  Notebook,
  Target,
  CalendarDays,
  StickyNote,
  Timer,
  ChartColumn,
  Settings,
  Sun,
  Moon,
  Menu,
  Plus,
  Check,
  Trash2,
  Feather,
  ArrowRight,
  ClipboardList,
  Search,
  LogOut,
} from "lucide-react";
import Editor, { Avatar } from "../components/Editor";
import { Password, Overview, meta, options } from "../components/Extras";
import Trading from "../components/Trading";
import Projects from "../components/Projects";
import Focus from "../components/Focus";
import { day, fresh, api, download } from "../components/data";

const nav = {
  Dashboard: House,
  Projects: Folder,
  Tasks: SquareCheck,
  Habits: Layers,
  "Trading Journal": ChartColumn,
  Journal: Notebook,
  Goals: Target,
  Calendar: CalendarDays,
  Notes: StickyNote,
  Focus: Timer,
  Reviews: ClipboardList,
  Analytics: ChartColumn,
  Finance: Wallet,
  Learning: BookOpen,
  Health: HeartPulse,
  Notifications: Bell,
  Settings,
};
const brand = (
  <strong>
    <svg
      className="brand-icon"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 8 12 3v11m8-2V8l8-5v21l-8 5V18l-8 4v2l-8 5V8Z"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
    Habraac
  </strong>
);
const normalizeRows = (data) =>
  data.map((r) =>
    r.kind === "Tasks" && !r.category
      ? { ...r, category: r.days.includes(r.date) ? "Completed" : "To do" }
      : r,
  );
export default function Home() {
  const [rows, set] = useState(null),
    [registering, register] = useState(false),
    [loading, setLoading] = useState(true),
    [page, go] = useState("Dashboard"),
    [draft, edit] = useState(null),
    [dark, theme] = useState(true),
    [menu, open] = useState(false),
    [query, search] = useState(""),
    [now, tick] = useState(0),
    [date, pick] = useState(""),
    [end, setEnd] = useState(0),
    [busy, lock] = useState(false),
    [error, warn] = useState("");
  function action(fn) {
    return async () => {
      if (busy) return;
      lock(true);
      warn("");
      try {
        await fn();
      } catch (e) {
        warn(e.message);
      } finally {
        lock(false);
      }
    };
  }
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("view") === "trading-journal") go("Trading Journal");
    if (params.get("view") === "projects") go("Projects");
    theme(localStorage.theme !== "light");
    tick(Date.now());
    const t = setInterval(() => tick(Date.now()), 1000);
    api("data")
      .then((data) => {
        set(normalizeRows(data));
      })
      .catch((e) => {
        if (e.message !== "Please sign in") warn(e.message);
      })
      .finally(() => setLoading(false));
    return () => clearInterval(t);
  }, []);
  const errorBox = error && <p role="alert">{error}</p>;
  if (loading)
    return (
      <main className="login" aria-busy="true">
        {brand}
      </main>
    );
  if (!rows)
    return (
      <main className={dark ? "login" : "light login"}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const { username, password } = Object.fromEntries(
              new FormData(e.currentTarget),
            );
            action(async () => {
              await api("session", registering ? "PUT" : "POST", {
                username,
                password,
              });
              set(normalizeRows(await api("data")));
            })();
          }}
        >
          {brand}
          <h2>{registering ? "Create your workspace" : "Welcome back"}</h2>
          <label>
            Username
            <input
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              required
            />
          </label>
          <Password key={registering} registering={registering} />
          {errorBox}
          <button className="primary" disabled={busy}>
            {registering ? "Create account" : "Sign in"}
          </button>
          <button
            type="button"
            disabled={busy}
            className="link"
            onClick={() => {
              register(!registering);
              warn("");
            }}
          >
            {registering ? "Back to sign in" : "Create an account"}
          </button>
        </form>
      </main>
    );
  const today = day(new Date(now)),
    selected = date || today,
    profile = rows.find((r) => r.kind === "Profile"),
    home = page === "Dashboard";
  function navigate(p) {
    go(p);
    open(false);
    search("");
    warn("");
    window.scrollTo(0, 0);
  }
  function save(row, del = false, afterSave) {
    if (options[row.kind])
      row = { ...row, category: row.category || options[row.kind][0] };
    if (row.kind === "Tasks")
      row = { ...row, days: row.category === "Completed" ? [row.date] : [] };

    action(async () => {
      const saved = await api("data", del ? "DELETE" : "PUT", row);
      set((old) => [
        ...(del ? [] : [saved]),
        ...old.filter((r) => r.id !== row.id),
      ]);
      edit(null);
      afterSave?.();
      if (row.kind === "Focus") setEnd(0);
    })();
  }
  const all = (kind) => rows.filter((r) => r.kind === kind);
  const on = (d) =>
    rows.filter((r) => (r.kind === "Habits" ? r.date <= d : r.date === d));
  const active = on(today),
    tasks = active.filter((r) => r.kind === "Tasks"),
    habits = active.filter((r) => r.kind === "Habits");
  const done = (r) =>
    r.days.includes(
      r.kind === "Habits" ? (page === "Calendar" ? selected : today) : r.date,
    );
  const mins = (d) =>
    all("Focus")
      .filter((r) => r.date === d)
      .reduce((s, r) => s + r.minutes, 0);
  const scoreParts = [
    [30, tasks],
    [30, habits],
  ].filter(([, items]) => items.length);
  const points =
    scoreParts.reduce(
      (s, [w, items]) => s + (w * items.filter(done).length) / items.length,
      0,
    ) +
    15 * Math.min(1, mins(today) / 60) +
    10 * Number(active.some((r) => r.kind === "Journal")) +
    5 * Number(active.some((r) => r.kind === "Reviews")) +
    10 * Number(tasks.length > 0);
  const score = Math.round(
    (100 * points) / scoreParts.reduce((s, [w]) => s + w, 40),
  );
  function list(items) {
    return items.length ? (
      items.map((r) => {
        const d =
          r.kind === "Habits"
            ? page === "Calendar"
              ? selected
              : today
            : r.date;
        return (
          <div className="row" key={r.id}>
            {["Tasks", "Habits", "Goals"].includes(r.kind) && (
              <button
                aria-label={"Toggle " + r.title}
                disabled={busy || (r.kind === "Habits" && d < r.date)}
                className={
                  "box " +
                  (done(r) ? "checked " : "") +
                  (r.kind === "Habits" ? "round" : "")
                }
                onClick={() =>
                  save({
                    ...r,
                    ...(r.kind === "Tasks"
                      ? { category: done(r) ? "To do" : "Completed" }
                      : {}),
                    days: done(r)
                      ? r.days.filter((x) => x !== d)
                      : [...r.days, d],
                  })
                }
              >
                {done(r) && <Check />}
              </button>
            )}
            <button
              className="entry"
              onClick={() => (r.kind === "Focus" ? navigate("Focus") : edit(r))}
            >
              <span
                style={{ textDecoration: done(r) ? "line-through" : "none" }}
              >
                {r.title}
              </span>
              {!home && (
                <small>
                  {r.kind} · {r.date} {meta(r)} {r.body.slice(0, 90)}
                </small>
              )}
            </button>
            {!home && (
              <button
                aria-label={"Delete " + r.title}
                onClick={() => confirm("Delete this entry?") && save(r, true)}
              >
                <Trash2 />
              </button>
            )}
          </div>
        );
      })
    ) : (
      <p>No entries yet.</p>
    );
  }
  const chart = (
    <section>
      <h2>Weekly focus</h2>
      <small>Last 7 days · minutes</small>
      <div className="chart">
        {Array.from({ length: 7 }, (_, i) => {
          const d = new Date(now);
          d.setDate(d.getDate() - 6 + i);
          return [day(d), d.toLocaleDateString("en", { weekday: "short" })];
        }).map(([d, label]) => (
          <div key={d}>
            {mins(d)}
            <b
              style={{
                height: Math.max(
                  4,
                  (94 * mins(d)) /
                    Math.max(
                      60,
                      ...Array.from({ length: 7 }, (_, i) => {
                        const x = new Date(now);
                        x.setDate(x.getDate() - i);
                        return mins(day(x));
                      }),
                    ),
                ),
              }}
            />
            {label}
          </div>
        ))}
      </div>
    </section>
  );
  const hero = (
    <div className="hero">
      Daily discipline<h1>{score}%</h1>
      <div>
        <b style={{ width: score + "%" }} />
      </div>
    </div>
  );
  const trading = page === "Trading Journal";
  const projectsPage = page === "Projects";
  const kind = home || page === "Calendar" ? "Tasks" : page;
  const settings = () =>
    edit(
      profile || {
        ...fresh("Profile", today),
        id: "00000000-0000-4000-8000-000000000001",
      },
    );
  return (
    <main className={dark ? "" : "light"}>
      {menu && (
        <button
          className="veil"
          aria-label="Close menu"
          onClick={() => open(false)}
        />
      )}
      <aside className={menu ? "open" : ""}>
        {brand}
        <nav className="sidebar-nav" aria-label="Habraac">
          {Object.entries(nav)
            .filter(([name]) => name !== "Settings")
            .map(([name, Icon]) => (
              <div key={name} className="sidebar-item">
                <button
                  className={page === name ? "active" : ""}
                  aria-current={page === name ? "page" : undefined}
                  onClick={() => navigate(name)}
                >
                  <Icon />
                  {name}
                </button>
                {name === "Projects" && projectsPage && (
                  <div id="habraac-project-nav" />
                )}
              </div>
            ))}
        </nav>
        <button
          className={page === "Settings" ? "active" : ""}
          aria-current={page === "Settings" ? "page" : undefined}
          onClick={() => navigate("Settings")}
        >
          <Settings /> Dejinta
        </button>
      </aside>
      <article>
        <header
          className={trading || projectsPage ? "trade-shell-header" : undefined}
        >
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => open(true)}
          >
            <Menu />
          </button>
          <b>{home ? "Today" : trading || projectsPage ? "" : page}</b>
          <button aria-label="Search" onClick={() => navigate("Search")}>
            <Search />
          </button>
          <button
            className="switch"
            aria-label="Switch theme"
            onClick={() => {
              localStorage.theme = dark ? "light" : "dark";
              theme(!dark);
            }}
          >
            <Sun />
            <Moon />
          </button>
          <button aria-label="Edit profile" onClick={settings}>
            <Avatar profile={profile} />
          </button>
        </header>
        <div
          className={
            trading
              ? "wrap trading-wrap"
              : projectsPage
                ? "wrap project-wrap"
                : "wrap"
          }
        >
          {!trading && !projectsPage && (
            <div className="line">
              <div>
                <h1>
                  {home
                    ? "Good " +
                      (new Date(now).getHours() < 12
                        ? "morning"
                        : new Date(now).getHours() < 18
                          ? "afternoon"
                          : "evening") +
                      (profile ? ", " + profile.title : "") +
                      "!"
                    : page}
                </h1>
                <small>
                  {new Date(now).toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </small>
              </div>
              {![
                "Notifications",
                "Settings",
                "Search",
                "Analytics",
                "Focus",
              ].includes(page) && (
                <button
                  className="primary"
                  onClick={() =>
                    edit(fresh(kind, page === "Calendar" ? selected : today))
                  }
                >
                  <Plus />
                  {kind === "Tasks" ? "New task" : "Add entry"}
                </button>
              )}
            </div>
          )}
          {errorBox}
          {trading ? (
            <Trading rows={rows} {...{ today, save, busy, error }} />
          ) : projectsPage ? (
            <Projects
              closeSidebar={() => open(false)}
              legacy={
                <>
                  <button
                    className="primary"
                    onClick={() => edit(fresh("Projects", today))}
                  >
                    <Plus /> Add existing project entry
                  </button>
                  <Overview
                    page="Projects"
                    items={all("Projects")}
                    {...{ edit, save }}
                  />
                </>
              }
            />
          ) : home ? (
            <>
              {hero}
              <div className="grid">
                {[tasks, habits].map((items, i) => (
                  <section key={i}>
                    <div className="line">
                      <h2>{i ? "Habits" : "Today’s tasks"}</h2>
                      <button
                        aria-label={i ? "Add habit" : "Add task"}
                        onClick={() =>
                          edit(fresh(i ? "Habits" : "Tasks", today))
                        }
                      >
                        <Plus />
                      </button>
                    </div>
                    {list(items.slice(0, 5))}
                    <button
                      className="link"
                      onClick={() => navigate(i ? "Habits" : "Tasks")}
                    >
                      View all <ArrowRight />
                    </button>
                  </section>
                ))}
                {chart}
                <section className="journal">
                  <h2>
                    <Feather /> Journal
                  </h2>
                  <p>What’s on your mind?</p>
                  <button
                    className="link"
                    onClick={() => edit(fresh("Journal", today))}
                  >
                    Write entry <ArrowRight />
                  </button>
                </section>
              </div>
            </>
          ) : page === "Notifications" ? (
            <section>
              <h2>Due today & overdue</h2>
              <small>Open tasks, daily habits and goals</small>
              {list(
                rows.filter(
                  (r) =>
                    ["Tasks", "Habits", "Goals"].includes(r.kind) &&
                    r.date <= today &&
                    !done(r),
                ),
              )}
            </section>
          ) : page === "Settings" ? (
            <section>
              <button onClick={settings}>
                <Avatar profile={profile} />
                Edit profile
              </button>
              <button onClick={() => download(rows)}>Export backup</button>
              <label>
                Restore backup (matching IDs will be replaced)
                <input
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    const file = e.target.files[0];
                    if (file && confirm("Merge backup into your workspace?"))
                      action(async () => {
                        try {
                          for (const item of JSON.parse(await file.text()))
                            await api("data", "PUT", item);
                        } finally {
                          set(await api("data"));
                        }
                      })();
                  }}
                />
              </label>
              <button
                onClick={action(async () => {
                  await api("session", "DELETE");
                  location.reload();
                })}
              >
                <LogOut />
                Sign out
              </button>
            </section>
          ) : page === "Analytics" ? (
            <>
              {hero}
              {chart}
              <section>
                <h2>Today</h2>
                <p>
                  {tasks.filter(done).length}/{tasks.length} tasks ·{" "}
                  {habits.filter(done).length}/{habits.length} habits ·{" "}
                  {mins(today)} minutes of focus
                </p>
              </section>
            </>
          ) : (
            <>
              <Overview page={page} items={all(page)} edit={edit} save={save} />
              {page === "Focus" && (
                <Focus
                  {...{ end, setEnd, now }}
                  log={(minutes) =>
                    save({
                      ...fresh("Focus", today),
                      minutes,
                      title: minutes + " min focus",
                    })
                  }
                />
              )}
              <section>
                {page === "Calendar" && (
                  <input
                    aria-label="Agenda date"
                    type="date"
                    value={selected}
                    onChange={(e) => pick(e.target.value)}
                  />
                )}
                <input
                  placeholder="Search entries…"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                {list(
                  (page === "Search"
                    ? rows
                    : page === "Calendar"
                      ? on(selected)
                      : all(page)
                  ).filter(
                    (r) =>
                      !["Profile", "Trading"].includes(r.kind) &&
                      (r.title + " " + r.body)
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                  ),
                )}
              </section>
            </>
          )}
        </div>
      </article>
      {draft && (
        <Editor
          row={draft}
          close={() => edit(null)}
          save={save}
          error={errorBox}
          busy={busy}
        />
      )}
    </main>
  );
}
