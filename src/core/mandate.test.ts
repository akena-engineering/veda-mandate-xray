import type { Address, Hex } from "viem"
import { describe, expect, it } from "vitest"
import type { LeafRecord } from "../data/leafFile"
import { counterparty, mandateMap, riskOf, rootCheck } from "./mandate"

const AAVE = "0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2" as Address
const WETH = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2" as Address
const ODOS = "0xCf5540fFFCdC3d510B18bFcA6d2b9987b0772559" as Address
const LZ = "0xcd2eB13D6831d4602D80E5db9230A57596CDCA63" as Address

const leaf = (o: Partial<LeafRecord>): LeafRecord => ({
  digest: "0x00" as Hex,
  description: "",
  target: WETH,
  selector: "0x095ea7b3" as Hex,
  signature: "approve(address,uint256)",
  addressArgs: [],
  packedArgs: "0x" as Hex,
  canSendValue: false,
  decoder: "0x0000000000000000000000000000000000000001" as Address,
  ...o,
})

const approveAave = leaf({
  description: "Approve Aave V3 Pool to spend WETH",
  addressArgs: [AAVE],
})
const bridge = leaf({
  description: "Bridge weETH to LayerZero endpoint: 30111",
  target: LZ,
  selector: "0xc7c7f5b3" as Hex,
  signature:
    "send((uint32,bytes32,uint256,uint256,bytes,bytes,bytes),(uint256,uint256),address)",
  canSendValue: true,
})
const swap = leaf({
  description: "Swap WETH for weETH",
  target: ODOS,
  selector: "0x83bd37f9" as Hex,
  signature: "swapCompact()",
})

describe("counterparty", () => {
  it("is the spender for approvals, not the token", () => {
    expect(counterparty(approveAave)).toMatchObject({
      address: AAVE,
      name: "Aave V3",
    })
  })

  it("is the called contract otherwise", () => {
    expect(counterparty(swap)).toMatchObject({ address: ODOS, name: "Odos" })
  })

  it("falls back to a short address for unknown contracts", () => {
    const unknown = leaf({
      target: "0x1234567890123456789012345678901234567890",
      signature: "deposit(uint256)",
      selector: "0xb6b55f25" as Hex,
    })
    expect(counterparty(unknown).name).toBe("0x1234…7890")
  })
})

describe("riskOf", () => {
  it("classifies by function", () => {
    expect(riskOf(approveAave)).toBe("approval")
    expect(riskOf(bridge)).toBe("bridge")
    expect(riskOf(swap)).toBe("swap")
    expect(
      riskOf(
        leaf({
          signature: "supply(address,uint256,address,uint16)",
          target: AAVE,
        }),
      ),
    ).toBe("lend-borrow")
    expect(riskOf(leaf({ signature: "transfer(address,uint256)" }))).toBe(
      "transfer",
    )
    expect(riskOf(leaf({ signature: "acceptOwnership()" }))).toBe("admin")
  })

  it("keeps an approval for a bridge an approval", () => {
    expect(
      riskOf(
        leaf({
          description: "Approve LayerZero to spend weETH",
          signature: "approve(address,uint256)",
        }),
      ),
    ).toBe("approval")
  })

  it("treats a bridge described in words as a bridge", () => {
    expect(
      riskOf(
        leaf({
          description: "Bridge WETH to Arbitrum",
          signature:
            "outboundTransfer(address,address,uint256,uint256,uint256,bytes)",
        }),
      ),
    ).toBe("bridge")
  })
})

describe("mandateMap", () => {
  it("groups by counterparty, sorted by size, with risk counts", () => {
    const map = mandateMap([
      approveAave,
      swap,
      { ...swap, digest: "0x01" as Hex },
      bridge,
    ])
    expect(map.map((g) => g.name)).toEqual(["Odos", "Aave V3", "LayerZero"])
    expect(map[0]?.counts.swap).toBe(2)
    expect(map[2]?.counts.bridge).toBe(1)
    expect(map[2]?.sendsValue).toBe(1)
  })
})

describe("rootCheck", () => {
  const published = [
    {
      file: "a.json",
      root: "0xaa" as Hex,
      committedAt: "2026-07-07T00:00:00Z",
    },
  ]

  it("says when a live root is in a published file", () => {
    expect(
      rootCheck([{ address: AAVE, liveRoot: "0xaa" as Hex }], published)[0],
    ).toMatchObject({
      status: "published",
      file: "a.json",
    })
  })

  it("says when it isn't", () => {
    expect(
      rootCheck([{ address: AAVE, liveRoot: "0xbb" as Hex }], published)[0]
        ?.status,
    ).toBe("not-published")
  })

  it("treats a zero root as no permissions", () => {
    const zero = `0x${"0".repeat(64)}` as Hex
    expect(
      rootCheck([{ address: AAVE, liveRoot: zero }], published)[0]?.status,
    ).toBe("no-permissions")
  })
})

describe("counterparty argument positions", () => {
  it("uses the spender of approveToken, not the token", () => {
    const l = leaf({
      signature: "approveToken(address,address,uint256)",
      addressArgs: [WETH, AAVE],
    })
    expect(counterparty(l).address).toBe(AAVE)
  })

  it("uses the recipient of transferFrom, not the source", () => {
    const l = leaf({
      signature: "transferFrom(address,address,uint256)",
      addressArgs: [WETH, AAVE],
    })
    expect(counterparty(l).address).toBe(AAVE)
  })
})

describe("rootCheck with unverified files", () => {
  it("never matches a file whose root didn't recompute", () => {
    const r = rootCheck(
      [{ address: AAVE, liveRoot: "0xaa" as Hex }],
      [
        {
          file: "bad.json",
          root: "0xaa" as Hex,
          committedAt: "",
          rootRecomputed: false,
          digestsRecomputed: true,
        },
      ],
    )
    expect(r[0]?.status).toBe("not-published")
  })
})
