import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
export function Password({ registering }) {
  const [visible, show] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div>
      <label htmlFor="pass">Password</label>
      <div className="secret">
        <input
          id="pass"
          type={visible ? "text" : "password"}
          name="password"
          required
          minLength={registering ? 12 : undefined}
          maxLength={512}
          autoComplete={registering ? "new-password" : "current-password"}
        />
        <button
          type="button"
          aria-pressed={visible}
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => show(!visible)}
        >
          <Icon />
        </button>
      </div>
    </div>
  );
}
export const options = {
  Finance: ["Expense", "Income"],
  Health: [
    "Sleep (hours)",
    "Water (litres)",
    "Exercise (minutes)",
    "Weight (kg)",
  ],
  Learning: ["Course", "Book", "Skill"],
  Projects: ["Planned", "In progress", "Completed"],
  Tasks: ["To do", "In progress", "Completed"],
};
export function Fields({ draft, set }) {
  const kind = draft.kind,
    types = options[kind];
  if (!types) return null;
  return (
    <>
      <label>
        {["Tasks", "Projects"].includes(kind) ? "Status" : "Type"}
        <select
          value={draft.category || types[0]}
          onChange={(e) => set({ ...draft, category: e.target.value })}
        >
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      {["Finance", "Health", "Learning"].includes(kind) && (
        <label>
          {
            {
              Finance: "Amount (USD)",
              Health: "Measurement",
              Learning: "Progress (%)",
            }[kind]
          }
          <input
            type="number"
            min={kind === "Learning" ? 0 : 0.01}
            max={kind === "Learning" ? 100 : 999999999}
            step=".01"
            required
            value={draft.value ?? ""}
            onChange={(e) =>
              set({
                ...draft,
                value: e.target.value === "" ? "" : Number(e.target.value),
              })
            }
          />
        </label>
      )}
    </>
  );
}
export function meta(r) {
  const type = r.category || options[r.kind]?.[0] || "";
  if (r.kind === "Finance") return type + " $" + r.value.toFixed(2);
  if (r.kind === "Learning") return type + " " + r.value + "%";
  if (r.kind === "Health") return type + " " + r.value;
  return type;
}
export function Overview({ page, items, edit, save }) {
  if (page === "Finance") {
    const sum = (type) =>
      items
        .filter((r) => r.category === type)
        .reduce((a, r) => a + Math.round(100 * r.value), 0);
    const income = sum("Income"),
      expense = sum("Expense");
    return (
      <section>
        <h2>Balance · $${((income - expense) / 100).toFixed(2)}</h2>
        <small>
          All entries · Income ${(income / 100).toFixed(2)} · Expenses $
          {(expense / 100).toFixed(2)}
        </small>
      </section>
    );
  }
  if (page === "Projects" || page === "Tasks")
    return (
      <div className="board">
        {options[page].map((type) => (
          <section
            key={type}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const item = items.find(
                (i) => i.id === e.dataTransfer.getData("text/plain"),
              );
              if (item) save({ ...item, category: type });
            }}
          >
            <h2>{type}</h2>
            {items
              .filter((r) => (r.category || options[page][0]) === type)
              .map((r) => (
                <button
                  key={r.id}
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/plain", r.id)
                  }
                  onClick={() => edit(r)}
                >
                  {r.title}
                </button>
              ))}
          </section>
        ))}
      </div>
    );
  return null;
}
