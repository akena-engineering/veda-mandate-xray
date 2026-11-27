import type { Address, Hex } from "viem"
import type { LeafRecord } from "../data/leafFile"
import { sameAddress } from "./leaf"
import { protocolName, shortAddress } from "./protocols"

export type RiskClass =
  | "bridge"
  | "approval"
  | "transfer"
  | "swap"
  | "lend-borrow"
  | "admin"
  | "other"

export const RISK_CLASSES: RiskClass[] = [
  "bridge",
  "transfer",
  "approval",
  "swap",
  "lend-borrow",
  "admin",
  "other",
]

const fn = (l: LeafRecord) => l.signature.split("(")[0] ?? ""

const APPROVE = new Set(["approve", "approveToken", "increaseAllowance"])
const TRANSFER = new Set(["transfer", "transferFrom"])
// Which address argument is the counterparty. The decoder returns address
// arguments in signature order: approveToken(token, spender, amount) and
// transferFrom(from, to, amount) put it second.
const COUNTERPARTY_ARG: Record<string, number> = {
  approve: 0,
  increaseAllowance: 0,
  transfer: 0,
  approveToken: 1,
  transferFrom: 1,
}

// Where the money can go: the spender of an approval, the recipient of a
// transfer, otherwise the contract being called.
export const counterparty = (
  l: LeafRecord,
): { address: Address; name: string } => {
  const arg = COUNTERPARTY_ARG[fn(l)]
  const address =
    (arg === undefined ? undefined : l.addressArgs[arg]) ?? l.target
  return { address, name: protocolName(address) ?? shortAddress(address) }
}

export const riskOf = (l: LeafRecord): RiskClass => {
  const name = fn(l)
  const text = l.description.toLowerCase()
  // The function decides first: approving a bridge is still an approval.
  if (APPROVE.has(name)) return "approval"
  if (TRANSFER.has(name)) return "transfer"
  if (
    /\bbridge\b|layerzero|\bccip\b/.test(text) ||
    /^(send|outboundTransfer|bridge)/.test(name)
  ) {
    return "bridge"
  }
  if (/swap|^exactInput|^exactOutput|^fill$/i.test(name)) return "swap"
  if (
    /^(supply|borrow|repay|setUserUseReserveAsCollateral|depositWei|withdrawWei)/.test(
      name,
    )
  ) {
    return "lend-borrow"
  }
  if (/ownership|executor/i.test(name) || /^set[A-Z]/.test(name)) return "admin"
  return "other"
}

export type MandateGroup = {
  name: string
  addresses: Address[]
  leaves: LeafRecord[]
  counts: Record<RiskClass, number>
  sendsValue: number
}

export const emptyCounts = (): Record<RiskClass, number> => ({
  bridge: 0,
  approval: 0,
  transfer: 0,
  swap: 0,
  "lend-borrow": 0,
  admin: 0,
  other: 0,
})

// The mandate grouped by counterparty, largest first.
export const mandateMap = (leaves: LeafRecord[]): MandateGroup[] => {
  const groups = new Map<string, MandateGroup>()
  for (const l of leaves) {
    const { address, name } = counterparty(l)
    let g = groups.get(name)
    if (!g) {
      g = {
        name,
        addresses: [],
        leaves: [],
        counts: emptyCounts(),
        sendsValue: 0,
      }
      groups.set(name, g)
    }
    if (!g.addresses.some((a) => sameAddress(a, address)))
      g.addresses.push(address)
    g.leaves.push(l)
    g.counts[riskOf(l)]++
    if (l.canSendValue) g.sendsValue++
  }
  return [...groups.values()].sort(
    (a, b) => b.leaves.length - a.leaves.length || a.name.localeCompare(b.name),
  )
}

const ZERO_ROOT = `0x${"0".repeat(64)}`

export type RootStatus = {
  strategist: Address
  liveRoot: Hex
  status: "published" | "not-published" | "no-permissions"
  file?: string
  committedAt?: string
}

export const rootCheck = (
  strategists: { address: Address; liveRoot: Hex }[],
  published: {
    file: string
    root: Hex
    committedAt: string
    // Files whose digests or root didn't recompute are never trusted.
    rootRecomputed?: boolean
    digestsRecomputed?: boolean
  }[],
): RootStatus[] =>
  strategists.map((s) => {
    if (s.liveRoot.toLowerCase() === ZERO_ROOT) {
      return {
        strategist: s.address,
        liveRoot: s.liveRoot,
        status: "no-permissions",
      }
    }
    const p = published.find(
      (x) =>
        x.rootRecomputed !== false &&
        x.digestsRecomputed !== false &&
        x.root.toLowerCase() === s.liveRoot.toLowerCase(),
    )
    return p
      ? {
          strategist: s.address,
          liveRoot: s.liveRoot,
          status: "published",
          file: p.file,
          committedAt: p.committedAt,
        }
      : { strategist: s.address, liveRoot: s.liveRoot, status: "not-published" }
  })
