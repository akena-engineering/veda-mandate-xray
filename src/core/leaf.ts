import {
  type Address,
  concat,
  encodePacked,
  getAddress,
  type Hex,
  keccak256,
  toBytes,
} from "viem"

export const sameAddress = (a: string, b: string): boolean =>
  a.toLowerCase() === b.toLowerCase()

// ManagerWithMerkleVerification._verifyManageProof:
// keccak256(abi.encodePacked(decoderAndSanitizer, target, valueNonZero,
//   selector, packedArgumentAddresses))
export const leafDigest = (l: {
  decoder: Address
  target: Address
  canSendValue: boolean
  selector: Hex
  packedArgs: Hex
}): Hex =>
  keccak256(
    encodePacked(
      ["address", "address", "bool", "bytes4", "bytes"],
      [
        getAddress(l.decoder),
        getAddress(l.target),
        l.canSendValue,
        l.selector,
        l.packedArgs,
      ],
    ),
  )

// solmate MerkleProofLib, which the manager verifies against, sorts each pair.
export const hashPair = (a: Hex, b: Hex): Hex =>
  keccak256(BigInt(a) <= BigInt(b) ? concat([a, b]) : concat([b, a]))

// Root of a tree whose bottom layer is already padded to a power of two, as
// Veda publishes it.
export const merkleRoot = (leaves: Hex[]): Hex => {
  if (leaves.length === 0 || (leaves.length & (leaves.length - 1)) !== 0) {
    throw new Error(
      `Leaf layer has ${leaves.length} entries; expected a power of two`,
    )
  }
  let layer = leaves.map((l) => l.toLowerCase() as Hex)
  while (layer.length > 1) {
    const next: Hex[] = []
    for (let i = 0; i < layer.length; i += 2) {
      next.push(hashPair(layer[i] as Hex, layer[i + 1] as Hex))
    }
    layer = next
  }
  return layer[0] as Hex
}

// DroneLib.TARGET_FLAG: a drone call ends with <target address><flag>.
export const droneFlag = keccak256(toBytes("DroneLib.target"))

// DroneLib.extractTargetFromInput: the drone target in a call's calldata,
// or null when the call isn't routed through a drone.
export const droneTarget = (data: Hex): Address | null => {
  const bytes = (data.length - 2) / 2
  if (bytes < 68) return null
  const flag = `0x${data.slice(-64)}`.toLowerCase()
  if (flag !== droneFlag) return null
  return getAddress(`0x${data.slice(-104, -64)}`)
}

// The manager appends the drone target to the decoder's packed addresses
// before hashing the leaf.
export const withDroneTarget = (packed: Hex, data: Hex): Hex => {
  const target = droneTarget(data)
  return target ? (`${packed}${target.slice(2).toLowerCase()}` as Hex) : packed
}
