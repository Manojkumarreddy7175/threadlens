"use client";

import { markets, marketCode } from "../regions.mjs";
const identity = (item) => JSON.stringify([item.title, item.data.region]);
import { useEffect, useState, useRef } from "react";
import { drawLens } from "./art";
import { examples } from "./examples.mjs";
import Import, { post } from "./Import";
import Report from "./Report";

const storageKey = "threadlens.saved.v1";
function readLibrary() {
  try {
    const items = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return items.filter(
      (item) =>
        typeof item?.title === "string" &&
        Array.isArray(item.data?.picks) &&
        Array.isArray(item.data?.sources),
    );
  } catch {
    return [];
  }
}

function Theme() {
  const [value, setValue] = useState("system");
  function apply(mode) {
    const next = ["dark", "light"].includes(mode) ? mode : "system";
    document.documentElement.dataset.theme = next;
    setValue(next);
  }
  useEffect(() => {
    apply(document.documentElement.dataset.theme);
    const sync = (e) => {
      if (e.key === "threadlens.theme" || e.key === null) apply(e.newValue);
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return (
    <label className="theme">
      <span aria-hidden="true">
        {value === "dark" ? "☾" : value === "light" ? "☀" : "◐"}
      </span>
      <select
        aria-label="Color theme"
        value={value}
        onChange={(e) => {
          apply(e.target.value);
          try {
            localStorage.setItem("threadlens.theme", e.target.value);
          } catch {}
        }}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}

export default function Home() {
  const art = useRef(null),
    input = useRef(null),
    library = useRef(null),
    imports = useRef(null);
  const [region, setRegion] = useState("IN");
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    drawLens(art.current);
    try {
      setRegion(marketCode(localStorage.getItem("threadlens.region")) || "IN");
    } catch {}
    const sync = () => setSaved(readLibrary());
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    if (result) document.getElementById("report")?.focus();
  }, [result]);
  function write(items) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
      setSaved(items);
      setError("");
      return true;
    } catch {
      setError(
        "Unable to update reports. Check browser storage permissions and space.",
      );
      return false;
    }
  }
  function save() {
    const others = readLibrary().filter(
      (item) => identity(item) !== identity(result),
    );
    if (write([{ ...result, savedAt: Date.now() }, ...others]))
      setStatus("Saved to this browser.");
  }
  async function submit(e) {
    e.preventDefault();
    const title = question.trim();
    if (title.length < 5) return setStatus("Enter at least five characters.");
    setBusy(true);
    setResult(null);
    setError("");
    setStatus(
      "Reading public discussions and checking quotes. This may take a few minutes…",
    );
    try {
      const data = await post("/research", { question: title, region });
      setResult({ title, data: { ...data, region } });
      setStatus("Research complete.");
    } catch (e) {
      setStatus(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header>
        <a className="brand" href="#ask">
          <span className="logo" aria-hidden="true" />
          Threadlens
        </a>
        <Theme />
        <nav aria-label="Research tools">
          <button id="importButton" onClick={() => imports.current.showModal()}>
            Analyze comments
          </button>
          <button id="savedButton" onClick={() => library.current.showModal()}>
            <span className="bookmark" aria-hidden="true" />
            Saved <span id="total">{saved.length}</span>
          </button>
        </nav>
      </header>
      <main>
        <section id="ask">
          <div className="intro">
            <div>
              <h1>
                What’s <i>worth</i>
                <br />
                buying?
              </h1>
              <p>
                Ask a question. Get a shortlist with the praise, complaints and
                original comments behind each pick.
              </p>
            </div>
            <canvas ref={art} width="780" height="550" aria-hidden="true" />
          </div>
          <form id="research" onSubmit={submit}>
            <label className="sr" htmlFor="question">
              Your shopping question
            </label>
            <textarea
              ref={input}
              id="question"
              required
              minLength={5}
              maxLength={400}
              placeholder={
                region === "IN"
                  ? "Which phone under ₹50,000 takes the best photos?"
                  : "Which phone takes the best photos for my budget?"
              }
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <div className="actions">
              <label className="market">
                Region
                <select
                  value={region}
                  disabled={busy}
                  onChange={(e) => {
                    setRegion(e.target.value);
                    try {
                      localStorage.setItem("threadlens.region", e.target.value);
                    } catch {}
                  }}
                >
                  {Object.entries(markets).map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="sources">
                <span className="yt" aria-hidden="true" />
                YouTube
                <span className="dot" />
                Reddit
                <span className="dot" />
                Hacker News
              </div>
              <button className="primary" id="go" disabled={busy}>
                <span className="lens" aria-hidden="true" />
                {busy ? "Researching…" : "Research"}
              </button>
            </div>
          </form>
          <div className="examples">
            <span>Try asking</span>
            {examples.map(([label, prompt]) => (
              <button
                key={label}
                onClick={() => {
                  setQuestion(
                    region === "IN"
                      ? prompt
                      : prompt.replace(" under ₹50,000", ""),
                  );
                  input.current.focus();
                }}
              >
                {region === "IN" ? label : label.replace(" under ₹50,000", "")}
              </button>
            ))}
          </div>
          <p id="progress" role="status">
            {status}
          </p>
          {error && <p role="alert">{error}</p>}
          {result && (
            <Report
              key={identity(result)}
              item={result}
              save={save}
              saved={saved.some((s) => identity(s) === identity(result))}
            />
          )}
        </section>
      </main>
      <footer>
        <span>Threadlens</span>
        <span>
          © 2026 · Built and owned by <b>Manoj Kumar Reddy</b>
        </span>
      </footer>
      <dialog id="library" ref={library} aria-labelledby="libraryTitle">
        <div className="bar">
          <h2 id="libraryTitle">Saved reports</h2>
          <button
            className="close"
            aria-label="Close saved reports"
            onClick={() => library.current.close()}
          >
            ×
          </button>
        </div>
        <p>Saved in this browser on this device.</p>
        {error && <p role="alert">{error}</p>}
        {!saved.length && (
          <p>Choose “Save report” after a search to keep your findings here.</p>
        )}
        {saved.map((item) => (
          <div className="savedRow" key={identity(item)}>
            <button
              disabled={busy}
              onClick={() => {
                library.current.close();
                setQuestion(item.title);
                if (marketCode(item.data.region)) setRegion(item.data.region);
                setResult({ ...item });
                setStatus(
                  "Viewing a saved report from " +
                    new Date(item.savedAt).toLocaleString() +
                    ".",
                );
              }}
            >
              {item.title}
              <span>
                {markets[item.data.region] && markets[item.data.region] + " · "}
                {new Date(item.savedAt).toLocaleDateString()} ·{" "}
                {item.data.count} comments
              </span>
            </button>
            <button
              aria-label={"Remove " + item.title}
              onClick={() =>
                write(
                  readLibrary().filter((s) => identity(s) !== identity(item)),
                )
              }
            >
              Remove
            </button>
          </div>
        ))}
      </dialog>
      <Import dialog={imports} />
    </>
  );
}
