import { describe, expect, it } from "vitest"
import { dateTime, day } from "./format"

describe("dates", () => {
  it("formats in UTC with fixed month names", () => {
    expect(dateTime(Date.UTC(2026, 8, 25, 7, 7) / 1000)).toBe("25 Sep, 07:07")
    expect(day("2026-07-07T21:29:23Z")).toBe("7 Jul 2026")
  })
})
