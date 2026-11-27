import type { Address, Hex } from "viem"
import { describe, expect, it } from "vitest"
import { RawLeaf, toLeafRecord } from "../data/leafFile"
import { buildIndex, type CallFacts, classify } from "./classify"
import fixture from "./fixtures/liquid-eth-strategist.json"

const leaves = fixture.samples.map((s) => toLeafRecord(RawLeaf.parse(s)))
const index = buildIndex([{ file: "strategist.json", leaves }])
const leaf = (d: string) => {
  const l = leaves.find((x) => x.description === d)
  if (!l) throw new Error(d)
  return l
}

const callFor = (d: string, overrides: Partial<CallFacts> = {}): CallFacts => {
  const l = leaf(d)
  return {
    target: l.target,
    selector: l.selector,
    decoder: l.decoder,
    valueNonZero: l.canSendValue,
    packedArgs: l.packedArgs,
    indirect: false,
    ...overrides,
  }
}

const NEW_DECODER = "0x1111111111111111111111111111111111111111" as Address

describe("classify", () => {
  it("matches a call to its published permission", () => {
    expect(
      classify(callFor("Approve Aave V3 Pool to spend WETH"), index),
    ).toEqual({
      status: "exact",
      digest: leaf("Approve Aave V3 Pool to spend WETH").digest,
      match: {
        file: "strategist.json",
        description: "Approve Aave V3 Pool to spend WETH",
      },
    })
  })

  it("recognises a published action called through a different decoder", () => {
    const out = classify(
      callFor("Stake ETH for eETH", { decoder: NEW_DECODER }),
      index,
    )
    expect(out.status).toBe("stale-decoder")
    expect(out.match?.description).toBe("Stake ETH for eETH")
  })

  it("doesn't call it the same action when value sending differs", () => {
    const out = classify(
      callFor("Wrap eETH", { decoder: NEW_DECODER, valueNonZero: true }),
      index,
    )
    expect(out.status).toBe("unknown")
  })

  it("marks calls it can't match at all as unknown", () => {
    const out = classify(
      callFor("Wrap eETH", {
        target: "0x2222222222222222222222222222222222222222",
        decoder: NEW_DECODER,
      }),
      index,
    )
    expect(out).toMatchObject({ status: "unknown" })
    expect(out.match).toBeUndefined()
  })

  it("keeps calls that went through another contract apart", () => {
    expect(
      classify(callFor("Wrap eETH", { indirect: true }), index).status,
    ).toBe("indirect")
  })

  it("marks a call whose decoder couldn't be queried as not verifiable", () => {
    expect(
      classify(
        callFor("Wrap eETH", { packedArgs: null as unknown as Hex }),
        index,
      ).status,
    ).toBe("not-verifiable")
  })

  it("is case-insensitive on addresses", () => {
    const l = leaf("Wrap eETH")
    const out = classify(
      callFor("Wrap eETH", {
        target: l.target.toLowerCase() as Address,
        decoder: l.decoder.toLowerCase() as Address,
      }),
      index,
    )
    expect(out.status).toBe("exact")
  })
})
