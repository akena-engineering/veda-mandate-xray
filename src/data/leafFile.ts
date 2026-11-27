import { type Address, getAddress, type Hex } from "viem"
import { z } from "zod"

const address = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/)
  .transform((a) => getAddress(a))
const hex = z
  .string()
  .regex(/^0x[0-9a-fA-F]*$/)
  .transform((h) => h.toLowerCase() as Hex)
const hash = z
  .string()
  .regex(/^0x[0-9a-fA-F]{64}$/)
  .transform((h) => h.toLowerCase() as Hex)

// One leaf as Veda publishes it in boring-vault/leafs/*.json.
export const RawLeaf = z.object({
  Description: z.string(),
  TargetAddress: address,
  FunctionSelector: hex,
  FunctionSignature: z.string(),
  AddressArguments: z.array(address),
  PackedArgumentAddresses: hex,
  CanSendValue: z.boolean(),
  DecoderAndSanitizerAddress: address,
  LeafDigest: hash,
})
export type RawLeaf = z.infer<typeof RawLeaf>

export const LeafFileMetadata = z.object({
  BoringVaultAddress: address,
  ManagerAddress: address,
  ManageRoot: hash,
  LeafCount: z.number().int().nonnegative(),
  AccountantAddress: address.optional(),
})

// A whole published leaf file: metadata, every leaf slot (padding included)
// and the Merkle tree keyed by layer, "0" being the root.
export const LeafFile = z.object({
  metadata: LeafFileMetadata,
  leafs: z.array(RawLeaf),
  MerkleTree: z.record(z.string(), z.array(hash)),
})
export type LeafFile = z.infer<typeof LeafFile>

// The leaf we keep: what a strategist is allowed to call.
export type LeafRecord = {
  digest: Hex
  description: string
  target: Address
  selector: Hex
  signature: string
  addressArgs: Address[]
  packedArgs: Hex
  canSendValue: boolean
  decoder: Address
}

export const toLeafRecord = (l: RawLeaf): LeafRecord => ({
  digest: l.LeafDigest,
  description: l.Description,
  target: l.TargetAddress,
  selector: l.FunctionSelector,
  signature: l.FunctionSignature,
  addressArgs: l.AddressArguments,
  packedArgs: l.PackedArgumentAddresses,
  canSendValue: l.CanSendValue,
  decoder: l.DecoderAndSanitizerAddress,
})

const ZERO = "0x0000000000000000000000000000000000000000"

// Veda pads the tree to a power of two with placeholder leaves: zero decoder
// and no description. They are not permissions.
export const isPadding = (l: RawLeaf): boolean =>
  l.DecoderAndSanitizerAddress === ZERO && l.Description === ""
