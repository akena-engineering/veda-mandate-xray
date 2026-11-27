import type { LeafRecord } from "../data/leafFile"
import type { ManageCall, Strategist, Uninspected } from "../data/snapshot"
import { counterparty, emptyCounts, mandateMap, riskOf } from "./mandate"

// Every published permission for the manager, once.
export const allLeaves = (trees: { leaves: LeafRecord[] }[]): LeafRecord[] => {
  const seen = new Set<string>()
  const out: LeafRecord[] = []
  for (const t of trees) {
    for (const l of t.leaves) {
      if (seen.has(l.digest)) continue
      seen.add(l.digest)
      out.push(l)
    }
  }
  return out
}

export const mandateSummary = (leaves: LeafRecord[]) => {
  const spenders = new Set(
    leaves
      .filter((l) => riskOf(l) === "approval")
      .map((l) => counterparty(l).address.toLowerCase()),
  )
  const byRisk = emptyCounts()
  for (const l of leaves) byRisk[riskOf(l)]++
  return {
    byRisk,
    permissions: leaves.length,
    counterparties: mandateMap(leaves).length,
    approvalSpenders: spenders.size,
  }
}

export const activitySummary = (
  calls: ManageCall[],
  uninspected: Uninspected[] = [],
) => {
  const by = (st: ManageCall["status"]) =>
    calls.filter((c) => c.status === st).length
  const notVerifiable = by("not-verifiable")
  const hidden = uninspected.reduce((n, u) => n + u.actions, 0)
  return {
    actions: calls.length + hidden,
    transactions: new Set([...calls, ...uninspected].map((c) => c.tx)).size,
    exact: by("exact"),
    staleDecoder: by("stale-decoder"),
    unknown: by("unknown"),
    notVerifiable,
    uninspected: hidden,
    // Decoded from the transaction input and checkable against the mandate.
    checkable: calls.length - notVerifiable,
  }
}

// When the strategist's live root was set; when it last switched to a root
// Veda has published, when it left that root, and the root-change
// transactions since (the newer, unpublished versions).
export const rootTimeline = (
  s: Strategist,
  publishedRoots: string[],
): {
  liveSince?: number
  lastPublishedAt?: number
  leftPublishedAt?: number
  changesSince?: string[]
} => {
  const published = new Set(publishedRoots.map((r) => r.toLowerCase()))
  const live = [...s.history].reverse().find((h) => h.root === s.liveRoot)
  let last = -1
  s.history.forEach((h, i) => {
    if (published.has(h.root)) last = i
  })
  const after = last >= 0 ? s.history.slice(last + 1) : []
  return {
    ...(live ? { liveSince: live.at } : {}),
    ...(last >= 0
      ? {
          lastPublishedAt: (s.history[last] as { at: number }).at,
          ...(after[0]
            ? {
                leftPublishedAt: after[0].at,
                changesSince: after.map((h) => h.tx),
              }
            : {}),
        }
      : {}),
  }
}

// Function names by selector, taken from Veda's own published signatures.
export const selectorNames = (leaves: LeafRecord[]): Map<string, string> =>
  new Map(
    leaves.map((l) => [
      l.selector.toLowerCase(),
      l.signature.split("(")[0] ?? "",
    ]),
  )

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]
// "25 Sep 2026" in UTC, independent of the runtime's locale data.
export const dayLabel = (unix: number) => {
  const d = new Date(unix * 1000)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

// What the root history says about the public mandate: whether any live root
// is missing from the public files, until when the published roots were live,
// and in how many transactions the roots changed since. Null when every live
// root is published.
export const rootFinding = (
  rows: { status: string; leftPublishedAt?: number; changesSince?: string[] }[],
): { liveUntil?: number; changes: number } | null => {
  const behind = rows.filter((r) => r.status === "not-published")
  if (behind.length === 0) return null
  const left = behind
    .map((r) => r.leftPublishedAt)
    .filter((t): t is number => t !== undefined)
  const changes = new Set(behind.flatMap((r) => r.changesSince ?? [])).size
  return left.length ? { liveUntil: Math.max(...left), changes } : { changes }
}

// The same finding, in words built only from that history.
export const rootNote = (
  rows: { status: string; leftPublishedAt?: number; changesSince?: string[] }[],
): string | null => {
  const f = rootFinding(rows)
  if (!f) return null
  if (f.liveUntil === undefined) {
    return "The live root isn't in any public file yet, so depositors can't check it."
  }
  return `The published files match roots that were live until ${dayLabel(f.liveUntil)}. Since then the roots have changed in ${f.changes} transactions, and none of the newer roots is in a public file.`
}
