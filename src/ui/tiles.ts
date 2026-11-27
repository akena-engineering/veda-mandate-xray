import {
  counterparty,
  type MandateGroup,
  RISK_CLASSES,
  type RiskClass,
  riskOf,
} from "../core/mandate"
import type { LeafRecord } from "../data/leafFile"

// One treemap tile: a counterparty, or the long tail folded into one.
export type Tile = {
  name: string
  total: number
  counts: Record<RiskClass, number>
  leaves: LeafRecord[]
  addresses: string[]
  sendsValue: number
  isRest: boolean
  // The kind of permission most of this tile's leaves are.
  dominant: RiskClass
}

const zero = (): Record<RiskClass, number> =>
  Object.fromEntries(RISK_CLASSES.map((r) => [r, 0])) as Record<
    RiskClass,
    number
  >

const dominantOf = (counts: Record<RiskClass, number>): RiskClass =>
  RISK_CLASSES.reduce((best, r) => (counts[r] > counts[best] ? r : best))

export const toTiles = (groups: MandateGroup[], max = 32): Tile[] => {
  const head = groups.slice(0, max).map(
    (g): Tile => ({
      name: g.name,
      total: g.leaves.length,
      counts: g.counts,
      leaves: g.leaves,
      addresses: g.addresses,
      sendsValue: g.sendsValue,
      isRest: false,
      dominant: dominantOf(g.counts),
    }),
  )
  const rest = groups.slice(max)
  if (rest.length === 0) return head
  const counts = zero()
  for (const g of rest) for (const r of RISK_CLASSES) counts[r] += g.counts[r]
  return [
    ...head,
    {
      name: `${rest.length} more counterparties`,
      total: rest.reduce((s, g) => s + g.leaves.length, 0),
      counts,
      leaves: rest.flatMap((g) => g.leaves),
      addresses: rest.flatMap((g) => g.addresses),
      sendsValue: rest.reduce((s, g) => s + g.sendsValue, 0),
      isRest: true,
      dominant: dominantOf(counts),
    },
  ]
}

// Every permission of one kind, across all counterparties: what the panel
// shows when a risk filter is on and no tile is picked.
export const riskTile = (
  leaves: LeafRecord[],
  risk: RiskClass,
  label: string,
): Tile => {
  const picked = leaves.filter((l) => riskOf(l) === risk)
  const counts = zero()
  counts[risk] = picked.length
  return {
    name: `${label}, every counterparty`,
    total: picked.length,
    counts,
    leaves: picked,
    addresses: [...new Set(picked.map((l) => counterparty(l).address))],
    sendsValue: picked.filter((l) => l.canSendValue).length,
    isRest: false,
    dominant: risk,
  }
}
