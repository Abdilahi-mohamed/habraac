import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  checklist,
  emotions,
  fixed,
  measures,
  money,
  pct,
} from "./trading-data";

export const tradePhotos = [
  ["beforePhoto", "Daily (1D)"],
  ["beforeFourHourPhoto", "4 Hour (4H)"],
  ["beforeFiveMinutePhoto", "5 Minute (5m)"],
  ["afterPhoto", "Kadib trade-ka"],
];

export function Modal({ children, close, title }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="trade-modal"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {children}
    </dialog>
  );
}

export function Field({
  name,
  label,
  values,
  type = "text",
  data,
  set,
  ...props
}) {
  const value = data[name] ?? "";
  const change = (e) =>
    set({
      ...data,
      [name]:
        type === "number"
          ? e.target.value === ""
            ? undefined
            : e.target.valueAsNumber
          : e.target.value,
    });
  return (
    <label>
      {label}
      {values ? (
        <select value={value} onChange={change} {...props}>
          {values.map((opt) => {
            const [key, title] = Array.isArray(opt)
              ? opt
              : [opt, opt || "Dooro"];
            return (
              <option key={key} value={key}>
                {title}
              </option>
            );
          })}
        </select>
      ) : type === "textarea" ? (
        <textarea value={value} onChange={change} {...props} />
      ) : (
        <input type={type} value={value} onChange={change} {...props} />
      )}
    </label>
  );
}

const prices = [
  ["entry", "Qiimaha gelitaanka"],
  ["stop", "Stop loss"],
  ["target", "Take profit"],
  ["exit", "Qiimaha bixitaanka"],
  ["lots", "Lot size"],
  ["balance", "Haraaga akoonka"],
  ["risk", "Risk-ga bilowga"],
  ["commission", "Commission"],
  ["swap", "Swap (+ kharash, − credit)"],
  ["gross", "Natiijada guud"],
  ["net", "Natiijada saafiga ah ee broker-ka"],
  ["realized", "R dhabta ah"],
];
const noteLabels = [
  "Maxaan u galay?",
  "Maxaan saxay?",
  "Khaladaadkee dhacay?",
  "Maxaan bartay?",
  "Maxaan hagaajinayaa?",
];

async function encodePhoto(file) {
  if (
    !file ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 12_000_000
  )
    throw Error("Dooro PNG, JPEG ama WebP ka yar 12 MB.");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.82, 0.65, 0.45, 0.25, 0.12]) {
    const image = canvas.toDataURL("image/jpeg", quality);
    if (image.length <= 180000) return image;
  }
  throw Error("Sawirku aad buu u weyn yahay.");
}

export default function TradeEditor({
  row,
  accounts,
  busy,
  close,
  onSaved,
  save,
  warnings,
  saveError,
}) {
  const [base, setBase] = useState(row);
  const [data, set] = useState(row.trading);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, show] = useState("");
  const title = row.title ? "Wax ka beddel trade" : "Diiwaangeli trade";
  const metrics = measures(data);
  const currency = accounts.find((a) => a.id === data.account)?.currency;
  const field = (name, label, props) => (
    <Field key={name} {...{ name, label, data, set, ...props }} />
  );
  async function pasteFromClipboard(name) {
    let file;
    try {
      const entries = await navigator.clipboard.read();
      for (const item of entries) {
        const type = item.types.find((value) => value.startsWith("image/"));
        if (type) {
          file = await item.getType(type);
          break;
        }
      }
    } catch {
      setError("Meeshan ka riix Ctrl+V (ama ⌘V) si aad sawirka u soo dhejiso.");
      return;
    }
    if (!file) {
      setError("Clipboard-ka sawir kuma jiro. Marka hore koobi garee sawirka.");
      return;
    }
    await upload(name, file);
  }

  async function upload(name, file) {
    if (!file || loading) return;
    setLoading(true);
    setError("");
    try {
      const image = await encodePhoto(file);
      set((current) => ({ ...current, [name]: image }));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <Modal close={() => (preview ? show("") : close())} title={title}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (loading || busy) return;
          const trade = {
            ...base,
            title: base.title.trim().toUpperCase(),
            trading: data,
          };
          save(trade, false, () => onSaved(trade));
        }}
      >
        <div className="trade-line">
          <h2>{title}</h2>
          <button type="button" onClick={close} aria-label="Xir">
            <X />
          </button>
        </div>
        <fieldset>
          <legend>Macluumaadka trade-ka</legend>
          <div className="trade-fields">
            {field("account", "Akoonka", {
              values: accounts.map((a) => [a.id, a.title + " · " + a.currency]),
            })}
            <Field
              name="date"
              label="Taariikh"
              type="date"
              data={base}
              set={setBase}
              required
            />
            <Field
              name="title"
              label="Suuqa"
              data={base}
              set={setBase}
              maxLength={150}
              required
            />
            {field("direction", "Jihada", { values: ["Buy", "Sell"] })}
            {field("status", "Xaaladda", {
              values: [
                ["Closed", "Xiran"],
                ["Open", "Furan"],
              ],
            })}
            {field("entryTime", "Waqtiga gelitaanka", { type: "time" })}
            {field("exitTime", "Waqtiga bixitaanka", { type: "time" })}
            {[
              ["session", "Session"],
              ["timeframe", "Timeframe"],
              ["strategy", "Istaraatiijiyad"],
              ["setup", "Setup"],
            ].map(([key, label]) => field(key, label, { maxLength: 150 }))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Tirooyinka</legend>
          <div className="trade-fields">
            {prices.map(([key, label], index) =>
              field(key, label, {
                type: "number",
                step: "any",
                min: index < 8 ? 0 : undefined,
                max: 1e12,
              }),
            )}
          </div>
          <p>
            Risk {pct(metrics.riskPct)} · R:R {fixed(metrics.rr)} · Natiijo{" "}
            {money(metrics.net, currency)} · R {fixed(metrics.r)}
          </p>
        </fieldset>
        <fieldset>
          <legend>Dareenka iyo edbinta</legend>
          <div className="trade-fields">
            {field("before", "Dareenka kahor", { values: ["", ...emotions] })}
            {field("after", "Dareenka kadib", { values: ["", ...emotions] })}
            {field("confidence", "Kalsooni (1–10)", {
              type: "number",
              min: 1,
              max: 10,
            })}
            {field("mistakes", "Khaladaad (kala saar hakad)", {
              maxLength: 150,
            })}
          </div>
          <div className="trade-checks">
            {checklist.map((label, i) => (
              <label key={label}>
                <input
                  type="checkbox"
                  checked={data.checklist[i]}
                  onChange={(e) =>
                    set({
                      ...data,
                      checklist: data.checklist.map((v, j) =>
                        j === i ? e.target.checked : v,
                      ),
                    })
                  }
                />
                {label}
              </label>
            ))}
          </div>
          <small>Edbinta {pct(metrics.discipline)}</small>
        </fieldset>
        <fieldset>
          <legend>Sawirrada trade-ka</legend>
          <p>
            Saddexda sawir ee hore waxay muujiyaan Daily, 4 Hour iyo 5 Minute.
            Sawirka kadib ku dar marka trade-ku xirmo. Dooro meesha sawirka,
            kadib riix Ctrl+V ama ⌘V.
          </p>
          <div className="trade-photo-grid">
            {tradePhotos.map(([name, label]) => {
              const description = name + "Description";
              const blocked = name === "afterPhoto" && data.status === "Open";
              return (
                <div
                  key={name}
                  className="trade-upload"
                  onPaste={(e) => {
                    const image = Array.from(e.clipboardData.files).find(
                      (file) => file.type.startsWith("image/"),
                    );
                    if (!image) return;
                    e.preventDefault();
                    if (!blocked) upload(name, image);
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!blocked) upload(name, e.dataTransfer.files[0]);
                  }}
                >
                  <label>
                    {label}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={blocked || loading}
                      onChange={(e) => {
                        const input = e.currentTarget;
                        upload(name, input.files[0]);
                        input.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="trade-paste"
                    aria-label={"Ka soo dheji sawirka " + label}
                    disabled={blocked || loading}
                    onClick={() => pasteFromClipboard(name)}
                  >
                    Ka soo dheji sawir <kbd>Ctrl+V</kbd>
                  </button>
                  {data[name] && (
                    <div className="trade-photo-preview">
                      <button
                        type="button"
                        aria-label={"Weynee sawirka " + label}
                        onClick={() => show(data[name])}
                      >
                        <img src={data[name]} alt={label} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          set((current) => ({
                            ...current,
                            [name]: undefined,
                            [description]: undefined,
                          }))
                        }
                      >
                        Ka saar
                      </button>
                    </div>
                  )}
                  <label>
                    Sharaxaad · {label}
                    <textarea
                      rows={2}
                      maxLength={300}
                      value={data[description] ?? ""}
                      disabled={blocked}
                      onChange={(e) => {
                        const value = e.target.value;
                        set((current) => ({
                          ...current,
                          [description]: value,
                        }));
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend>Qoraallo</legend>
          <div className="trade-fields">
            {noteLabels.map((label, i) => (
              <Field
                key={label}
                name={i}
                label={label}
                type="textarea"
                maxLength={4000}
                data={data.notes}
                set={(values) =>
                  set({ ...data, notes: data.notes.map((_, j) => values[j]) })
                }
              />
            ))}
          </div>
        </fieldset>
        {warnings({
          ...data,
          ...metrics,
          date: base.date,
          title: base.title,
          id: base.id,
        }).map((w) => (
          <div className="trade-warning" key={w}>
            {w}
          </div>
        ))}
        {(error || saveError) && <div role="alert">{error || saveError}</div>}
        <div className="trade-actions">
          <button type="button" onClick={close}>
            Jooji
          </button>
          <button className="primary" disabled={busy || loading}>
            Kaydi trade
          </button>
        </div>
      </form>
      {preview && (
        <div className="trade-lightbox">
          <button onClick={() => show("")} aria-label="Xir sawirka">
            <X />
          </button>
          <img alt="Sawirka trade-ka" src={preview} />
        </div>
      )}
    </Modal>
  );
}
