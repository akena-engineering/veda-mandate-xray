import type { Hex } from "viem"
import { describe, expect, it } from "vitest"
import { isPadding, RawLeaf, toLeafRecord } from "../data/leafFile"
import fixture from "./fixtures/liquid-eth-strategist.json"
import {
  droneFlag,
  droneTarget,
  hashPair,
  leafDigest,
  merkleRoot,
  sameAddress,
  withDroneTarget,
} from "./leaf"

const samples = fixture.samples.map((s) => toLeafRecord(RawLeaf.parse(s)))
const byDescription = (d: string) => {
  const leaf = samples.find((s) => s.description === d)
  if (!leaf) throw new Error(`no sample "${d}"`)
  return leaf
}

describe("leafDigest", () => {
  it("matches Veda's published digest for a real leaf", () => {
    const l = byDescription("Approve Aave V3 Pool to spend WETH")
    expect(leafDigest(l)).toBe(l.digest)
  })

  it("matches for a leaf with two address arguments and one that sends value", () => {
    for (const l of samples) expect(leafDigest(l)).toBe(l.digest)
  })

  it("doesn't depend on address case", () => {
    const l = byDescription("Wrap eETH")
    const lower = {
      ...l,
      target: l.target.toLowerCase() as typeof l.target,
      decoder: l.decoder.toLowerCase() as typeof l.decoder,
    }
    expect(leafDigest(lower)).toBe(l.digest)
  })
})

describe("merkleRoot", () => {
  it("rebuilds Veda's published root from every leaf slot", () => {
    expect(merkleRoot(fixture.leafDigests as Hex[])).toBe(
      fixture.metadata.ManageRoot,
    )
  })

  it("hashes pairs in sorted order", () => {
    const a = `0x${"11".repeat(32)}` as Hex
    const b = `0x${"22".repeat(32)}` as Hex
    expect(hashPair(a, b)).toBe(hashPair(b, a))
  })

  it("rejects a layer that isn't a power of two", () => {
    expect(() => merkleRoot(fixture.leafDigests.slice(0, 3) as Hex[])).toThrow(
      /power of two/,
    )
  })
})

describe("padding", () => {
  it("recognises Veda's placeholder leaves", () => {
    expect(isPadding(RawLeaf.parse(fixture.padding))).toBe(true)
    expect(isPadding(RawLeaf.parse(fixture.samples[0]))).toBe(false)
  })
})

describe("sameAddress", () => {
  it("compares addresses case-insensitively", () => {
    expect(sameAddress(USDC.toLowerCase(), USDC)).toBe(true)
    expect(sameAddress(USDC, `0x${"0".repeat(40)}`)).toBe(false)
  })
})

const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"

describe("droneTarget", () => {
  const target = "0x0a42b2F3a0D54157Dbd7CC346335A4F1909fc02c"

  it("reads the target a drone call carries before DroneLib's flag", () => {
    const data =
      `0x095ea7b3${"00".repeat(64)}${target.slice(2).toLowerCase()}${droneFlag.slice(2)}` as Hex
    expect(droneTarget(data)).toBe(target)
  })

  it("is null without the flag or when calldata is too short", () => {
    expect(droneTarget(`0x095ea7b3${"00".repeat(64)}` as Hex)).toBeNull()
    expect(droneTarget(`0x${droneFlag.slice(2)}` as Hex)).toBeNull()
  })

  it("appends the drone target to the decoder's packed addresses", () => {
    const data =
      `0x095ea7b3${"00".repeat(64)}${target.slice(2).toLowerCase()}${droneFlag.slice(2)}` as Hex
    expect(withDroneTarget("0xabcd" as Hex, data)).toBe(
      `0xabcd${target.slice(2).toLowerCase()}`,
    )
    expect(withDroneTarget("0xabcd" as Hex, "0x095ea7b3" as Hex)).toBe("0xabcd")
  })
})
