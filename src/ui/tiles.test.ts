import type { Address, Hex } from "viem"
import { describe, expect, it } from "vitest"
import { mandateMap } from "../core/mandate"
import type { LeafRecord } from "../data/leafFile"
import { riskTile, toTiles } from "./tiles"

const leafTo = (target: string, digest: string): LeafRecord => ({
  digest: digest as Hex,
  description: "Swap",
  target: target as Address,
  selector: "0x12345678" as Hex,
  signature: "swap(uint256)",
  addressArgs: [],
  packedArgs: "0x" as Hex,
  canSendValue: false,
  decoder: "0x0000000000000000000000000000000000000002" as Address,
})

describe("toTiles", () => {
  it("folds the long tail into one tile that keeps every leaf", () => {
    const leaves = Array.from({ length: 5 }, (_, i) =>
      leafTo(`0x${String(i + 1).padStart(40, "0")}`, `0x0${i}`),
    )
    const tiles = toTiles(mandateMap(leaves), 3)
    expect(tiles).toHaveLength(4)
    expect(tiles[3]).toMatchObject({
      name: "2 more counterparties",
      total: 2,
      isRest: true,
    })
    expect(tiles.reduce((s, t) => s + t.total, 0)).toBe(5)
    expect(tiles[3]?.counts.swap).toBe(2)
  })

  it("adds no rest tile when everything fits", () => {
    const tiles = toTiles(
      mandateMap([leafTo(`0x${"1".repeat(40)}`, "0x01")]),
      3,
    )
    expect(tiles).toHaveLength(1)
    expect(tiles[0]?.isRest).toBe(false)
  })
})

describe("riskTile", () => {
  it("gathers one kind of permission from every counterparty", () => {
    const bridge = (target: string, digest: string): LeafRecord => ({
      ...leafTo(target, digest),
      description: "Bridge weETH to LayerZero",
      signature: "send(uint256)",
    })
    const leaves = [
      bridge(`0x${"1".repeat(40)}`, "0x01"),
      bridge(`0x${"2".repeat(40)}`, "0x02"),
      leafTo(`0x${"3".repeat(40)}`, "0x03"),
    ]
    const t = riskTile(leaves, "bridge", "Bridge out")
    expect(t).toMatchObject({
      total: 2,
      isRest: false,
      name: "Bridge out, every counterparty",
    })
    expect(t.counts.bridge).toBe(2)
    expect(t.addresses).toHaveLength(2)
  })
})
