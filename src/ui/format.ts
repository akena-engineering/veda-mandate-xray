import type { CallStatus } from "../core/classify"
import type { RiskClass } from "../core/mandate"
import { type activitySummary, dayLabel } from "../core/summary"

export const RISK_LABEL: Record<RiskClass, string> = {
  bridge: "Bridge out",
  transfer: "Transfer",
  approval: "Approve spender",
  swap: "Swap",
  "lend-borrow": "Lend / borrow",
  admin: "Admin",
  other: "Other",
}

export const STATUS_LABEL: Record<CallStatus, string> = {
  exact: "In the mandate",
  "stale-decoder": "Different decoder",
  unknown: "Not in the published files",
  indirect: "Via another contract",
  "not-verifiable": "Can't verify",
}

// The verdicts the page reports for recent actions, in reading order (decoded
// calls by status, then actions that weren't in the transaction input), as
// Breakdown parts.
export const verdictParts = (s: ReturnType<typeof activitySummary>) =>
  (
    [
      ["exact", s.exact],
      ["stale-decoder", s.staleDecoder],
      ["unknown", s.unknown],
      ["not-verifiable", s.notVerifiable],
      ["uninspected", s.uninspected],
    ] as const
  ).map(([k, n]) => ({
    key: k,
    className: `st-${k}`,
    n,
    label:
      k === "uninspected" ? "Not in the transaction input" : STATUS_LABEL[k],
  }))

export const fmt = (n: number) => n.toLocaleString("en-US")

export const short = (hex: string, head = 6, tail = 4) =>
  `${hex.slice(0, head)}…${hex.slice(-tail)}`

export const ago = (unix: number, now = Date.now() / 1000) => {
  const s = Math.max(0, now - unix)
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86_400)} d ago`
}

// "25 Sep, 07:07" (UTC), independent of the runtime's locale data.
export const dateTime = (unix: number) => {
  const d = new Date(unix * 1000)
  const hh = String(d.getUTCHours()).padStart(2, "0")
  const mm = String(d.getUTCMinutes()).padStart(2, "0")
  return `${dayLabel(unix).split(" ").slice(0, 2).join(" ")}, ${hh}:${mm}`
}

export const day = (iso: string) => dayLabel(Date.parse(iso) / 1000)

// Amount with `decimals` → compact human number, e.g. 21 345.6
export const units = (amount: string, decimals: number, digits = 0) => {
  const v =
    Number(BigInt(amount) / 10n ** BigInt(Math.max(decimals - 6, 0))) / 1e6
  return v.toLocaleString("en-US", { maximumFractionDigits: digits })
}

export const etherscanTx = (hash: string) => `https://etherscan.io/tx/${hash}`
export const etherscanAddress = (a: string) =>
  `https://etherscan.io/address/${a}`
