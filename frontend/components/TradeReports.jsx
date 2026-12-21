import { useState } from "react";
import { Field } from "./TradeEditor";
import { Breakdown } from "./TradeCharts";
import {
  emotions,
  exportFile,
  fixed,
  groups,
  money,
  pct,
  stats,
  sum,
  tags,
  tone,
  weekStart,
} from "./trading-data";
import { fresh } from "./data";

export function Analytics({ trades, currency }) {
  const s = stats(trades);
  const metrics = [
    ["Natiijada saafiga ah", money(s.net, currency)],
    ["Guulaha", pct(s.win)],
    [
      "Profit factor",
      s.profitFactor === Infinity ? "∞" : fixed(s.profitFactor),
    ],
    ["Celceliska guusha", money(s.averageWin, currency)],
    ["Celceliska khasaaraha", money(s.averageLoss, currency)],
    ["Maximum drawdown", money(s.drawdown, currency)],
    ["Celceliska R", fixed(s.averageR)],
    ["Expectancy", money(s.expectancy, currency)],
    ["Trade-kii ugu fiicnaa", money(s.best, currency)],
    ["Trade-kii ugu liitay", money(s.worst, currency)],
    ["Guulo xiriir ah", s.winMax],
    ["Khasaare xiriir ah", s.lossMax],
  ];
  const weekday = (t) =>
    new Intl.DateTimeFormat("so", { weekday: "long", timeZone: "UTC" }).format(
      new Date(t.date),
    );
  return (
    <>
      <Summary metrics={metrics} />
      <div className="trade-report-grid">
        {[
          ["Session", "session"],
          ["Suuqa", "title"],
          ["Istaraatiijiyad", "strategy"],
          ["Maalinta toddobaadka", weekday],
          ["Timeframe", "timeframe"],
          ["Dareenka", "before"],
          ["Bilaha", (t) => t.date.slice(0, 7)],
          ["Buy iyo Sell", "direction"],
          ["Edbinta iyo faa’iidada", (t) => pct(t.discipline)],
        ].map(([title, field]) => (
          <Breakdown
            key={title}
            title={title}
            items={groups(trades, field)}
            currency={currency}
          />
        ))}
      </div>
    </>
  );
}
function Summary({ metrics }) {
  return (
    <div className="trade-summary">
      {metrics.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}
export function Calendar({ month, trades, currency, selectDay }) {
  const [year, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, m - 1, 1));
  const slots = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const byDay = Map.groupBy(trades, (t) => t.date);
  const byWeek = Map.groupBy(trades, (t) => weekStart(t.date));
  const totals = [...byDay]
    .map(([date, items]) => ({ date, ...stats(items) }))
    .filter((d) => d.curve.length);
  const sorted = [...totals].sort((a, b) => b.net - a.net);
  return (
    <section>
      <h2>Jadwalka trades-ka</h2>
      <Summary
        metrics={[
          ["Natiijada bisha", money(stats(trades).net, currency)],
          ["Maalmo guul ah", totals.filter((t) => t.net > 0).length],
          ["Maalmo khasaare ah", totals.filter((t) => t.net < 0).length],
          ["Maalinta ugu fiican", sorted[0]?.date || "—"],
          ["Maalinta ugu liidata", sorted.at(-1)?.date || "—"],
        ]}
      />
      <div className="trade-calendar-scroll">
        <div className="trade-calendar">
          {[
            "Isniin",
            "Talaado",
            "Arbaco",
            "Khamiis",
            "Jimce",
            "Sabti",
            "Axad",
            "Wadarta",
          ].map((d) => (
            <small key={d}>{d}</small>
          ))}
          {Array.from({ length: Math.ceil((slots + days) / 7) * 8 }, (_, i) => {
            const day = i - Math.floor(i / 8) - slots + 1;
            const date =
              month +
              "-" +
              String(Math.min(days, Math.max(1, day))).padStart(2, "0");
            if (i % 8 === 7)
              return (
                <b key={i} className="trade-week-total">
                  {money(
                    stats(byWeek.get(weekStart(date)) ?? []).net,
                    currency,
                  )}
                </b>
              );
            if (day < 1 || day > days) return <span key={i} />;
            const items = byDay.get(date) ?? [];
            const s = stats(items);
            return (
              <button
                key={i}
                className={"trade-day " + tone(s.net)}
                disabled={!items.length}
                onClick={() => selectDay(date)}
              >
                <b>{day}</b>
                {items.length > 0 && (
                  <>
                    <span>{money(s.net, currency, true)}</span>
                    <small>
                      {items.length} · {fixed(s.totalR)}R
                    </small>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
const emptyPlan = {
  type: "plan",
  sessions: "",
  symbols: "",
  strategies: "",
  rules: "",
  checklist: "",
};
export function planWarnings(t, plan, accountTrades, currency) {
  if (!plan) return [];
  const list = [];
  const others = accountTrades.filter((v) => v.id !== t.id);
  const day = others.filter((v) => v.date === t.date);
  const week = others.filter((v) => weekStart(v.date) === weekStart(t.date));
  const match = (field, value) =>
    tags(plan[field]).some(
      (x) => x.toLowerCase() === value.trim().toLowerCase(),
    );
  if (plan.risk != null && t.riskPct != null && t.riskPct * 100 > plan.risk)
    list.push("Risk-ga trade-kan wuu ka badan yahay xadka.");
  if (plan.dailyTrades != null && day.length + 1 > plan.dailyTrades)
    list.push("Tirada trades-ka maalintan waxay dhaaftay xadka.");
  if (
    plan.dailyLoss != null &&
    sum([...day, t].map((v) => v.net ?? 0)) < -plan.dailyLoss
  )
    list.push(
      "Khasaaraha maalintan wuxuu dhaafay " + money(plan.dailyLoss, currency),
    );
  if (
    plan.weeklyLoss != null &&
    sum([...week, t].map((v) => v.net ?? 0)) < -plan.weeklyLoss
  )
    list.push(
      "Khasaaraha toddobaadkan wuxuu dhaafay " +
        money(plan.weeklyLoss, currency),
    );
  if (plan.reward != null && t.rr != null && t.rr < plan.reward)
    list.push("R:R wuu ka hooseeyaa qorshaha.");
  for (const [field, value, label] of [
    ["sessions", t.session, "Session-ka"],
    ["symbols", t.title, "Suuqa"],
    ["strategies", t.strategy, "Istaraatiijiyadda"],
  ])
    if (tags(plan[field]).length && !match(field, value))
      list.push(label + " kuma jiro qorshaha.");
  return list;
}
export function Plan({ row, today, save, busy, violations, currency }) {
  const [data, set] = useState(row?.trading || emptyPlan);
  const fields = [
    ["risk", "Risk-ga ugu badan (%)", "number"],
    ["dailyTrades", "Trades-ka ugu badan maalintii", "number"],
    ["dailyLoss", "Xadka khasaaraha maalintii (" + currency + ")", "number"],
    [
      "weeklyLoss",
      "Xadka khasaaraha toddobaadkii (" + currency + ")",
      "number",
    ],
    ["reward", "R:R ugu yar", "number"],
    ["sessions", "Sessions la oggol yahay (kala saar hakad)"],
    ["symbols", "Suuqyada la oggol yahay (kala saar hakad)"],
    ["strategies", "Istaraatiijiyadaha la oggol yahay (kala saar hakad)"],
    ["rules", "Xeerarka shaqsiga ah", "textarea"],
    ["checklist", "Checklist-ka kahor trade-ka", "textarea"],
  ];
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save({
            ...(row || fresh("Trading", today)),
            title: "Qorshaha trading",
            trading: data,
          });
        }}
      >
        <h2>Qorshaha trading</h2>
        <div className="trade-fields">
          {fields.map(([name, label, type]) => (
            <Field
              key={name}
              {...{ name, label, type, data, set }}
              min={type === "number" ? 0 : undefined}
              step={name === "dailyTrades" ? 1 : "any"}
              maxLength={type === "textarea" ? 4000 : 150}
            />
          ))}
        </div>
        <div className="trade-actions">
          <button className="primary" disabled={busy}>
            Kaydi qorshaha
          </button>
        </div>
      </form>
      {violations.length > 0 && (
        <section>
          <h2>Jebinta xeerarka</h2>
          {violations.map(({ trade, warnings }) => (
            <p key={trade.id}>
              {trade.title} · {trade.date} · {warnings.join(" ")}
            </p>
          ))}
        </section>
      )}
    </>
  );
}
export function Psychology({
  trades,
  today,
  save,
  busy,
  moods,
  currency,
  violations,
}) {
  const [data, set] = useState({
    type: "mood",
    mood: "",
    notes: "",
    date: today,
  });
  const { discipline, adherence } = stats(trades);
  const mistakes = groups(
    trades.flatMap((t) => tags(t.mistakes).map((name) => ({ ...t, name }))),
    "name",
  ).sort((a, b) => b.count - a.count);
  const emotional = groups(trades, "before").sort((a, b) => b.count - a.count);
  return (
    <>
      <Summary
        metrics={[
          ["Edbinta", pct(discipline)],
          ["Raacista qorshaha", pct(adherence)],
          ["FOMO", trades.filter((t) => t.before === "FOMO").length],
          [
            "Revenge trading",
            trades.filter((t) => /(?:revenge|aargoosi)/i.test(t.mistakes))
              .length,
          ],
          ["Trades jebiyey xeerarka", violations.length],
          [
            "Dareenka ugu badan",
            emotional.find((item) => item.label !== "—")?.label ?? "—",
          ],
          [
            "Khaladaadka ugu badan",
            mistakes
              .slice(0, 3)
              .map((t) => t.label + " (" + t.count + ")")
              .join(", ") || "—",
          ],
        ]}
      />
      <Breakdown
        title="Dareenka iyo natiijooyinka"
        items={emotional}
        currency={currency}
      />
      <small>Xiriirka tirakoobku keligiis ma caddeeyo sababta natiijada.</small>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const { date, ...trading } = data;
          const row = moods.find((r) => r.date === date);
          save({
            ...(row || fresh("Trading", date)),
            title: "Dareenka maalinta",
            trading,
          });
        }}
      >
        <h2>Dareenka maalinta</h2>
        <div className="trade-fields">
          <Field
            name="date"
            label="Taariikh"
            type="date"
            {...{ data, set }}
            required
          />
          <Field
            name="mood"
            label="Dareenka"
            values={["", ...emotions]}
            {...{ data, set }}
            required
          />
          <Field
            name="notes"
            label="Qoraal"
            type="textarea"
            {...{ data, set }}
            maxLength={4000}
          />
        </div>
        <div className="trade-actions">
          <button className="primary" disabled={busy}>
            Kaydi dareenka
          </button>
        </div>
      </form>
      {moods.length > 0 && (
        <section>
          <h2>Dareennadii la kaydiyey</h2>
          {moods.map((r) => (
            <p key={r.id}>
              {r.date} · {r.trading.mood} · {r.trading.notes}
            </p>
          ))}
        </section>
      )}
    </>
  );
}
export function Review({
  today,
  trades,
  account,
  currency,
  reviews,
  save,
  busy,
}) {
  const [date, setDate] = useState(today);
  const [period, setPeriod] = useState("week");
  const start = period === "week" ? weekStart(date) : date.slice(0, 7) + "-01";
  const items = trades.filter((t) =>
    period === "week"
      ? weekStart(t.date) === start
      : t.date.slice(0, 7) === start.slice(0, 7),
  );
  const row = reviews.find(
    (r) =>
      r.date === start &&
      r.trading.period === period &&
      r.trading.account === account,
  );
  const s = stats(items);
  const best = groups(
    items.filter((t) => t.strategy && t.net != null),
    "strategy",
  ).sort((a, b) => b.net - a.net)[0]?.label;
  const mistakes = groups(
    items.flatMap((t) => tags(t.mistakes).map((name) => ({ ...t, name }))),
    "name",
  ).sort((a, b) => b.count - a.count);
  const metrics = [
    ["Trades", items.length],
    ["Natiijada", money(s.net, currency)],
    ["Guulaha", pct(s.win)],
    ["Wadarta R", fixed(s.totalR)],
    ["Edbinta", pct(s.discipline)],
    ["Istaraatiijiyadda ugu fiican", best || "—"],
    [
      "Khaladaadka ugu badan",
      mistakes
        .slice(0, 3)
        .map((t) => t.label + " (" + t.count + ")")
        .join(", ") || "—",
    ],
  ];
  return (
    <>
      <section>
        <div className="trade-line">
          <h2>Dib-u-eegis</h2>
          <div className="trade-actions">
            <select
              aria-label="Nooca dib-u-eegista"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              <option value="week">Toddobaadle</option>
              <option value="month">Bille</option>
            </select>
            <input
              type="date"
              aria-label="Taariikhda dib-u-eegista"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </div>
        </div>
        <Summary metrics={metrics} />
      </section>
      <ReviewForm
        key={account + period + start}
        {...{ row, start, account, period, metrics, save, busy }}
      />
    </>
  );
}
function ReviewForm({ row, start, account, period, metrics, save, busy }) {
  const [data, set] = useState(
    row?.trading || {
      type: "review",
      account,
      period,
      lessons: "",
      goals: "",
      reflection: "",
    },
  );
  const fields = [
    ["lessons", "Casharrada"],
    ["goals", "Yoolalka xiga"],
    ["reflection", "Milicsiga"],
  ];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save({
          ...(row || fresh("Trading", start)),
          title: "Dib-u-eegis",
          trading: data,
        });
      }}
    >
      <div className="trade-fields">
        {fields.map(([name, label]) => (
          <Field
            key={name}
            type="textarea"
            maxLength={4000}
            {...{ name, label, data, set }}
          />
        ))}
      </div>
      <div className="trade-actions">
        <button
          type="button"
          onClick={() =>
            exportFile(
              "habraac-" + period + "-" + start + ".txt",
              [...metrics, ...fields.map(([key, label]) => [label, data[key]])]
                .map(([label, value]) => label + ": " + value)
                .join("\n"),
            )
          }
        >
          Dhoofso
        </button>
        <button className="primary" disabled={busy}>
          Kaydi dib-u-eegista
        </button>
      </div>
    </form>
  );
}
