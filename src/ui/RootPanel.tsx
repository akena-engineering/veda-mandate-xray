import type { RootStatus } from "../core/mandate"
import { rootNote } from "../core/summary"
import type { PublishedTree } from "../data/snapshot"
import { dateTime, day, etherscanAddress, fmt, short } from "./format"

type Props = {
  published: PublishedTree[]
  roots: (RootStatus & {
    liveSince?: number
    lastPublishedAt?: number
    leftPublishedAt?: number
    changesSince?: string[]
    changedAfterSnapshot?: boolean
  })[]
  liveBlock: number | null
}

const fileName = (path: string) => path.split("/").at(-1) ?? path

export function RootPanel({ published, roots, liveBlock }: Props) {
  const note = rootNote(roots)
  return (
    <div className="roots">
      <section className="card root-card" aria-labelledby="published-h">
        <h3 id="published-h">Published in Veda-Labs/boring-vault</h3>
        {published.map((p) => (
          <div key={p.file} className="root-row">
            <span>{fileName(p.file)}</span>
            <span className="ok-mark">
              {p.rootRecomputed && p.digestsRecomputed
                ? "recomputed ✓"
                : "mismatch"}
            </span>
            <span className="root-meta">
              {fmt(p.leaves.length)} permissions · root{" "}
              <span className="mono">{short(p.root, 10, 6)}</span> · commit{" "}
              <span className="mono">{p.commit}</span>, {day(p.committedAt)}
            </span>
          </div>
        ))}
        <p className="muted">
          Every leaf digest and both Merkle roots were rebuilt from the file
          contents with the manager's own formula.
        </p>
      </section>
      <section className="card root-card" aria-labelledby="live-h">
        <h3 id="live-h">Live on the manager</h3>
        {roots.map((r) => (
          <div key={r.strategist} className="root-row">
            <a
              className="mono"
              href={etherscanAddress(r.strategist)}
              target="_blank"
              rel="noreferrer"
            >
              Strategist {short(r.strategist)}
            </a>
            <span
              className={`tag ${r.status === "published" ? "st-exact" : r.status === "not-published" ? "st-stale-decoder" : "st-indirect"}`}
            >
              {r.status === "published"
                ? "Matches a public file"
                : r.status === "not-published"
                  ? "Not in a public file yet"
                  : "No permissions"}
            </span>
            <span className="root-meta">
              root <span className="mono">{short(r.liveRoot, 10, 6)}</span>
              {r.file && ` = ${fileName(r.file)}`}
              {r.changedAfterSnapshot && " · changed since the snapshot"}
              {r.liveSince && ` · live since ${dateTime(r.liveSince)} UTC`}
              {r.status === "not-published" &&
                r.leftPublishedAt &&
                ` · on a published root until ${dateTime(r.leftPublishedAt)} UTC`}
            </span>
          </div>
        ))}
        {liveBlock && <p className="muted">Read at block {fmt(liveBlock)}.</p>}
        {note && <p className="note">{note}</p>}
      </section>
    </div>
  )
}
