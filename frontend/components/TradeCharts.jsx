import { useId, useState } from "react";
import { Layers, Target, TrendingUp, Trophy } from "lucide-react";
import { fixed, money, pct, tone } from "./trading-data";

export function Metrics({ stats, count, currency }) {
  return (
    <div className="trade-stats">
      {[
        [
          TrendingUp,
          "Faa’iidada saafiga ah",
          money(stats.net, currency, true),
          stats.net,
        ],
        [Trophy, "Guulaha", pct(stats.win), stats.win],
        [Layers, "Tirada trades", count, 0],
        [
          Target,
          "Celceliska R",
          stats.averageR == null
            ? "—"
            : (stats.averageR > 0 ? "+" : "") + fixed(stats.averageR) + "R",
          stats.averageR,
        ],
      ].map(([Icon, label, value, n]) => (
        <section className="trade-stat" key={label}>
          <Icon className={label === "Tirada trades" ? "" : "profit"} />
          <div>
            <div>{label}</div>
            <b className={tone(n)}>{value}</b>
          </div>
        </section>
      ))}
    </div>
  );
}
export function Curve({ curve, currency }) {
  const gradient = useId();
  const [hover, setHover] = useState(null);
  const points = curve.length
    ? [{ date: curve[0].date, value: 0 }, ...curve]
    : [];
  const max = Math.max(0, ...points.map((p) => p.value));
  const min = Math.min(0, ...points.map((p) => p.value));
  const span = max - min || 1;
  const x = (i) => 96 + (780 * i) / Math.max(1, points.length - 1);
  const y = (v) => 193 - (168 * (v - min)) / span;
  const path = points
    .map((p, i) =>
      i ? "H" + x(i) + "V" + y(p.value) : "M" + x(i) + " " + y(p.value),
    )
    .join(" ");
  const index = Math.min(hover ?? points.length - 1, points.length - 1);
  const active = points[index];
  return (
    <section>
      <h2>Kobaca faa’iidada</h2>
      {points.length ? (
        <div className="trade-curve">
          <svg
            viewBox="0 0 900 225"
            role="img"
            aria-label="Jaantuska faa’iidada isbiirsatay"
            onPointerMove={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              const pos =
                (((event.clientX - box.left) / box.width) * 900 - 96) / 780;
              setHover(
                Math.max(
                  0,
                  Math.min(
                    points.length - 1,
                    Math.round(pos * (points.length - 1)),
                  ),
                ),
              );
            }}
            onPointerLeave={() => setHover(null)}
          >
            <defs>
              <linearGradient id={gradient} x2="0%" y2="100%">
                <stop stopColor="#63F5AE" stopOpacity=".42" />
                <stop offset="100%" stopColor="#63F5AE" stopOpacity=".04" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3, 4, 5].map((tick) => {
              const v = min + (tick * span) / 5;
              return (
                <g key={tick}>
                  <path d={"M96 " + y(v) + "H876"} stroke="var(--border)" />
                  <text x="87" y={y(v) + 4} textAnchor="end">
                    {money(v, currency)}
                  </text>
                </g>
              );
            })}
            <path
              d={path + "V" + y(0) + "H96Z"}
              fill={"url(#" + gradient + ")"}
            />
            <path
              d={path}
              fill="none"
              stroke="var(--success)"
              strokeWidth="3"
            />
            {points.map((p, i) =>
              i > 0 &&
              (i === points.length - 1 ||
                i % Math.ceil(points.length / 7) === 0) ? (
                <text x={x(i)} y="215" textAnchor="end" key={i}>
                  {p.date.slice(5)}
                </text>
              ) : null,
            )}
            <circle
              cx={x(index)}
              cy={y(active.value)}
              r="5"
              fill="var(--text)"
              stroke="var(--success)"
              strokeWidth="3"
            />
          </svg>
          <output>
            {active.date} ·{" "}
            <b className={tone(active.value)}>
              {money(active.value, currency, true)}
            </b>
          </output>
        </div>
      ) : (
        <div className="trade-empty trade-chart-empty">
          Faa’iidada waxay muuqanaysaa marka trade xiran la kaydiyo.
        </div>
      )}
    </section>
  );
}
export function Outcomes({ stats }) {
  const total = stats.wins + stats.losses + stats.flat;
  const win = total ? (stats.wins / total) * 100 : 0;
  const loss = total ? (stats.losses / total) * 100 : 0;
  return (
    <section>
      <h2>Natiijooyinka</h2>
      <div className="trade-outcomes">
        <div
          className="trade-donut"
          style={{
            background: total
              ? "conic-gradient(var(--success) 0 " +
                win +
                "%, var(--danger) " +
                win +
                "% " +
                (win + loss) +
                "%, var(--text-muted) " +
                (win + loss) +
                "%)"
              : "var(--secondary)",
          }}
        >
          <b>{pct(stats.win)}</b>
        </div>
        <div className="trade-legend">
          {[
            [stats.wins, "Guul", "success"],
            [stats.losses, "Khasaare", "danger"],
            [stats.flat, "Barbaro", "text-muted"],
          ].map(([n, label, color]) => (
            <div key={label}>
              <span style={{ background: "var(--" + color + ")" }} />
              {n} {label}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
export function Breakdown({ title, items, currency }) {
  const max = Math.max(1, ...items.map((x) => Math.abs(x.net)));
  return (
    <section>
      <h2>{title}</h2>
      {items.length ? (
        <div className="trade-breakdown">
          {items.map(({ label, net, count }) => (
            <div
              key={label}
              tabIndex={0}
              title={count + " trades · " + money(net, currency)}
            >
              <span>{label}</span>
              <div className="trade-meter">
                <i
                  style={{
                    width: (Math.abs(net) / max) * 100 + "%",
                    background: net < 0 ? "var(--danger)" : "var(--success)",
                  }}
                />
              </div>
              <b className={tone(net)}>{money(net, currency, true)}</b>
            </div>
          ))}
        </div>
      ) : (
        <p>Weli xog lama hayo.</p>
      )}
    </section>
  );
}
