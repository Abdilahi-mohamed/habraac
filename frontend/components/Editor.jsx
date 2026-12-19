import { Fields } from "./Extras";
import { useState } from "react";
import { Camera, X } from "lucide-react";
export function Avatar({ profile }) {
  return profile?.photo ? (
    <img className="avatar" alt="Profile" src={profile.photo} />
  ) : (
    <span className="avatar">{profile?.title?.[0]?.toUpperCase() || "H"}</span>
  );
}
export default function Editor({ row, close, save, error, busy: pending }) {
  const [draft, set] = useState(row),
    [processing, busy] = useState(false);
  const profile = row.kind === "Profile";
  async function upload(file) {
    if (!file) return;
    busy(true);
    try {
      if (
        file.size > 8000000 ||
        !["image/png", "image/jpeg", "image/webp"].includes(file.type)
      )
        throw Error();
      const img = await createImageBitmap(file),
        size = Math.min(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = c.height = 300;
      c.getContext("2d").drawImage(
        img,
        (img.width - size) / 2,
        (img.height - size) / 2,
        size,
        size,
        0,
        0,
        300,
        300,
      );
      img.close();
      set((old) => ({ ...old, photo: c.toDataURL("image/jpeg", 0.85) }));
    } catch {
      alert("Choose a JPG, PNG or WebP under 8 MB.");
    } finally {
      busy(false);
    }
  }
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(draft);
        }}
      >
        <div className="line">
          <h2>{row.kind}</h2>
          <button type="button" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {profile && (
          <>
            <Avatar profile={draft} />
            <label>
              <Camera /> Profile picture
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => upload(e.target.files[0])}
              />
            </label>
            {draft.photo && (
              <button
                type="button"
                onClick={() => set({ ...draft, photo: undefined })}
              >
                Remove photo
              </button>
            )}
          </>
        )}
        <label>
          {profile ? "Display name" : "Title"}
          <input
            required
            maxLength={150}
            value={draft.title}
            onChange={(e) => set({ ...draft, title: e.target.value })}
          />
        </label>
        {!profile && (
          <>
            <label>
              {row.kind === "Habits" ? "Starts on" : "Date"}
              <input
                required
                type="date"
                value={draft.date}
                onChange={(e) => set({ ...draft, date: e.target.value })}
              />
            </label>
            <Fields draft={draft} set={set} />{" "}
            <label>
              Details
              <textarea
                maxLength={50000}
                rows={6}
                placeholder={
                  row.kind === "Reviews"
                    ? "What worked? What will you change?"
                    : "Write here…"
                }
                value={draft.body}
                onChange={(e) => set({ ...draft, body: e.target.value })}
              />
            </label>
          </>
        )}
        {error}
        <button disabled={processing || pending} className="primary">
          Save
        </button>
      </form>
    </dialog>
  );
}
