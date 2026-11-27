import { useMemo, useState } from "react"
import {
  counterparty,
  RISK_CLASSES,
  type RiskClass,
  riskOf,
} from "../core/mandate"
import { etherscanAddress, fmt, RISK_LABEL, short } from "./format"
import type { Tile } from "./tiles"

type Props = {
  tile: Tile
  risk: RiskClass | null
  // Label each row with its counterparty (the cross-counterparty view).
  showCounterparty?: boolean
}

// Long lists render in pages; 3 000 rows at once would make the panel slow.
const PAGE = 60

export function GroupPanel({ tile, risk, showCounterparty = false }: Props) {
  const [query, setQuery] = useState("")
  const [limit, setLimit] = useState(PAGE)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return tile.leaves
      .map((l) => ({ l, r: riskOf(l) }))
      .filter(({ r }) => !risk || r === risk)
      .filter(
        ({ l }) =>
          !q ||
          l.description.toLowerCase().includes(q) ||
          l.signature.toLowerCase().includes(q),
      )
  }, [tile, risk, query])

  return (
    <aside className="card panel" aria-label={`Permissions for ${tile.name}`}>
      <div className="panel-head">
        <div>
          <h3>{tile.name}</h3>
          <p className="panel-sub">
            {fmt(tile.total)} permissions
            {tile.sendsValue > 0 && ` · ${fmt(tile.sendsValue)} can send ETH`}
            {!tile.isRest && !showCounterparty && tile.addresses[0] && (
              <>
                {" · "}
                <a
                  className="mono"
                  href={etherscanAddress(tile.addresses[0])}
                  target="_blank"
                  rel="noreferrer"
                >
                  {short(tile.addresses[0])}
                </a>
                {tile.addresses.length > 1 && ` +${tile.addresses.length - 1}`}
              </>
            )}
          </p>
        </div>
        <div className="bars" aria-hidden="true">
          {RISK_CLASSES.filter((c) => tile.counts[c] > 0).map((c) => (
            <span
              key={c}
              className={`risk-${c}`}
              style={{ flexGrow: tile.counts[c] }}
            />
          ))}
        </div>
        <ul className="chips" aria-label="Kinds of permission">
          {RISK_CLASSES.filter((c) => tile.counts[c] > 0).map((c) => (
            <li key={c} className={`tag risk-${c}`}>
              {RISK_LABEL[c]} {fmt(tile.counts[c])}
            </li>
          ))}
        </ul>
        <input
          className="search"
          type="search"
          placeholder="Search these permissions"
          aria-label="Search these permissions"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setLimit(PAGE)
          }}
        />
      </div>
      <ul className="leaf-list">
        {rows.slice(0, limit).map(({ l, r }) => (
          <li key={l.digest} className="leaf">
            <span className="leaf-desc">
              {showCounterparty && (
                <span className="leaf-cp">{counterparty(l).name}</span>
              )}
              {l.description}
            </span>
            <span className={`tag risk-${r}`}>{RISK_LABEL[r]}</span>
            <span className="leaf-fn mono" title={l.signature}>
              {l.signature}
            </span>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="list-more">No permissions match.</li>
        )}
        {rows.length > limit && (
          <li>
            <button
              type="button"
              className="feed-more"
              onClick={() => setLimit(limit + PAGE * 3)}
            >
              Show more ({fmt(rows.length - limit)} left)
            </button>
          </li>
        )}
      </ul>
    </aside>
  )
}
