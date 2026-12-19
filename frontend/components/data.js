export const day = (d) =>
  new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export function fresh(kind, date) {
  return { kind, date, id: crypto.randomUUID(), body: "", title: "", days: [] };
}
export async function api(path, method = "GET", data) {
  const r = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", "x-habraac": "1" },
    body: JSON.stringify(data),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result);
  return result;
}
export function download(rows) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" }),
  );
  a.download = "habraac.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
