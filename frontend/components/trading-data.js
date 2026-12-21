export const emotions = [
  "Deggan",
  "Kalsooni",
  "Cabsi",
  "FOMO",
  "Damac",
  "Xanaaq",
  "Walbahaar",
];
export const checklist = [
  "Qorshaha ma raacay?",
  "Setup-ku ma saxnaa?",
  "Risk-ga ma xaddiday?",
  "Xaqiijin ma sugay?",
  "Go’aan dareen ku dhisan ma ka fogaaday?",
  "Stop loss ma ilaaliyey?",
];
export const sum = (items) => items.reduce((a, b) => a + b, 0);
export const mean = (items) =>
  items.length ? sum(items) / items.length : null;
export const pct = (n) => (n == null ? "—" : Math.round(n * 100) + "%");
export const fixed = (n) => (n == null ? "—" : Number(n.toFixed(2)).toString());
export const money = (n, currency = "USD", signed = false) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("en", {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
        signDisplay: signed ? "exceptZero" : "auto",
      }).format(n);
export const tone = (n) => (n > 0 ? "profit" : n < 0 ? "loss" : "");
export const tags = (s) =>
  s
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
export function measures(t) {
  const net =
    t.status === "Closed"
      ? (t.net ??
        (t.gross == null
          ? null
          : t.gross - (t.commission ?? 0) - (t.swap ?? 0)))
      : null;
  const r =
    t.status === "Closed"
      ? (t.realized ?? (net != null && t.risk > 0 ? net / t.risk : null))
      : null;
  const stop =
    t.entry == null || t.stop == null
      ? 0
      : (t.entry - t.stop) * (t.direction === "Buy" ? 1 : -1);
  const reward =
    t.entry == null || t.target == null
      ? null
      : (t.target - t.entry) * (t.direction === "Buy" ? 1 : -1);
  return {
    net,
    r,
    riskPct: t.balance > 0 && t.risk != null ? t.risk / t.balance : null,
    rr: stop > 0 && reward >= 0 && reward != null ? reward / stop : null,
    discipline: mean(t.checklist.map(Number)),
  };
}
export function stats(trades) {
  const closed = trades.filter((t) => t.status === "Closed");
  const realized = closed
    .filter((t) => t.net != null)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.entryTime.localeCompare(b.entryTime),
    );
  const wins = realized.filter((t) => t.net > 0);
  const losses = realized.filter((t) => t.net < 0);
  const flat = realized.length - wins.length - losses.length;
  const values = realized.map((t) => t.net);
  const rValues = closed.map((t) => t.r).filter((v) => v != null);
  const lossTotal = sum(losses.map((t) => t.net));
  let balance = 0,
    peak = 0,
    drawdown = 0,
    winRun = 0,
    lossRun = 0,
    winMax = 0,
    lossMax = 0;
  const curve = realized.map((t) => {
    balance += t.net;
    peak = Math.max(peak, balance);
    drawdown = Math.max(drawdown, peak - balance);
    winRun = t.net > 0 ? winRun + 1 : 0;
    lossRun = t.net < 0 ? lossRun + 1 : 0;
    winMax = Math.max(winMax, winRun);
    lossMax = Math.max(lossMax, lossRun);
    return { date: t.date, value: balance };
  });
  return {
    net: sum(values),
    win: realized.length ? wins.length / realized.length : null,
    wins: wins.length,
    losses: losses.length,
    flat,
    averageR: mean(rValues),
    totalR: sum(rValues),
    curve,
    profitFactor: lossTotal
      ? sum(wins.map((t) => t.net)) / -lossTotal
      : wins.length
        ? Infinity
        : null,
    averageWin: mean(wins.map((t) => t.net)),
    averageLoss: mean(losses.map((t) => t.net)),
    drawdown,
    expectancy: mean(values),
    best: values.length ? Math.max(...values) : null,
    worst: values.length ? Math.min(...values) : null,
    winMax,
    lossMax,
    discipline: mean(trades.map((t) => t.discipline)),
    adherence: mean(trades.map((t) => Number(t.checklist[0]))),
  };
}
export function groups(trades, field) {
  const grouped = Map.groupBy(
    trades,
    typeof field === "function" ? field : (t) => t[field] || "—",
  );
  return [...grouped].map(([label, items]) => ({
    label,
    count: items.length,
    net: stats(items).net,
  }));
}
export function weekStart(date) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function exportFile(name, content, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: name,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csv(trades, currency) {
  const fields = [
    "date",
    "title",
    "direction",
    "status",
    "session",
    "setup",
    "risk",
    "r",
    "net",
    "before",
  ];
  const quote = (v) => {
    const s = String(v ?? "");
    return (
      '"' +
      (typeof v === "string" && /^[\s]*[=+@\-\t\r\n]/.test(s) ? "'" : "") +
      s.replaceAll('"', '""') +
      '"'
    );
  };
  exportFile(
    "habraac-trades.csv",
    [
      fields.join(",") + ",currency",
      ...trades.map((t) =>
        [...fields.map((field) => t[field]), currency].map(quote).join(","),
      ),
    ].join("\r\n"),
    "text/csv",
  );
}
