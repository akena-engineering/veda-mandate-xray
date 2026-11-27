import { RISK_CLASSES } from "../core/mandate"
import {
  type activitySummary,
  dayLabel,
  type mandateSummary,
  type rootFinding,
} from "../core/summary"
import { Breakdown, type Part } from "./Breakdown"
import { fmt, RISK_LABEL, verdictParts } from "./format"

type Props = {
  name: string
  held: string | null
  mandate: ReturnType<typeof mandateSummary>
  activity: ReturnType<typeof activitySummary>
  days: number
  finding: ReturnType<typeof rootFinding>
}

// The page in one screen: the depositor's question, one number for what the
// strategist may do and one for what it did, and the root check's finding.
// The breakdowns live in the sections each block links to.
export function Hero({ name, held, mandate, activity, days, finding }: Props) {
  const kinds: Part[] = RISK_CLASSES.map((r) => ({
    key: r,
    className: `risk-${r}`,
    n: mandate.byRisk[r],
    label: RISK_LABEL[r],
  }))

  const [title, detail] = !finding
    ? ["Every live root is in a public file.", ""]
    : finding.liveUntil === undefined
      ? [
          "The public mandate is behind the live one.",
          "The live root isn't in any public file yet.",
        ]
      : [
          `The public mandate is from ${dayLabel(finding.liveUntil)}.`,
          "The live one has changed since.",
        ]

  return (
    <section className="hero" aria-labelledby="hero-h">
      <p className="hero-eyebrow">
        Veda vault · {name}
        {held && ` · ${held} held`}
      </p>
      <h1 id="hero-h">What can the strategist do with your funds?</h1>
      <p className="hero-lede">
        Mandate X-ray rebuilds the mandate Veda publishes and checks every
        action against it.
      </p>

      <div className="card xray">
        <XrayHalf
          label="May do · published mandate"
          big={fmt(mandate.permissions)}
          unit="permissions"
          parts={kinds}
          href="#map-h"
          go="The mandate map ↓"
        />
        <XrayHalf
          label={`Did · last ${days} days`}
          big={fmt(activity.actions)}
          unit="actions"
          parts={verdictParts(activity)}
          href="#activity-h"
          go={`${fmt(activity.exact)} match the mandate exactly ↓`}
        />
      </div>

      <a
        className={`finding ${finding ? "finding-behind" : "finding-ok"}`}
        href="#roots-h"
      >
        <span className="finding-tag">Finding</span>
        <span className="finding-text">
          <b>{title}</b> {detail}
        </span>
        <span className="finding-go">Root check ↓</span>
      </a>
    </section>
  )
}

function XrayHalf(p: {
  label: string
  big: string
  unit: string
  parts: Part[]
  href: string
  go: string
}) {
  return (
    <div className="xray-half">
      <p className="xray-label">{p.label}</p>
      <p className="verdict-big">
        {p.big} <small>{p.unit}</small>
      </p>
      <Breakdown parts={p.parts} listClass={null} />
      <a className="xray-go" href={p.href}>
        {p.go}
      </a>
    </div>
  )
}
