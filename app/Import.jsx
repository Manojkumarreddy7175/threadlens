import { useState } from "react";
import { findings, example } from "./findings";

export async function post(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data)
    throw Error(
      data?.error || "Request failed (" + res.status + "). Please retry.",
    );
  return data;
}

export default function Import({ dialog }) {
  const [mode, setMode] = useState(0);
  const [draft, setDraft] = useState(["", ""]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState({
    rows: findings(example),
    label: "EXAMPLE",
  });
  async function analyze(event) {
    event.preventDefault();
    setBusy(true);
    try {
      let lines = draft[mode]
        .split(/\r?\n/)
        .map((v) => v.trim())
        .filter(Boolean);
      if (!lines.length) throw Error("Enter at least one comment or link.");
      let note = "";
      if (mode) {
        if (lines.length > 4)
          throw Error("Use up to four post links per analysis.");
        setStatus("Reading public comments…");
        const results = await Promise.allSettled(
          lines.map((url) => post("/comments", { url })),
        );
        lines = results.flatMap((r) =>
          r.status === "fulfilled" ? r.value : [],
        );
        note = results
          .filter((r) => r.status === "rejected")
          .map((r) => r.reason.message)
          .join(" ");
        if (!lines.length)
          throw Error(note || "No public comments were returned.");
      }
      setOutput({ rows: findings(lines), label: lines.length + " COMMENTS" });
      setStatus(note || "Analysis complete.");
    } catch (e) {
      setStatus(e.message);
      setOutput(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog id="import" ref={dialog} aria-labelledby="importTitle">
      <div className="bar">
        <h2 id="importTitle">Analyze comments</h2>
        <button
          className="close"
          aria-label="Close analysis"
          onClick={() => dialog.current.close()}
        >
          ×
        </button>
      </div>
      <form onSubmit={analyze}>
        <div className="tabs">
          {["Paste text", "Post links"].map((name, i) => (
            <button
              type="button"
              key={name}
              disabled={busy}
              aria-pressed={mode === i}
              onClick={() => {
                setMode(i);
                setStatus("");
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <label htmlFor="source">
          {mode ? "Public post links · up to 4" : "Comments"}
        </label>
        <textarea
          id="source"
          required
          maxLength={50000}
          placeholder={
            mode
              ? "One public post URL per line"
              : "Paste one comment per line…"
          }
          value={draft[mode]}
          onChange={(e) =>
            setDraft(draft.map((v, i) => (i === mode ? e.target.value : v)))
          }
        />
        <button className="primary" disabled={busy}>
          Analyze comments
        </button>
        <p id="status" role="status">
          {status}
        </p>
      </form>
      {output && (
        <>
          <div className="bar">
            <h3>Findings</h3>
            <small>{output.label}</small>
          </div>
          <div id="cards">
            {output.rows.length
              ? output.rows.map((r) => (
                  <article key={r.title}>
                    <em>{r.type}</em>
                    <strong>{r.title}</strong>
                    {r.quotes.map((q) => (
                      <blockquote key={q}>{q}</blockquote>
                    ))}
                  </article>
                ))
              : "No clear requests found. Try comments containing questions or product needs."}
          </div>
        </>
      )}
    </dialog>
  );
}
