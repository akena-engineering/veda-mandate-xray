import { useEffect, useRef, useState } from "react"
import { RISK_CLASSES, type RiskClass } from "../core/mandate"
import { fmt, RISK_LABEL } from "./format"
import type { Tile } from "./tiles"
import { squarify } from "./treemap"

type Props = {
  tiles: Tile[]
  selected: string | null
  risk: RiskClass | null
  onSelect: (name: string) => void
  onRisk: (risk: RiskClass | null) => void
}

export function MandateMap({ tiles, selected, risk, onSelect, onRisk }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 800, h: 520 })

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      if (entry) {
        setSize({ w: entry.contentRect.width, h: entry.contentRect.height })
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // The long tail would be one big anonymous tile; it gets a row below.
  const named = tiles.filter((t) => !t.isRest)
  const rest = tiles.find((t) => t.isRest)
  const rects = squarify(
    named.map((t) => t.total),
    { x: 0, y: 0, w: size.w, h: size.h },
  )

  return (
    <div className="map-col">
      <fieldset className="chips">
        <legend className="visually-hidden">
          Highlight a kind of permission
        </legend>
        {RISK_CLASSES.map((r) => (
          <button
            key={r}
            type="button"
            className="chip"
            aria-pressed={risk === r}
            onClick={() => onRisk(risk === r ? null : r)}
          >
            <span className={`dot risk-${r}`} />
            {RISK_LABEL[r]}
          </button>
        ))}
      </fieldset>
      <div className="card treemap" ref={box}>
        {named.map((t, i) => {
          const r = rects[i]
          if (!r || r.w < 1 || r.h < 1) return null
          const share = risk ? t.counts[risk] / t.total : 1
          const big = r.w > 220 && r.h > 150
          const showName = r.w > 64 && r.h > 44
          const counted = r.w > 64 && r.h > 70
          return (
            <button
              key={t.name}
              type="button"
              className={`tile risk-${t.dominant}${big ? " tile-big" : ""}${share === 0 ? " tile-dim" : ""}`}
              style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
              aria-pressed={selected === t.name}
              title={`${t.name}: ${fmt(t.total)} permissions`}
              onClick={() => onSelect(t.name)}
            >
              <span className="tile-inner">
                {showName && <span className="tile-name">{t.name}</span>}
                {counted && (
                  <span className="tile-count">
                    {risk
                      ? `${fmt(t.counts[risk])} of ${fmt(t.total)}`
                      : fmt(t.total)}
                  </span>
                )}
                <span className="tile-stripe" aria-hidden="true">
                  {RISK_CLASSES.filter((c) => t.counts[c] > 0).map((c) => (
                    <span
                      key={c}
                      className={`risk-${c}`}
                      style={{
                        flexGrow: t.counts[c],
                        opacity: risk && risk !== c ? 0.25 : 1,
                      }}
                    />
                  ))}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      {rest && (
        <button
          type="button"
          className="rest-row"
          aria-pressed={selected === rest.name}
          onClick={() => onSelect(rest.name)}
        >
          <span>{rest.name}</span>
          <span className="muted">
            {fmt(rest.total)} permissions, each counterparty with at most{" "}
            {fmt(Math.min(...named.map((t) => t.total)))}
          </span>
        </button>
      )}
    </div>
  )
}
