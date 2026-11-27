import { getAddress, type Hex } from "viem"
import { z } from "zod"

const address = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/)
  .transform((a) => getAddress(a))
const hex = z
  .string()
  .regex(/^0x[0-9a-fA-F]*$/)
  .transform((h) => h.toLowerCase() as Hex)

const Leaf = z.object({
  digest: hex,
  description: z.string(),
  target: address,
  selector: hex,
  signature: z.string(),
  addressArgs: z.array(address),
  packedArgs: hex,
  canSendValue: z.boolean(),
  decoder: address,
})

// A leaf file Veda published for this vault's manager, already checked:
// every digest and the root were recomputed by the indexer.
const PublishedTree = z.object({
  file: z.string(),
  commit: z.string(),
  committedAt: z.string(),
  root: hex,
  rootRecomputed: z.boolean(),
  digestsRecomputed: z.boolean(),
  leaves: z.array(Leaf),
})
export type PublishedTree = z.infer<typeof PublishedTree>

const RootChange = z.object({
  root: hex,
  at: z.number(),
  block: z.number(),
  tx: hex,
})

const Strategist = z.object({
  address,
  liveRoot: hex,
  history: z.array(RootChange),
  // Seen sending manage transactions in the indexed window.
  active: z.boolean(),
})
export type Strategist = z.infer<typeof Strategist>

const ManageCall = z.object({
  tx: hex,
  at: z.number(),
  block: z.number(),
  txIndex: z.number(),
  index: z.number(),
  strategist: address,
  target: address,
  selector: hex,
  decoder: address,
  value: z.string(),
  status: z.enum([
    "exact",
    "stale-decoder",
    "unknown",
    "indirect",
    "not-verifiable",
  ]),
  digest: hex.optional(),
  match: z.object({ file: z.string(), description: z.string() }).optional(),
})
export type ManageCall = z.infer<typeof ManageCall>

// Manage actions the transaction input doesn't hold, counted from the
// manager's BoringVaultManaged(callsMade) events: calls made through another
// contract, or nested invocations (flash-loan callbacks). Tracing isn't
// available on the RPC, so they are counted, not checked.
const Uninspected = z.object({
  tx: hex,
  at: z.number(),
  block: z.number(),
  txIndex: z.number(),
  via: address,
  actions: z.number(),
  reason: z.enum(["indirect", "nested"]),
})
export type Uninspected = z.infer<typeof Uninspected>

export const VaultSnapshot = z.object({
  slug: z.string(),
  name: z.string(),
  vault: address,
  manager: address,
  baseSymbol: z.string(),
  // Vault shares × accountant rate, in the base asset (wei-like units).
  tvl: z.object({ amount: z.string(), decimals: z.number() }).optional(),
  indexedBlock: z.number(),
  indexedAt: z.number(),
  fromBlock: z.number(),
  published: z.array(PublishedTree),
  strategists: z.array(Strategist),
  calls: z.array(ManageCall),
  uninspected: z.array(Uninspected),
  // Veda-Labs/boring-vault commit the leaf files were read at.
  repoCommit: z.string(),
})
export type VaultSnapshot = z.infer<typeof VaultSnapshot>

export const parseSnapshot = (json: unknown): VaultSnapshot =>
  VaultSnapshot.parse(json)
