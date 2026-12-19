import { useState } from "react";
export default function Focus({ now, end, setEnd, log }) {
  const [minutes, setMinutes] = useState(25);
  const left = end ? Math.max(0, Math.ceil((end - now) / 1000)) : minutes * 60;
  return (
    <section>
      <h2>Focus timer</h2>
      <h1>
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </h1>
      {!end && (
        <select
          aria-label="Minutes"
          value={minutes}
          onChange={(e) => setMinutes(+e.target.value)}
        >
          {[1, 15, 25, 50, 90].map((m) => (
            <option key={m} value={m}>
              {m} minutes
            </option>
          ))}
        </select>
      )}
      <button
        className="primary"
        onClick={() =>
          !end
            ? ((sessionStorage.minutes = minutes),
              setEnd(Date.now() + minutes * 60000))
            : left
              ? setEnd(0)
              : log(Number(sessionStorage.minutes))
        }
      >
        {!end ? "Start" : left ? "Cancel" : "Save session"}
      </button>
    </section>
  );
}
