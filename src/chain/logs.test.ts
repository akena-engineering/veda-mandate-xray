import { describe, expect, it } from "vitest"
import { getLogsChunked } from "./logs"

// A fake node with one "log" per block that rejects ranges over a limit.
const node = (limit: bigint) => {
  const calls: [bigint, bigint][] = []
  const fetch = async (from: bigint, to: bigint) => {
    calls.push([from, to])
    if (to - from + 1n > limit) throw new Error("range too large")
    const out: bigint[] = []
    for (let b = from; b <= to; b++) out.push(b)
    return out
  }
  return { fetch, calls }
}

describe("getLogsChunked", () => {
  it("returns every block in order across windows", async () => {
    const { fetch } = node(1_000n)
    const logs = await getLogsChunked(fetch, 1n, 2_500n, { initial: 1_000n })
    expect(logs).toHaveLength(2_500)
    expect(logs[0]).toBe(1n)
    expect(logs.at(-1)).toBe(2_500n)
  })

  it("halves the window when the node rejects a range", async () => {
    const { fetch, calls } = node(300n)
    const logs = await getLogsChunked(fetch, 0n, 999n, {
      initial: 1_000n,
      min: 100n,
    })
    expect(logs).toHaveLength(1_000)
    expect(calls.some(([f, t]) => t - f + 1n === 250n)).toBe(true)
  })

  it("gives up once even the smallest window fails", async () => {
    const { fetch } = node(10n)
    await expect(
      getLogsChunked(fetch, 0n, 999n, { initial: 400n, min: 100n }),
    ).rejects.toThrow(/range too large/)
  })

  it("handles an empty range", async () => {
    const { fetch, calls } = node(1_000n)
    expect(await getLogsChunked(fetch, 10n, 9n)).toEqual([])
    expect(calls).toHaveLength(0)
  })

  it("never retries a window size that already failed", async () => {
    const { fetch, calls } = node(300n)
    await getLogsChunked(fetch, 0n, 4_999n, { initial: 1_000n, min: 100n })
    const failedOnce = calls.filter(([f, t]) => t - f + 1n > 300n)
    // 1000 fails, 500 fails, then 250 works and growth stops below 500.
    expect(failedOnce.map(([f, t]) => t - f + 1n)).toEqual([1_000n, 500n])
  })
})
