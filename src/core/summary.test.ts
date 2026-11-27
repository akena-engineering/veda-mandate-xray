import type { Address, Hex } from "viem"
import { describe, expect, it } from "vitest"
import type { LeafRecord } from "../data/leafFile"
import type { ManageCall } from "../data/snapshot"
import {
  activitySummary,
  allLeaves,
  mandateSummary,
  rootFinding,
  rootNote,
  rootTimeline,
  selectorNames,
} from "./summary"

const leaf = (o: Partial<LeafRecord>): LeafRecord => ({
  digest: "0x01" as Hex,
  description: "x",
  target: "0x0000000000000000000000000000000000000001" as Address,
  selector: "0x095ea7b3" as Hex,
  signature: "approve(address,uint256)",
  addressArgs: ["0x00000000000000000000000000000000000000aa" as Address],
  packedArgs: "0x" as Hex,
  canSendValue: false,
  decoder: "0x0000000000000000000000000000000000000002" as Address,
  ...o,
})

const call = (o: Partial<ManageCall>): ManageCall => ({
  tx: "0xaa" as Hex,
  at: 1,
  block: 1,
  txIndex: 0,
  index: 0,
  strategist: "0x0000000000000000000000000000000000000003" as Address,
  target: "0x0000000000000000000000000000000000000001" as Address,
  selector: "0x095ea7b3" as Hex,
  decoder: "0x0000000000000000000000000000000000000002" as Address,
  value: "0",
  status: "exact",
  ...o,
})

describe("allLeaves", () => {
  it("merges published files and drops duplicate digests", () => {
    const a = leaf({ digest: "0x01" as Hex })
    const b = leaf({ digest: "0x02" as Hex })
    expect(allLeaves([{ leaves: [a, b] }, { leaves: [a] }])).toHaveLength(2)
  })
})

describe("mandateSummary", () => {
  it("counts permissions, counterparties, spenders and permissions by kind", () => {
    const s = mandateSummary([
      leaf({ digest: "0x01" as Hex }),
      leaf({
        digest: "0x02" as Hex,
        addressArgs: ["0x00000000000000000000000000000000000000bb" as Address],
      }),
      leaf({
        digest: "0x03" as Hex,
        description: "Bridge weETH to LayerZero",
        signature: "send(uint256)",
        canSendValue: true,
      }),
    ])
    expect(s).toMatchObject({
      permissions: 3,
      counterparties: 3,
      approvalSpenders: 2,
    })
    expect(s.byRisk).toMatchObject({ approval: 2, bridge: 1, swap: 0 })
    expect(Object.values(s.byRisk).reduce((a, b) => a + b, 0)).toBe(3)
  })
})

describe("activitySummary", () => {
  it("counts decoded actions by status and keeps uninspected ones apart", () => {
    const s = activitySummary(
      [
        call({ tx: "0x01" as Hex, index: 0, status: "exact" }),
        call({ tx: "0x01" as Hex, index: 1, status: "stale-decoder" }),
        call({ tx: "0x02" as Hex, status: "exact" }),
        call({ tx: "0x02" as Hex, index: 1, status: "not-verifiable" }),
      ],
      [
        {
          tx: "0x03" as Hex,
          at: 1,
          block: 1,
          txIndex: 0,
          via: "0x0000000000000000000000000000000000000004" as Address,
          actions: 10,
          reason: "indirect",
        },
      ],
    )
    expect(s).toMatchObject({
      actions: 14,
      transactions: 3,
      exact: 2,
      staleDecoder: 1,
      unknown: 0,
      notVerifiable: 1,
      uninspected: 10,
      // Checked = decoded and verifiable.
      checkable: 3,
    })
  })
})

describe("rootTimeline", () => {
  const strategist = {
    address: "0x0000000000000000000000000000000000000003" as Address,
    liveRoot: "0xdd" as Hex,
    active: true,
    history: [
      { root: "0xaa" as Hex, at: 100, block: 1, tx: "0x01" as Hex },
      { root: "0xbb" as Hex, at: 200, block: 2, tx: "0x02" as Hex },
      { root: "0xcc" as Hex, at: 300, block: 3, tx: "0x03" as Hex },
      { root: "0xdd" as Hex, at: 400, block: 4, tx: "0x04" as Hex },
    ],
  }

  it("finds when the published root was set and left, and what changed since", () => {
    expect(rootTimeline(strategist, ["0xbb" as Hex])).toEqual({
      liveSince: 400,
      lastPublishedAt: 200,
      leftPublishedAt: 300,
      changesSince: ["0x03", "0x04"],
    })
  })

  it("has no published dates when no published root was ever live", () => {
    expect(rootTimeline(strategist, ["0xff" as Hex])).toEqual({
      liveSince: 400,
    })
  })
})

describe("rootNote", () => {
  const jul = (d: number) => Date.UTC(2026, 6, d) / 1000

  it("says when the published roots stopped being live and how often they changed since", () => {
    const note = rootNote([
      {
        status: "not-published",
        leftPublishedAt: jul(17),
        changesSince: ["0x01", "0x02", "0x03"],
      },
      {
        status: "not-published",
        leftPublishedAt: jul(17),
        changesSince: ["0x01", "0x04"],
      },
    ])
    expect(note).toBe(
      "The published files match roots that were live until 17 Jul 2026. Since then the roots have changed in 4 transactions, and none of the newer roots is in a public file.",
    )
  })

  it("only says what the data shows when no published root was ever live", () => {
    expect(rootNote([{ status: "not-published" }])).toBe(
      "The live root isn't in any public file yet, so depositors can't check it.",
    )
  })

  it("has nothing to say when every live root is published", () => {
    expect(rootNote([{ status: "published" }])).toBeNull()
  })
})

describe("selectorNames", () => {
  it("maps selectors to function names from the published signatures", () => {
    const names = selectorNames([
      leaf({
        selector: "0x095ea7b3" as Hex,
        signature: "approve(address,uint256)",
      }),
    ])
    expect(names.get("0x095ea7b3")).toBe("approve")
  })
})

describe("rootFinding", () => {
  const jul = (d: number) => Date.UTC(2026, 6, d) / 1000

  it("takes the latest departure and counts each root-change transaction once", () => {
    expect(
      rootFinding([
        {
          status: "not-published",
          leftPublishedAt: jul(10),
          changesSince: ["0x01", "0x02"],
        },
        {
          status: "not-published",
          leftPublishedAt: jul(17),
          changesSince: ["0x02", "0x03"],
        },
        {
          status: "published",
          leftPublishedAt: jul(30),
          changesSince: ["0x09"],
        },
      ]),
    ).toEqual({ liveUntil: jul(17), changes: 3 })
  })

  it("has no date when no published root was ever live, and nothing when all are published", () => {
    expect(rootFinding([{ status: "not-published" }])).toEqual({ changes: 0 })
    expect(rootFinding([{ status: "published" }])).toBeNull()
  })
})
