import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Plus,
  Search,
  X,
} from "lucide-react";
import { fresh } from "./data";
import TradeEditor, { Field, Modal, tradePhotos } from "./TradeEditor";
import { Curve, Metrics, Outcomes } from "./TradeCharts";
import {
  Analytics,
  Calendar,
  Plan,
  Psychology,
  Review,
  planWarnings,
} from "./TradeReports";
import {
  csv,
  emotions,
  fixed,
  measures,
  money,
  pct,
  stats,
  tone,
} from "./trading-data";

const tabs = [
  "Guudmar",
  "Trades",
  "Jadwal",
  "Falanqayn",
  "Cilmi-nafsi",
  "Qorshe",
  "Dib-u-eegis",
];
const defaultAccount = { id: "default", title: "Akoonka USD", currency: "USD" };
const currencies = [
  "USD",
  "EUR",
  "GBP",
  "JPY",
  "CAD",
  "AUD",
  "CHF",
  "KES",
  "SOS",
];
const emptyTrade = {
  type: "trade",
  direction: "Buy",
  status: "Closed",
  session: "",
  timeframe: "",
  strategy: "",
  setup: "",
  entryTime: "",
  exitTime: "",
  before: "",
  after: "",
  checklist: Array(6).fill(false),
  mistakes: "",
  notes: Array(5).fill(""),
};
export default function Trading({ rows, today, save, busy, error }) {
  const [tab, setTab] = useState(tabs[0]);
  const [account, setAccount] = useState("default");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [allTime, setAllTime] = useState(false);
  const [selectedDay, setDay] = useState("");
  const [editor, setEditor] = useState(null);
  const [detail, setDetail] = useState(null);
  const [addAccount, setAddAccount] = useState(false);
  const [accountDraft, setAccountDraft] = useState({
    title: "",
    currency: "USD",
  });
  const records = useMemo(
    () => rows.filter((r) => r.kind === "Trading"),
    [rows],
  );
  const accounts = [
    defaultAccount,
    ...records
      .filter((r) => r.trading.type === "account")
      .map((r) => ({ ...r, ...r.trading })),
  ];
  const currency = accounts.find((a) => a.id === account)?.currency || "USD";
  const accountTrades = useMemo(
    () =>
      records
        .filter(
          (r) => r.trading.type === "trade" && r.trading.account === account,
        )
        .map((r) => ({ ...r, ...r.trading, ...measures(r.trading) })),
    [records, account],
  );
  const monthly = accountTrades.filter((t) => t.date.startsWith(month));
  const trades = allTime ? accountTrades : monthly;
  const plan = records.find((r) => r.trading.type === "plan");
  const warnings = (t) =>
    planWarnings(
      t,
      plan?.trading,
      records
        .filter(
          (r) => r.trading.type === "trade" && r.trading.account === t.account,
        )
        .map((r) => ({ ...r, ...r.trading, ...measures(r.trading) })),
      accounts.find((a) => a.id === t.account)?.currency || currency,
    );
  const violations = trades
    .map((trade) => ({ trade, warnings: warnings(trade) }))
    .filter((v) => v.warnings.length);
  const totals = stats(trades);
  const view = (t) => setDetail(t.id);
  const active = accountTrades.find((t) => t.id === detail);
  const showDay = (date) => {
    setDay(date);
    setTab("Trades");
  };
  const changeTab = (next) => {
    setDay("");
    setTab(next);
  };
  const newTrade = () =>
    setEditor({
      ...fresh("Trading", selectedDay || today),
      trading: { ...emptyTrade, account },
    });
  const months = [
    "Janaayo",
    "Febraayo",
    "Maarso",
    "Abriil",
    "Maajo",
    "Juun",
    "Luulyo",
    "Agoosto",
    "Sebtembar",
    "Oktoobar",
    "Nofeembar",
    "Diseembar",
  ];
  const monthLabel =
    months[Number(month.slice(5)) - 1] + " " + month.slice(0, 4);
  return (
    <div className="trading">
      <div className="trade-heading">
        <h1>Trading Journal</h1>
        <div className="trade-actions">
          <label className="trade-date">
            <CalendarDays />
            <span>{monthLabel}</span>
            <input
              aria-label="Bisha"
              type="month"
              value={month}
              onChange={(e) => {
                if (e.target.value) {
                  setMonth(e.target.value);
                  setDay("");
                  setAllTime(false);
                }
              }}
            />
          </label>
          <select
            aria-label="Akoonka trading"
            value={account}
            onChange={(e) => {
              if (e.target.value === "add") setAddAccount(true);
              else {
                setAccount(e.target.value);
                setDay("");
              }
            }}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title} · {a.currency}
              </option>
            ))}
            <option value="add">+ Akoon cusub</option>
          </select>
          <button className="primary" onClick={newTrade}>
            <Plus /> Diiwaangeli trade
          </button>
        </div>
      </div>
      <nav className="trade-tabs" aria-label="Bogagga Trading Journal">
        {tabs.map((label) => (
          <button
            className={tab === label ? "active" : ""}
            aria-current={tab === label ? "page" : undefined}
            key={label}
            onClick={() => changeTab(label)}
          >
            {label}
          </button>
        ))}
      </nav>
      {["Guudmar", "Trades", "Falanqayn", "Cilmi-nafsi"].includes(tab) && (
        <div className="trade-period">
          <button
            className={!allTime ? "active" : ""}
            onClick={() => {
              setAllTime(false);
              setDay("");
            }}
          >
            Bisha
          </button>
          <button
            className={allTime ? "active" : ""}
            onClick={() => {
              setAllTime(true);
              setDay("");
            }}
          >
            Dhammaan
          </button>
        </div>
      )}
      {tab === "Guudmar" && (
        <>
          <Metrics stats={totals} count={trades.length} currency={currency} />
          <div className="trade-charts">
            <Curve curve={totals.curve} currency={currency} />
            <Outcomes stats={totals} />
          </div>
        </>
      )}
      {["Guudmar", "Trades"].includes(tab) && (
        <TradeTable
          key={tab + account + month + selectedDay + allTime}
          trades={
            selectedDay
              ? accountTrades.filter((t) => t.date === selectedDay)
              : trades
          }
          {...{ currency, view, selectedDay }}
          edit={(t) => setEditor(records.find((r) => r.id === t.id))}
          recent={tab === "Guudmar"}
          clearDay={() => setDay("")}
        />
      )}
      {tab === "Jadwal" && (
        <Calendar
          trades={monthly}
          selectDay={showDay}
          {...{ month, currency }}
        />
      )}
      {tab === "Falanqayn" && <Analytics {...{ trades, currency }} />}
      {tab === "Cilmi-nafsi" && (
        <Psychology
          {...{ trades, today, save, busy, currency, violations }}
          moods={records.filter((r) => r.trading.type === "mood")}
        />
      )}
      {tab === "Qorshe" && (
        <Plan
          key={plan?.id}
          row={plan}
          {...{ today, save, busy, violations, currency }}
        />
      )}
      {tab === "Dib-u-eegis" && (
        <Review
          trades={accountTrades}
          reviews={records.filter((r) => r.trading.type === "review")}
          {...{ today, account, currency, save, busy }}
        />
      )}
      {editor && (
        <TradeEditor
          row={editor}
          close={() => setEditor(null)}
          onSaved={(trade) => {
            setAccount(trade.trading.account);
            setMonth(trade.date.slice(0, 7));
            if (selectedDay !== trade.date) setDay("");
            setDetail(trade.id);
            setEditor(null);
          }}
          {...{ accounts, save, busy, warnings, saveError: error }}
        />
      )}
      {active && !editor && (
        <Details
          t={active}
          currency={currency}
          warnings={warnings(active)}
          close={() => setDetail(null)}
          edit={() => setEditor(records.find((r) => r.id === active.id))}
          busy={busy}
          remove={() => save({ id: active.id }, true, () => setDetail(null))}
        />
      )}
      {addAccount && (
        <Modal title="Akoon cusub" close={() => setAddAccount(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const row = {
                ...fresh("Trading", today),
                title: accountDraft.title,
                trading: { type: "account", currency: accountDraft.currency },
              };
              save(row, false, () => {
                setAccount(row.id);
                setAddAccount(false);
                setAccountDraft({ title: "", currency: "USD" });
              });
            }}
          >
            <h2>Akoon cusub</h2>
            <Field
              name="title"
              label="Magaca akoonka"
              data={accountDraft}
              set={setAccountDraft}
              required
              maxLength={150}
            />
            <Field
              name="currency"
              label="Lacagta akoonka"
              values={currencies}
              data={accountDraft}
              set={setAccountDraft}
            />
            <div className="trade-actions">
              <button type="button" onClick={() => setAddAccount(false)}>
                Jooji
              </button>
              <button className="primary" disabled={busy}>
                Kaydi akoonka
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
const columns = [
  ["date", "Taariikh"],
  ["title", "Suuqa"],
  ["direction", "Jihada"],
  ["session", "Session"],
  ["setup", "Setup"],
  ["risk", "Risk"],
  ["r", "R"],
  ["net", "Natiijo"],
  ["before", "Dareen"],
];
function TradeTable({
  trades,
  currency,
  view,
  edit,
  selectedDay,
  clearDay,
  recent,
}) {
  const [filters, setFilters] = useState({
    query: "",
    direction: "",
    before: "",
    status: "",
    session: "",
    result: "",
  });
  const [open, setOpen] = useState(!recent);
  const [sort, setSort] = useState(["date", -1]);
  const [page, setPage] = useState(0);
  const size = recent ? 4 : 10;
  const [field, order] = sort;
  const search = filters.query.trim().toLowerCase();
  const rows = trades
    .filter(
      (t) =>
        (!search ||
          [t.title, t.strategy, t.setup, t.session, t.mistakes].some((v) =>
            v.toLowerCase().includes(search),
          )) &&
        ["direction", "before", "status", "session"].every(
          (key) => !filters[key] || t[key] === filters[key],
        ) &&
        (!filters.result ||
          (t.net != null && Math.sign(t.net) === Number(filters.result))),
    )
    .sort((a, b) => {
      const av = a[field],
        bv = b[field];
      if (av == null || bv == null)
        return av == null ? (bv == null ? 0 : 1) : -1;
      return (
        (typeof av === "number"
          ? av - bv
          : String(av).localeCompare(String(bv))) * order
      );
    });
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const index = Math.min(page, pages - 1);
  const change = (data) => {
    setFilters(data);
    setPage(0);
  };
  return (
    <section className="trade-table-card">
      <div className="trade-line">
        <h2>{recent ? "Trades-kii ugu dambeeyay" : selectedDay || "Trades"}</h2>
        <div className="trade-actions">
          {selectedDay && (
            <button onClick={clearDay}>Ka saar taariikhda</button>
          )}
          <button
            className="trade-outline"
            aria-label="Shaandhee trades"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Filter />
          </button>
          <button
            className="trade-outline"
            aria-label="Dhoofso CSV"
            disabled={!rows.length}
            onClick={() => csv(rows, currency)}
          >
            <Download />
          </button>
        </div>
      </div>
      {open && (
        <div className="trade-filters">
          <Field
            name="query"
            label={
              <>
                <Search size={15} /> Raadi trade
              </>
            }
            data={filters}
            set={change}
          />
          {[
            ["direction", "Jihada", ["", "Buy", "Sell"]],
            [
              "status",
              "Xaaladda",
              ["", ["Open", "Furan"], ["Closed", "Xiran"]],
            ],
            [
              "session",
              "Session",
              ["", ...new Set(trades.map((t) => t.session).filter(Boolean))],
            ],
            ["before", "Dareen", ["", ...emotions]],
            [
              "result",
              "Natiijo",
              ["", ["1", "Guul"], ["-1", "Khasaare"], ["0", "Barbaro"]],
            ],
          ].map(([name, label, values]) => (
            <Field
              key={name}
              data={filters}
              set={change}
              {...{ name, label, values }}
            />
          ))}
        </div>
      )}
      <div className="trade-table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map(([key, label]) => (
                <th
                  key={key}
                  aria-sort={
                    field === key
                      ? order === 1
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                >
                  <button
                    onClick={() => {
                      setSort([key, field === key ? -order : 1]);
                      setPage(0);
                    }}
                  >
                    {label}
                    {field === key && (order === -1 ? " ↓" : " ↑")}
                  </button>
                </th>
              ))}
              <th>Ficillo</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(index * size, (index + 1) * size).map((t) => (
              <tr key={t.id} onClick={() => view(t)}>
                <td>{t.date}</td>
                <td>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      view(t);
                    }}
                  >
                    {t.title}
                  </button>
                </td>
                <td>
                  <span
                    className={
                      t.direction === "Buy" ? "badge-buy" : "badge-sell"
                    }
                  >
                    {t.direction}
                  </span>
                </td>
                <td>{t.session || "—"}</td>
                <td>{t.setup || "—"}</td>
                <td>{money(t.risk, currency)}</td>
                <td className={tone(t.r)}>{fixed(t.r)}</td>
                <td className={tone(t.net)}>
                  {t.status === "Open" ? "Furan" : money(t.net, currency, true)}
                </td>
                <td>
                  {t.before ? (
                    <span
                      className={
                        "trade-emotion " +
                        (["Deggan", "Kalsooni"].includes(t.before)
                          ? "badge-buy"
                          : "")
                      }
                    >
                      {t.before}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      edit(t);
                    }}
                  >
                    Wax ka beddel
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <div className="trade-empty">
          {trades.length
            ? "Wax natiijo ah kama soo bixin raadinta."
            : "Weli trades lama diiwaangelin muddadan."}
        </div>
      )}
      {pages > 1 && (
        <div className="trade-actions trade-pagination">
          <button
            aria-label="Bogga hore"
            disabled={!index}
            onClick={() => setPage(index - 1)}
          >
            <ChevronLeft />
          </button>
          <small>
            {index + 1} / {pages}
          </small>
          <button
            aria-label="Bogga xiga"
            disabled={index >= pages - 1}
            onClick={() => setPage(index + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  );
}
function Details({ t, currency, warnings, close, edit, remove, busy }) {
  const [confirm, setConfirm] = useState(false);
  const [photo, setPhoto] = useState("");
  const metrics = [
    ["Taariikh", t.date],
    ["Jihada", t.direction],
    ["Xaaladda", t.status],
    ["Session", t.session],
    ["Setup", t.setup],
    ["Timeframe", t.timeframe],
    ["Istaraatiijiyad", t.strategy],
    ["Gelitaanka", t.entryTime],
    ["Bixitaanka", t.exitTime],
    ["Entry", fixed(t.entry)],
    ["Stop loss", fixed(t.stop)],
    ["Take profit", fixed(t.target)],
    ["Exit", fixed(t.exit)],
    ["Lots", fixed(t.lots)],
    ["Haraaga", money(t.balance, currency)],
    ["Risk", money(t.risk, currency)],
    ["Risk %", pct(t.riskPct)],
    ["Commission", money(t.commission, currency)],
    ["Swap", money(t.swap, currency)],
    ["Natiijada guud", money(t.gross, currency)],
    ["Natiijada saafiga ah", money(t.net, currency, true)],
    ["R:R", fixed(t.rr)],
    ["R", fixed(t.r)],
    ["Dareenka kahor", t.before],
    ["Dareenka kadib", t.after],
    ["Kalsooni", t.confidence],
    ["Edbinta", pct(t.discipline)],
    ["Khaladaad", t.mistakes],
  ];
  return (
    <Modal title={t.title} close={() => (photo ? setPhoto("") : close())}>
      <section className="trade-detail">
        <div className="trade-line">
          <h2>{t.title}</h2>
          <button onClick={close} aria-label="Xir">
            <X />
          </button>
        </div>
        <div className="trade-photo-grid">
          {tradePhotos.map(([name, label]) => {
            const src = t[name];
            const description = t[name + "Description"];
            if (!src && !description) return null;
            return (
              <figure className="trade-photo-detail" key={name}>
                {src && (
                  <button
                    className="trade-thumb"
                    aria-label={"Weynee sawirka " + label}
                    onClick={() => setPhoto(src)}
                  >
                    <img src={src} alt={label} />
                  </button>
                )}
                <figcaption>
                  <b>{label}</b>
                  {description && <small>{description}</small>}
                </figcaption>
              </figure>
            );
          })}
        </div>
        <div className="trade-summary">
          {metrics.map(([label, value]) => (
            <div key={label}>
              <small>{label}</small>
              <b>{value === "" || value == null ? "—" : value}</b>
            </div>
          ))}
        </div>
        {t.notes.map(
          (note, i) =>
            note && (
              <p key={i}>
                {
                  [
                    "Sababta",
                    "Waxa saxnaa",
                    "Khaladaad",
                    "Casharka",
                    "Hagaajinta",
                  ][i]
                }{" "}
                · {note}
              </p>
            ),
        )}
        {warnings.map((w) => (
          <p className="trade-warning" key={w}>
            {w}
          </p>
        ))}
        <div className="trade-actions">
          <button onClick={edit}>Wax ka beddel</button>
          <button className="loss" onClick={() => setConfirm(true)}>
            Tirtir
          </button>
        </div>
        {confirm && (
          <div className="trade-actions">
            <span>Ma tirtiraysaa trade-kan?</span>
            <button onClick={() => setConfirm(false)}>Jooji</button>
            <button className="loss" disabled={busy} onClick={remove}>
              Haa, tirtir
            </button>
          </div>
        )}
        {photo && (
          <div className="trade-lightbox">
            <button onClick={() => setPhoto("")} aria-label="Xir sawirka">
              <X />
            </button>
            <img alt="Sawirka trade-ka" src={photo} />
          </div>
        )}
      </section>
    </Modal>
  );
}
