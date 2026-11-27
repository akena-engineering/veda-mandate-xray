import type { Address, Hex } from "viem"
import type { LeafRecord } from "../data/leafFile"
import { leafDigest } from "./leaf"

export type CallStatus =
  | "exact"
  | "stale-decoder"
  | "unknown"
  | "indirect"
  | "not-verifiable"

// What we know about one call inside manageVaultWithMerkleVerification.
export type CallFacts = {
  target: Address
  selector: Hex
  decoder: Address
  valueNonZero: boolean
  // The decoder's answer for this call's calldata; null if it couldn't be
  // queried (reverted, or the decoder no longer exists).
  packedArgs: Hex | null
  // The strategist reached the manager through another contract, so the
  // top-level transaction input doesn't hold the call.
  indirect: boolean
}

export type Match = { file: string; description: string }

export type Classification = {
  status: CallStatus
  digest?: Hex
  match?: Match
}

export type MandateIndex = {
  byDigest: Map<string, Match>
  // Same action ignoring the decoder: target, selector, address arguments
  // and whether it sends value.
  byAction: Map<string, Match>
}

const actionKey = (
  target: string,
  selector: string,
  packedArgs: string,
  valueNonZero: boolean,
) =>
  [target, selector, packedArgs, valueNonZero ? "1" : "0"]
    .join("|")
    .toLowerCase()

export const buildIndex = (
  trees: { file: string; leaves: LeafRecord[] }[],
): MandateIndex => {
  const byDigest = new Map<string, Match>()
  const byAction = new Map<string, Match>()
  for (const { file, leaves } of trees) {
    for (const l of leaves) {
      const match = { file, description: l.description }
      byDigest.set(l.digest.toLowerCase(), match)
      const key = actionKey(l.target, l.selector, l.packedArgs, l.canSendValue)
      if (!byAction.has(key)) byAction.set(key, match)
    }
  }
  return { byDigest, byAction }
}

export const classify = (
  call: CallFacts,
  index: MandateIndex,
): Classification => {
  if (call.indirect) return { status: "indirect" }
  if (call.packedArgs === null) return { status: "not-verifiable" }
  const digest = leafDigest({
    decoder: call.decoder,
    target: call.target,
    canSendValue: call.valueNonZero,
    selector: call.selector,
    packedArgs: call.packedArgs,
  })
  const exact = index.byDigest.get(digest)
  if (exact) return { status: "exact", digest, match: exact }
  const same = index.byAction.get(
    actionKey(call.target, call.selector, call.packedArgs, call.valueNonZero),
  )
  if (same) return { status: "stale-decoder", digest, match: same }
  return { status: "unknown", digest }
}
