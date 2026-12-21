import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Bell,
  Briefcase,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Code,
  Filter,
  Folder,
  Grid2X2,
  LayoutList,
  MessageCircle,
  Paperclip,
  Palette,
  Plus,
  RefreshCw,
  Target,
  Users,
} from "lucide-react";
import { Input, ProjectForm, TaskForm } from "./ProjectForms";
import {
  Badge,
  Person,
  Progress,
  TaskDetails,
  TaskFiles,
  Timeline,
  classNameFor,
} from "./ProjectTask";
import {
  assigned,
  complete,
  label,
  localDate,
  overdue,
  prettyDate,
  priorities,
  progress,
  request,
  statuses,
  timestamp,
  upload,
} from "./projects-data";
import "./projects.css";

const sections = [
  "All projects",
  "My tasks",
  "Assigned by me",
  "Task calendar",
  "Team members",
  "Pending reviews",
  "Archived projects",
  "Notifications",
];
const tabs = [
  "Overview",
  "List",
  "Board",
  "Calendar",
  "Members",
  "Files",
  "Discussion",
  "Activity",
];
const projectIcons = {
  folder: Folder,
  briefcase: Briefcase,
  code: Code,
  design: Palette,
  target: Target,
};

export default function Projects({ legacy, closeSidebar }) {
  const [data, setData] = useState(null);
  const [view, setView] = useState(sections[0]);
  const [projectId, pickProject] = useState("");
  const [tab, pickTab] = useState("Board");
  const [taskId, pickTask] = useState("");
  const [projectForm, setProjectForm] = useState(null);
  const [taskForm, setTaskForm] = useState(null);
  const [sidebar, setSidebar] = useState(null);
  const [error, warn] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, lock] = useState(false);
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    priority: "",
    assignee: "",
    project: "",
    sort: "board",
  });
  const [filterOpen, showFilters] = useState(false);
  const [grid, setGrid] = useState(true);
  const [editLegacy, setEditLegacy] = useState(false);
  const refresh = useCallback(async (signal) => {
    const result = await request("projects", undefined, signal);
    setData(result);
  }, []);
  useEffect(() => {
    setSidebar(document.getElementById("habraac-project-nav"));
    const controller = new AbortController();
    refresh(controller.signal).catch((e) => {
      if (!controller.signal.aborted) warn(e.message);
    });
    return () => controller.abort();
  }, [refresh]);
  useEffect(() => {
    if (busy || projectForm || taskForm) return;
    const controller = new AbortController();
    const timer = setInterval(() => {
      if (!document.hidden)
        refresh(controller.signal).catch((e) => {
          if (!controller.signal.aborted) warn(e.message);
        });
    }, 12000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [busy, projectForm, taskForm, refresh]);
  function resetFilters() {
    setFilters({
      search: "",
      status: "",
      priority: "",
      assignee: "",
      project: "",
      sort: "board",
    });
  }
  function navigate(next) {
    setView(next);
    pickProject("");
    pickTask("");
    setEditLegacy(false);
    resetFilters();
    warn("");
    setNotice("");
  }
  function openProject(id, nextTab = "Board") {
    pickProject(id);
    pickTab(nextTab);
    pickTask("");
    setEditLegacy(false);
    resetFilters();
    warn("");
    setNotice("");
  }
  function openTask(project, task) {
    pickProject(project.id);
    pickTask(task.id);
    warn("");
    setNotice("");
  }
  const command = async (payload, { quiet = false } = {}) => {
    lock(true);
    warn("");
    if (!quiet) setNotice("");
    try {
      const result = await request("projects", payload);
      await refresh();
      if (result.delivery?.state === "Failed")
        warn("Saved. Email failed: " + result.delivery.reason);
      if (result.delivery?.state === "Sent")
        setNotice("Email accepted by the delivery provider.");
      if (
        ["project.create", "project.duplicate", "project.template"].includes(
          payload.action,
        )
      )
        openProject(result.projectId);
      if (payload.action === "project.delete") navigate("All projects");
      return result;
    } catch (e) {
      warn(e.message);
      throw e;
    } finally {
      lock(false);
    }
  };
  async function submitTask(payload, queued, send) {
    lock(true);
    warn("");
    setNotice("");
    let saved;
    try {
      saved = await request("projects", payload);
      const ids = { projectId: saved.projectId, taskId: saved.taskId };
      const failures = [];
      for (const file of queued)
        try {
          await upload("projects", ids, file, true);
        } catch (e) {
          failures.push(file.name + ": " + e.message);
        }
      if (send) {
        try {
          const outcome = await request("projects", {
            action: "task.invite",
            ...ids,
          });
          if (outcome.delivery?.state === "Failed")
            failures.push("Email failed: " + outcome.delivery.reason);
          else if (outcome.delivery?.state === "Sent")
            setNotice("Email accepted by the delivery provider.");
        } catch (e) {
          failures.push("Email failed: " + e.message);
        }
      }
      await refresh().catch((e) => failures.push(e.message));
      pickProject(saved.projectId);
      pickTask(saved.taskId);
      if (failures.length) warn("Task saved. " + failures.join(" "));
    } catch (e) {
      warn(e.message);
      if (!saved) throw e;
    } finally {
      lock(false);
    }
  }
  const all = data?.projects ?? [];
  const current = all.find((p) => p.id === projectId);
  const task = current?.tasks.find((t) => t.id === taskId);
  const active = all.filter((p) => !["Archived", "Template"].includes(p.state));
  const entries = (current ? [current] : active).flatMap((p) =>
    p.tasks.map((t) => ({ ...t, project: p })),
  );
  const people = [...new Set(entries.map(assigned))].sort();
  const tasks = entries.filter(
    (t) =>
      (!filters.project || t.project.id === filters.project) &&
      (!filters.status || t.status === filters.status) &&
      (!filters.priority || t.priority === filters.priority) &&
      (!filters.assignee || assigned(t) === filters.assignee) &&
      (t.name + " " + t.description + " " + t.tags.join(" "))
        .toLowerCase()
        .includes(filters.search.trim().toLowerCase()),
  );
  if (filters.sort !== "board")
    tasks.sort((a, b) =>
      filters.sort === "due"
        ? (a.due || "9999").localeCompare(b.due || "9999")
        : filters.sort === "priority"
          ? priorities.indexOf(a.priority) - priorities.indexOf(b.priority)
          : a.name.localeCompare(b.name),
    );
  const projectMenu =
    sidebar &&
    createPortal(
      <div className="pm-sidebar-links">
        {sections.map((section) => (
          <button
            key={section}
            className={!current && view === section ? "active" : ""}
            onClick={() => {
              navigate(section);
              closeSidebar?.();
            }}
          >
            {section}
          </button>
        ))}
        {active.length > 0 && (
          <div className="pm-project-switcher">
            {active.map((p) => (
              <button
                key={p.id}
                className={p.id === projectId ? "active" : ""}
                onClick={() => {
                  openProject(p.id);
                  closeSidebar?.();
                }}
              >
                <span className={"pm-dot pm-color-" + p.color} />
                {p.name}
              </button>
            ))}
          </div>
        )}
      </div>,
      sidebar,
    );
  const canTask = all.filter(
    (p) => p.canManage && !["Archived", "Template"].includes(p.state),
  );
  const doAction = (payload) => command(payload).catch(() => {});
  const createTask = (status) => setTaskForm({ project: current, status });
  const reports =
    !current &&
    ["My tasks", "Assigned by me", "Pending reviews"].includes(view);
  const reportTasks =
    view === "My tasks"
      ? tasks.filter(
          (t) =>
            t.assignee.type === "member" && t.assignee.userId === data?.userId,
        )
      : view === "Pending reviews"
        ? tasks.filter(
            (t) => t.project.canManage && t.status === "Review" && t.approval,
          )
        : tasks.filter(
            (t) =>
              t.assignedBy === data?.userId &&
              t.assignee.type !== "none" &&
              t.assignee.userId !== data?.userId,
          );
  return (
    <div className="pm-shell">
      {projectMenu}
      {error && (
        <p role="alert" className="pm-alert">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="pm-alert">
          {notice}
        </p>
      )}
      {!data && !error && <p aria-busy="true">Loading projects…</p>}
      {data && task && (
        <TaskDetails
          key={task.id}
          project={current}
          task={task}
          userId={data.userId}
          busy={busy}
          back={() => pickTask("")}
          edit={() => setTaskForm({ project: current, task })}
          command={command}
          refresh={() => refresh()}
        />
      )}
      {data && !task && current && (
        <>
          <div className="pm-breadcrumb">
            <button onClick={() => navigate("All projects")}>Projects</button>
            <span>/</span>
            {current.name}
          </div>
          <div className="pm-line pm-heading">
            <h1>{current.name}</h1>
            <div className="pm-actions">
              <AvatarStack project={current} />
              {current.isOwner && (
                <button
                  className="pm-outline"
                  onClick={() => pickTab("Members")}
                >
                  <Plus /> Invite
                </button>
              )}
              {canTask.some((p) => p.id === current.id) && (
                <button className="primary" onClick={() => createTask("To Do")}>
                  <Plus /> New task
                </button>
              )}
              {current.canManage && (
                <ProjectActions
                  project={current}
                  open={() => openProject(current.id)}
                  edit={() => setProjectForm(current)}
                  action={doAction}
                />
              )}
            </div>
          </div>
          <section className="pm-project-progress">
            <Progress {...progress(current.tasks)} />
          </section>
          <nav className="pm-tabs" aria-label="Project tabs">
            {tabs.map((name) => (
              <button
                key={name}
                className={tab === name ? "active" : ""}
                aria-current={tab === name ? "page" : undefined}
                onClick={() => pickTab(name)}
              >
                {name}
              </button>
            ))}
          </nav>
          {["Board", "List", "Calendar"].includes(tab) && (
            <Filters
              {...{ filters, setFilters, filterOpen, showFilters, people }}
              projects={[]}
            />
          )}
          {tab === "Overview" && (
            <section>
              <h2>Overview</h2>
              <div className="pm-prose">
                {current.description || "No project description."}
              </div>
              <div className="pm-actions">
                <Badge value={current.state} />
                <Badge value={current.priority} />
                <small>Owner · {current.ownerName}</small>
                <small>Start · {prettyDate(current.start)}</small>
                <small>Deadline · {prettyDate(current.due)}</small>
              </div>
            </section>
          )}
          {tab === "Board" && (
            <Board
              tasks={tasks}
              edit={(t) => setTaskForm({ project: current, task: t })}
              open={openTask}
              create={createTask}
              project={current}
              canCreate={canTask.some((p) => p.id === current.id)}
              busy={busy}
              action={doAction}
            />
          )}
          {tab === "List" && <TaskList tasks={tasks} open={openTask} />}
          {tab === "Calendar" && (
            <Calendar
              tasks={tasks}
              open={openTask}
              action={doAction}
              busy={busy}
            />
          )}
          {tab === "Members" && (
            <Members projects={[current]} command={command} busy={busy} />
          )}
          {tab === "Files" && (
            <section>
              <h2>
                <Paperclip /> Project files
              </h2>
              {current.tasks
                .filter((t) => t.attachments.length)
                .map((t) => (
                  <div key={t.id} className="pm-group">
                    <button
                      className="pm-file-row"
                      onClick={() => openTask(current, t)}
                    >
                      <Paperclip /> {t.name}
                    </button>
                    <TaskFiles
                      files={t.attachments}
                      ids={{ projectId: current.id, taskId: t.id }}
                      path="projects"
                      onRefresh={() => refresh()}
                      busy={busy}
                    />
                  </div>
                ))}
              {current.tasks.every((t) => !t.attachments.length) && (
                <p className="pm-empty">
                  Upload and browse files in the task they belong to.
                </p>
              )}
            </section>
          )}
          {tab === "Discussion" && (
            <Discussion project={current} command={command} busy={busy} />
          )}
          {tab === "Activity" && (
            <section>
              <h2>Project activity</h2>
              <Timeline activity={current.activity} />
            </section>
          )}
        </>
      )}
      {data && !current && (
        <>
          <div className="pm-line pm-heading">
            <h1>{view === "All projects" ? "Projects" : view}</h1>
            <div className="pm-actions">
              {view === "All projects" && legacy && (
                <button
                  className="pm-outline"
                  onClick={() => setEditLegacy(!editLegacy)}
                >
                  {editLegacy ? "Project dashboard" : "Existing projects"}
                </button>
              )}
              {view === "All projects" && (
                <button
                  className="pm-outline"
                  onClick={() => setGrid(!grid)}
                  aria-label={grid ? "List view" : "Grid view"}
                >
                  {grid ? <LayoutList /> : <Grid2X2 />}
                  {grid ? "List" : "Grid"}
                </button>
              )}
              {view === "All projects" && (
                <button className="primary" onClick={() => setProjectForm({})}>
                  <Plus /> New project
                </button>
              )}
            </div>
          </div>
          {view === "All projects" && editLegacy && legacy}
          {!editLegacy &&
            ["All projects", "Archived projects"].includes(view) && (
              <>
                {view === "All projects" && <Metrics projects={all} />}
                <Filters
                  {...{ filters, setFilters, filterOpen, showFilters }}
                  projectMode
                />
                <div
                  className={
                    grid ? "pm-project-grid" : "pm-project-grid pm-list-grid"
                  }
                >
                  {all
                    .filter(
                      (p) =>
                        (view === "Archived projects"
                          ? p.state === "Archived"
                          : p.state !== "Archived") &&
                        (p.name + " " + p.description)
                          .toLowerCase()
                          .includes(filters.search.toLowerCase().trim()) &&
                        (!filters.status || p.state === filters.status) &&
                        (!filters.priority || p.priority === filters.priority),
                    )
                    .map((p) => (
                      <ProjectCard
                        key={p.id}
                        project={p}
                        open={() => openProject(p.id)}
                        edit={() => setProjectForm(p)}
                        action={doAction}
                      />
                    ))}
                </div>
                {!all.some((p) =>
                  view === "Archived projects"
                    ? p.state === "Archived"
                    : p.state !== "Archived",
                ) && (
                  <section className="pm-empty">
                    No {view === "Archived projects" ? "archived " : ""}projects
                    yet.
                  </section>
                )}
              </>
            )}
          {view === "Task calendar" && (
            <>
              <Filters
                {...{ filters, setFilters, filterOpen, showFilters, people }}
                projects={active}
              />
              <Calendar
                tasks={tasks}
                open={openTask}
                action={doAction}
                busy={busy}
              />
            </>
          )}
          {reports && (
            <>
              <Filters
                {...{ filters, setFilters, filterOpen, showFilters, people }}
                projects={active}
              />
              {view === "My tasks" ? (
                <Groups tasks={reportTasks} open={openTask} />
              ) : (
                <TaskList
                  tasks={reportTasks}
                  open={openTask}
                  assignments={view === "Assigned by me"}
                  edit={(t) => setTaskForm({ project: t.project, task: t })}
                  action={doAction}
                />
              )}
            </>
          )}
          {view === "Team members" && (
            <Members projects={active} command={command} busy={busy} />
          )}
          {view === "Notifications" && (
            <section>
              <h2>
                <Bell /> Recent updates
              </h2>
              {all
                .flatMap((p) =>
                  (p.notifications || []).map((n) => ({ ...n, project: p })),
                )
                .sort((a, b) => b.at.localeCompare(a.at))
                .map((n) => (
                  <button
                    key={n.id}
                    className="pm-file-row"
                    onClick={() => {
                      const t = n.project.tasks.find((t) => t.id === n.taskId);
                      if (t) openTask(n.project, t);
                    }}
                  >
                    {n.message}
                    <small>{timestamp(n.at)}</small>
                  </button>
                ))}
              {all.every((p) => !p.notifications?.length) && (
                <p className="pm-empty">No notifications yet.</p>
              )}
            </section>
          )}
        </>
      )}
      {projectForm && (
        <ProjectForm
          project={projectForm.id ? projectForm : null}
          close={() => setProjectForm(null)}
          command={command}
        />
      )}
      {taskForm && data && (
        <TaskForm
          project={taskForm.project}
          task={taskForm.task}
          startStatus={taskForm.status}
          projects={canTask}
          userId={data.userId}
          close={() => setTaskForm(null)}
          submit={submitTask}
        />
      )}
    </div>
  );
}
function Metrics({ projects }) {
  const tasks = projects
    .filter((p) => !["Archived", "Template"].includes(p.state))
    .flatMap((p) => p.tasks.filter((t) => !t.draft));
  const metrics = [
    ["Total projects", projects.filter((p) => p.state !== "Template").length],
    ["Active projects", projects.filter((p) => p.state === "Active").length],
    [
      "Completed projects",
      projects.filter((p) => p.state === "Completed").length,
    ],
    ["Total tasks", tasks.length],
    ["Overdue tasks", tasks.filter(overdue).length],
    [
      "Pending reviews",
      tasks.filter((t) => t.status === "Review" && t.approval).length,
    ],
  ];
  return (
    <div className="pm-stats">
      {metrics.map(([name, value]) => (
        <section key={name}>
          <small>{name}</small>
          <b>{value}</b>
        </section>
      ))}
    </div>
  );
}
function AvatarStack({ project }) {
  return (
    <span className="pm-avatar-stack" aria-label="Project members">
      {[project.owner, ...project.members].slice(0, 5).map((name) => (
        <span key={name} title={label(name)} className="pm-avatar">
          {label(name).slice(0, 1).toUpperCase()}
        </span>
      ))}
    </span>
  );
}
function ProjectActions({ project: p, open, edit, action }) {
  return (
    <details className="pm-menu">
      <summary aria-label={"Actions for " + p.name}>⋯</summary>
      <div>
        <button onClick={open}>Open project</button>
        {p.canManage && (
          <>
            <button onClick={edit}>Edit project</button>
            <button
              onClick={() =>
                action({ action: "project.duplicate", projectId: p.id })
              }
            >
              {p.state === "Template"
                ? "Create from template"
                : "Duplicate project"}
            </button>
            <button
              onClick={() =>
                action({ action: "project.template", projectId: p.id })
              }
            >
              Save as template
            </button>
          </>
        )}
        {p.isOwner && (
          <>
            <button
              onClick={() =>
                action({
                  action: "project.edit",
                  projectId: p.id,
                  fields: {
                    ...p,
                    state: p.state === "Archived" ? "Active" : "Archived",
                  },
                })
              }
            >
              {p.state === "Archived" ? "Restore project" : "Archive project"}
            </button>
            <button
              className="loss"
              onClick={() => {
                if (
                  window.confirm(
                    "Delete " + p.name + " and remove access to its tasks?",
                  )
                )
                  action({ action: "project.delete", projectId: p.id });
              }}
            >
              Delete project
            </button>
          </>
        )}
      </div>
    </details>
  );
}
function ProjectCard({ project: p, open, edit, action }) {
  const Icon = projectIcons[p.icon] || Folder;
  return (
    <section className="pm-project-card">
      <div className="pm-line">
        <button onClick={open} className="pm-project-title">
          <span className={"pm-icon pm-color-" + p.color}>
            <Icon />
          </span>
          <b>{p.name}</b>
        </button>
        <ProjectActions project={p} {...{ open, edit, action }} />
      </div>
      <small className="pm-card-description">
        {p.description || "No description"}
      </small>
      <div className="pm-actions">
        <Badge value={p.state} />
        <Badge value={p.priority} />
      </div>
      <Progress {...progress(p.tasks)} />
      <div className="pm-line">
        <AvatarStack project={p} />
        <small>
          {prettyDate(p.start)} → {prettyDate(p.due)}
        </small>
      </div>
    </section>
  );
}
function Filters({
  filters,
  setFilters,
  filterOpen,
  showFilters,
  projects = [],
  people = [],
  projectMode = false,
}) {
  const set = (key) => (value) => setFilters({ ...filters, [key]: value });
  return (
    <div className="pm-filter-box">
      <div className="pm-line">
        <input
          type="search"
          aria-label={projectMode ? "Search projects" : "Search tasks"}
          placeholder={projectMode ? "Search projects…" : "Search tasks…"}
          value={filters.search}
          onChange={(e) => set("search")(e.target.value)}
        />
        <button
          className="pm-outline"
          aria-expanded={filterOpen}
          onClick={() => showFilters(!filterOpen)}
        >
          <Filter /> Filter
        </button>
      </div>
      {filterOpen && (
        <div className="pm-fields">
          <Input
            label="Status"
            options={[
              ["", "All statuses"],
              ...(projectMode
                ? ["Active", "Planned", "Completed", "Archived", "Template"]
                : statuses),
            ]}
            value={filters.status}
            change={set("status")}
          />
          <Input
            label="Priority"
            options={[["", "All priorities"], ...priorities]}
            value={filters.priority}
            change={set("priority")}
          />
          {!projectMode && (
            <>
              <Input
                label="Assignee"
                options={[["", "All assignees"], ...people]}
                value={filters.assignee}
                change={set("assignee")}
              />
              <Input
                label="Sort"
                options={[
                  ["board", "Board order"],
                  ["due", "Deadline"],
                  ["priority", "Priority"],
                  ["name", "Name"],
                ]}
                value={filters.sort}
                change={set("sort")}
              />
            </>
          )}
          {!!projects.length && (
            <Input
              label="Project"
              options={[
                ["", "All projects"],
                ...projects.map((p) => [p.id, p.name]),
              ]}
              value={filters.project}
              change={set("project")}
            />
          )}
        </div>
      )}
    </div>
  );
}
function Board({
  tasks,
  open,
  edit,
  create,
  project,
  canCreate,
  busy,
  action,
}) {
  const [drag, setDrag] = useState("");
  const [over, setOver] = useState("");
  function drop(e, status, before) {
    e.preventDefault();
    e.stopPropagation();
    const id = e.dataTransfer.getData("text/plain");
    setDrag("");
    setOver("");
    if (id && id !== before && tasks.some((t) => t.id === id))
      action({
        action: "task.move",
        projectId: project.id,
        taskId: id,
        status,
        before,
      });
  }
  return (
    <div className="pm-board">
      {statuses.map((status) => (
        <section
          key={status}
          className={"pm-column " + (over === status ? "pm-drop" : "")}
          onDragOver={(e) => {
            if (drag) {
              e.preventDefault();
              setOver(status);
            }
          }}
          onDrop={(e) => drop(e, status)}
        >
          <div className="pm-line">
            <h2>
              <span className={"pm-dot pm-" + classNameFor(status)} />
              {status}
            </h2>
            <span className="pm-count">
              {tasks.filter((t) => t.status === status && !t.draft).length}
            </span>
            {canCreate && (
              <button
                aria-label={"Add task to " + status}
                onClick={() => create(status)}
              >
                <Plus />
              </button>
            )}
          </div>
          {tasks
            .filter((t) => t.status === status && !t.draft)
            .map((t) => (
              <article
                key={t.id}
                className="pm-task-card"
                draggable={project.canManage && !busy}
                onDragStart={(e) => {
                  setDrag(t.id);
                  e.dataTransfer.setData("text/plain", t.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragEnd={() => {
                  setDrag("");
                  setOver("");
                }}
                onDrop={(e) => drop(e, status, t.id)}
              >
                <div className="pm-line">
                  <Badge value={t.priority} />
                  {project.canManage && (
                    <details className="pm-menu">
                      <summary aria-label={"Actions for " + t.name}>⋯</summary>
                      <div>
                        <button onClick={() => edit(t)}>Edit task</button>
                        <label>
                          Move task
                          <select
                            aria-label={"Move " + t.name}
                            value={t.status}
                            onChange={(e) =>
                              action({
                                action: "task.move",
                                projectId: project.id,
                                taskId: t.id,
                                status: e.target.value,
                              })
                            }
                          >
                            {statuses
                              .filter(
                                (s) =>
                                  s !== "Changes Required" || s === t.status,
                              )
                              .map((s) => (
                                <option key={s}>{s}</option>
                              ))}
                          </select>
                        </label>
                      </div>
                    </details>
                  )}
                </div>
                <button
                  className="pm-task-name"
                  onClick={() => open(project, t)}
                >
                  {t.name}
                </button>
                <div className="pm-task-meta">
                  <span>
                    ☑ {t.subtasks.filter((s) => s.done).length}/
                    {t.subtasks.length}
                  </span>
                  <span className={overdue(t) ? "loss" : ""}>
                    <CalendarDays />
                    {prettyDate(t.due)}
                  </span>
                </div>
                <div className="pm-task-meta">
                  <Person name={assigned(t)} />
                  <span>
                    <Paperclip /> {t.attachments.length}
                  </span>
                  <span>
                    <MessageCircle /> {t.comments.length}
                  </span>
                </div>
              </article>
            ))}
          {canCreate && (
            <button className="pm-column-add" onClick={() => create(status)}>
              <Plus /> Add task
            </button>
          )}
        </section>
      ))}
    </div>
  );
}
function TaskList({ tasks, open, assignments = false, action, edit }) {
  return (
    <section className="pm-table-section">
      {tasks.length ? (
        <div className="pm-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Task</th>
                <th>Project</th>
                <th>Assigned to</th>
                {assignments && (
                  <>
                    <th>Email</th>
                    <th>Invitation</th>
                  </>
                )}
                <th>Status</th>
                <th>Priority</th>
                <th>Deadline</th>
                <th>Checklist</th>
                {assignments && (
                  <>
                    <th>Last activity</th>
                    <th>Actions</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <button
                      className="pm-task-name"
                      onClick={() => open(t.project, t)}
                    >
                      {t.name}
                    </button>
                  </td>
                  <td>{t.project.name}</td>
                  <td>
                    {assignments && t.assignee.type === "email"
                      ? "Guest"
                      : assigned(t)}
                  </td>
                  {assignments && <td>{t.assignee.email || "—"}</td>}
                  {assignments && (
                    <td>
                      {t.invitation?.state ||
                        (t.assignee.type === "email" ? "Pending" : "—")}
                    </td>
                  )}
                  <td>
                    <Badge value={t.draft ? "Draft" : t.status} />
                  </td>
                  <td>
                    <Badge value={t.priority} />
                  </td>
                  <td className={overdue(t) ? "loss" : ""}>
                    {prettyDate(t.due)}
                  </td>
                  <td>
                    {t.subtasks.filter((s) => s.done).length}/
                    {t.subtasks.length}
                  </td>
                  {assignments && (
                    <>
                      <td>{timestamp(t.updatedAt)}</td>
                      <td>
                        {t.project.canManage && (
                          <details className="pm-menu">
                            <summary aria-label={"Actions for " + t.name}>
                              ⋯
                            </summary>
                            <div>
                              <button onClick={() => edit(t)}>
                                Edit assignment
                              </button>
                              {t.assignee.type === "email" &&
                                [
                                  ["task.invite", "Resend invitation"],
                                  ["task.remind", "Send reminder"],
                                  ["task.revoke", "Revoke access"],
                                ].map(([name, description]) => (
                                  <button
                                    key={name}
                                    onClick={() => {
                                      if (
                                        name !== "task.revoke" ||
                                        window.confirm(
                                          "Revoke this guest's access?",
                                        )
                                      )
                                        action({
                                          action: name,
                                          projectId: t.project.id,
                                          taskId: t.id,
                                        });
                                    }}
                                  >
                                    {description}
                                  </button>
                                ))}
                            </div>
                          </details>
                        )}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="pm-empty">No tasks match this view.</p>
      )}
    </section>
  );
}
function Groups({ tasks, open }) {
  const today = new Date();
  const now = localDate(today);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const end = new Date(today);
  end.setDate(today.getDate() + ((7 - today.getDay()) % 7));
  const classify = (t) =>
    complete(t)
      ? "Completed"
      : !t.due
        ? "No deadline"
        : t.due < now
          ? "Overdue"
          : t.due === now
            ? "Today"
            : t.due === localDate(tomorrow)
              ? "Tomorrow"
              : t.due <= localDate(end)
                ? "This week"
                : "Upcoming";
  return tasks.length ? (
    [
      "Overdue",
      "Today",
      "Tomorrow",
      "This week",
      "Upcoming",
      "No deadline",
      "Completed",
    ].map((name) => {
      const group = tasks.filter((t) => classify(t) === name);
      return group.length ? (
        <div className="pm-group" key={name}>
          <h2>{name}</h2>
          <TaskList tasks={group} open={open} />
        </div>
      ) : null;
    })
  ) : (
    <TaskList tasks={tasks} open={open} />
  );
}
function Members({ projects, command, busy }) {
  const [username, set] = useState("");
  const [error, warn] = useState("");
  return projects.length ? (
    projects.map((p) => (
      <section key={p.id}>
        <h2>
          <Users /> {p.name}
        </h2>
        <div className="pm-line">
          <Person name={p.ownerName} />
          <Badge value="Owner" />
        </div>
        {p.members.map((u) => (
          <div className="pm-line" key={u}>
            <Person name={label(u)} />
            <div className="pm-actions">
              <Badge value={u === p.manager ? "Manager" : "Member"} />
              {p.isOwner && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm("Remove this project member?"))
                      command({
                        action: "project.member",
                        projectId: p.id,
                        username: label(u),
                        remove: true,
                      }).catch((e) => warn(e.message));
                  }}
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        ))}
        {p.isOwner && (
          <form
            className="pm-inline-form"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await command({
                  action: "project.member",
                  projectId: p.id,
                  username,
                  remove: false,
                });
                set("");
                warn("");
              } catch (e) {
                warn(e.message);
              }
            }}
          >
            <Input
              label="Invite an existing Habraac username"
              value={username}
              change={set}
              required
              maxLength={32}
            />
            <button className="primary" disabled={busy}>
              <Plus /> Add member
            </button>
          </form>
        )}
        {error && <small role="alert">{error}</small>}
      </section>
    ))
  ) : (
    <section className="pm-empty">
      Create a project to manage its members.
    </section>
  );
}
function Discussion({ project, command, busy }) {
  const [body, set] = useState("");
  return (
    <section>
      <h2>
        <MessageCircle /> Discussion
      </h2>
      {project.discussion.map((c) => (
        <div key={c.id} className="pm-comment">
          <div className="pm-line">
            <Person name={c.by} />
            <small>{timestamp(c.at)}</small>
          </div>
          <p>{c.body}</p>
        </div>
      ))}
      <form
        className="pm-inline-form"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await command({
              action: "project.comment",
              projectId: project.id,
              body,
            });
            set("");
          } catch {}
        }}
      >
        <Input
          label="Write a message"
          value={body}
          change={set}
          required
          maxLength={150}
        />
        <button className="primary" disabled={busy}>
          Post
        </button>
      </form>
    </section>
  );
}
function Calendar({ tasks, open, action, busy }) {
  const [anchor, setAnchor] = useState(() => localDate());
  const [view, setView] = useState("Month");
  const date = new Date(anchor + "T12:00:00");
  const start = new Date(date);
  let length = 1;
  if (view === "Month") {
    start.setDate(1);
    const offset = (start.getDay() + 6) % 7;
    const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    length = Math.ceil((offset + days) / 7) * 7;
    start.setDate(1 - offset);
  } else if (view === "Week") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    length = 7;
  }
  function shift(amount) {
    if (view === "Month") {
      date.setDate(1);
      date.setMonth(date.getMonth() + amount);
    } else date.setDate(date.getDate() + amount * (view === "Week" ? 7 : 1));
    setAnchor(localDate(date));
  }
  const title =
    view === "Month"
      ? date.toLocaleDateString(undefined, { month: "long", year: "numeric" })
      : prettyDate(anchor);
  return (
    <section className="pm-calendar">
      <div className="pm-line">
        <h2>
          <CalendarDays /> {title}
        </h2>
        <div className="pm-actions">
          <button aria-label="Previous period" onClick={() => shift(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label="Next period" onClick={() => shift(1)}>
            <ChevronRight />
          </button>
          <button className="pm-outline" onClick={() => setAnchor(localDate())}>
            Today
          </button>
          <select
            aria-label="Calendar view"
            value={view}
            onChange={(e) => setView(e.target.value)}
          >
            {["Month", "Week", "Day"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="pm-calendar-scroll">
        <div
          className={
            "pm-calendar-grid " + (view === "Day" ? "pm-single-day" : "")
          }
        >
          {view !== "Day" &&
            ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <small key={d}>{d}</small>
            ))}
          {Array.from({ length }, (_, i) => {
            const d = new Date(start);
            d.setDate(d.getDate() + i);
            const key = localDate(d);
            return (
              <div
                className={
                  "pm-date-cell " + (key === localDate() ? "pm-today" : "")
                }
                key={key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const t = tasks.find(
                    (item) => item.id === e.dataTransfer.getData("text/plain"),
                  );
                  if (t?.project.canManage && !busy)
                    action({
                      action: "task.schedule",
                      projectId: t.project.id,
                      taskId: t.id,
                      due: key,
                    });
                }}
              >
                <b>{d.getDate()}</b>
                {tasks
                  .filter((t) => !t.draft && t.due === key)
                  .map((t) => (
                    <button
                      key={t.id}
                      title={t.name}
                      className={
                        "pm-calendar-task pm-" +
                        classNameFor(overdue(t) ? "Urgent" : t.priority)
                      }
                      draggable={t.project.canManage && !busy}
                      onDragStart={(e) =>
                        e.dataTransfer.setData("text/plain", t.id)
                      }
                      onClick={() => open(t.project, t)}
                    >
                      {t.name}
                    </button>
                  ))}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
