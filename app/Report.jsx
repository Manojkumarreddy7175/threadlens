import { markets } from "../regions.mjs";
function Source({ item }) {
  if (!/^https?:\/\//i.test(item.url)) return item.title || item.network;
  return (
    <a href={item.url} target="_blank" rel="noreferrer">
      {item.title || "Open discussion"}
    </a>
  );
}

function Quotes({ items }) {
  return items.map((item, i) => (
    <div key={i}>
      <blockquote>{item.quote}</blockquote>
      <Source item={item} />
    </div>
  ));
}

export default function Report({ item, save, saved }) {
  const { title, data } = item;
  const { picks, sources, warnings = [], tips = [], usage } = data;
  const networks = {
    youtube: "YouTube",
    reddit: "Reddit",
    hackernews: "Hacker News",
  };
  return (
    <section id="report" tabIndex={-1} aria-label="Research report">
      <div className="bar">
        <h3>Community findings</h3>
        <button className="save" onClick={save}>
          {saved ? "Update saved report" : "Save report"}
        </button>
      </div>
      <h2>{title}</h2>
      {data.region && (
        <p className="flag">
          Search market · {markets[data.region]} · Commenter locations are
          unverified.
        </p>
      )}
      <p className="flag">
        {data.count} distinct comments across{" "}
        {sources.filter((s) => s.count).length} discussions · {data.query}
      </p>
      {Object.entries(networks).map(([id, name]) => {
        const rows = sources.filter((s) => s.network === id);
        if (!rows.length && !warnings.some((w) => w.startsWith(name)))
          return null;
        return (
          <p className="flag" key={id}>
            {name} · {rows.reduce((n, s) => n + s.count, 0)} comments
          </p>
        );
      })}
      {picks.map((pick, i) => (
        <article key={i}>
          <em>
            {pick.support === 1
              ? "Single positive mention"
              : i
                ? "Also worth comparing"
                : data.cap && pick.cost !== "Within budget in comments"
                  ? "Leading candidate · check the price"
                  : "Leading recommendation"}
          </em>
          <strong>{pick.name}</strong>
          <p>{pick.summary}</p>
          <p className="flag">
            {pick.support} supportive · {pick.concerns} critical · {pick.cost}{" "}
            {pick.price
              ? "(reported ₹" + pick.price.toLocaleString("en-IN") + ")"
              : ""}
          </p>
          <details>
            <summary>Read supporting comments</summary>
            <Quotes items={pick.evidence} />
          </details>
        </article>
      ))}
      {!picks.length && (
        <p>
          The sampled comments don’t support a clear pick. Try narrowing the
          question to a product family or a feature.
        </p>
      )}
      {!!tips.length && (
        <>
          <h4>Relevant comments</h4>
          <Quotes items={tips} />
        </>
      )}
      {!!data.cap && (
        <p className="flag">
          Budget checks use prices quoted by commenters. Confirm today’s price
          before buying.
        </p>
      )}
      <details>
        <summary>Discussions searched</summary>
        {sources.map((s, i) => (
          <p key={i}>
            <Source item={s} /> · {s.count} comments
          </p>
        ))}
      </details>
      {!!data.trace?.length && (
        <details>
          <summary>Agent steps ({data.mode})</summary>
          {data.trace.map((step, i) => (
            <p key={i}>{step}</p>
          ))}
          {!!usage?.llm_calls && (
            <p className="flag">
              {usage.llm_calls} model calls · {usage.prompt_tokens} tokens in /{" "}
              {usage.completion_tokens} out{" "}
              {usage.cost_usd != null && "· estimated cost $" + usage.cost_usd}
            </p>
          )}
        </details>
      )}
      {warnings.map((w, i) => (
        <p key={i} className="flag">
          {w}
        </p>
      ))}
      {data.cached && (
        <p className="flag">
          Cached on {new Date(data.cached_at).toLocaleDateString()}
        </p>
      )}
    </section>
  );
}
