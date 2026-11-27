import { useMemo, useState } from "react"
import { protocolName } from "../core/protocols"
import type { activitySummary } from "../core/summary"
import type { ManageCall, Uninspected } from "../data/snapshot"
import { Breakdown } from "./Breakdown"
import {
  ago,
  dateTime,
  etherscanTx,
  fmt,
  STATUS_LABEL,
  short,
  verdictParts,
} from "./format"

type Props = {
  calls: ManageCall[]
  uninspected: Uninspected[]
  summary: ReturnType<typeof activitySummary>
  days: number
  // Function names by selector, from the published signatures.
  names: Map<string, string>
}

const PAGE = 8

const name = (a: string) => protocolName(a) ?? short(a)

const describe = (c: ManageCall, names: Map<string, string>) =>
  c.match?.description ??
  `${names.get(c.selector) ?? c.selector} on ${name(c.target)}`

const note = (c: ManageCall) => {
  if (c.status === "stale-decoder") {
    return `This action is published with a different decoder; this call used ${short(c.decoder)}`
  }
  if (c.status === "unknown") return "No published permission matches this call"
  if (c.status === "not-verifiable") return "The decoder couldn't be queried"
  return null
}

type Group = {
  tx: string
  at: number
  block: number
  txIndex: number
  calls: ManageCall[]
  hidden: Uninspected[]
}

export function Activity({ calls, uninspected, summary, days, names }: Props) {
  const [limit, setLimit] = useState(PAGE)

  // One group per transaction, newest first.
  const groups = useMemo(() => {
    const by = new Map<string, Group>()
    const get = (x: {
      tx: string
      at: number
      block: number
      txIndex: number
    }) => {
      let g = by.get(x.tx)
      if (!g) {
        g = { ...x, calls: [], hidden: [] }
        by.set(x.tx, g)
      }
      return g
    }
    for (const c of calls) get(c).calls.push(c)
    for (const u of uninspected) get(u).hidden.push(u)
    return [...by.values()].sort(
      (a, b) => b.block - a.block || b.txIndex - a.txIndex,
    )
  }, [calls, uninspected])

  return (
    <div className="activity">
      <div className="card verdict">
        <p className="verdict-big">
          {fmt(summary.exact)}
          <small> of {fmt(summary.checkable)} checked actions</small>
        </p>
        <p className="muted">
          matched a published permission exactly in the last {days} days. In
          all, {fmt(summary.actions)} actions ran in {fmt(summary.transactions)}{" "}
          transactions.
        </p>
        <Breakdown parts={verdictParts(summary)} />
        {summary.uninspected > 0 && (
          <p className="muted small">
            Actions not in the transaction input ran through another contract or
            a nested call. They are counted from the manager's events but can't
            be checked without tracing.
          </p>
        )}
      </div>
      <div className="card feed">
        {groups.slice(0, limit).map((g) => (
          <article key={g.tx} className="tx">
            <header className="tx-head">
              <span title={`${dateTime(g.at)} UTC`}>{ago(g.at)}</span>
              <a
                href={etherscanTx(g.tx)}
                target="_blank"
                rel="noreferrer"
                className="mono"
              >
                {short(g.tx, 10, 6)} ↗
              </a>
            </header>
            {g.calls.map((c) => (
              <div key={c.index} className="call">
                <span className={`tag st-${c.status}`}>
                  {STATUS_LABEL[c.status]}
                </span>
                <span className="call-desc">
                  {describe(c, names)}
                  {note(c) && <span className="call-note">{note(c)}</span>}
                </span>
              </div>
            ))}
            {g.hidden.map((u) => (
              <div key={u.reason} className="call">
                <span className="tag st-uninspected">Not in the input</span>
                <span className="call-desc">
                  {u.reason === "indirect"
                    ? `${fmt(u.actions)} actions through ${name(u.via)}`
                    : `${fmt(u.actions)} more actions in a nested call`}
                  <span className="call-note">
                    Counted from the manager's events; the calls themselves
                    aren't in the transaction input
                  </span>
                </span>
              </div>
            ))}
          </article>
        ))}
        {groups.length > limit && (
          <button
            type="button"
            className="feed-more"
            onClick={() => setLimit(limit + PAGE * 2)}
          >
            Show more transactions ({fmt(groups.length - limit)} left)
          </button>
        )}
      </div>
    </div>
  )
}
