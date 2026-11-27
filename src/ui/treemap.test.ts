import { describe, expect, it } from "vitest"
import { squarify } from "./treemap"

const area = (r: { w: number; h: number }) => r.w * r.h
const at = <T>(xs: T[], i: number): T => {
  const x = xs[i]
  if (x === undefined) throw new Error(`no item ${i}`)
  return x
}

describe("squarify", () => {
  it("fills the box with areas proportional to the values", () => {
    const rects = squarify([6, 6, 4, 3, 2, 2, 1], {
      x: 0,
      y: 0,
      w: 600,
      h: 400,
    })
    const total = rects.reduce((s, r) => s + area(r), 0)
    expect(total).toBeCloseTo(600 * 400, 3)
    expect(area(at(rects, 0)) / area(at(rects, 6))).toBeCloseTo(6, 3)
  })

  it("keeps every rectangle inside the box", () => {
    const rects = squarify([50, 30, 10, 5, 3, 1, 1], {
      x: 10,
      y: 20,
      w: 300,
      h: 200,
    })
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(10 - 1e-9)
      expect(r.y).toBeGreaterThanOrEqual(20 - 1e-9)
      expect(r.x + r.w).toBeLessThanOrEqual(310 + 1e-9)
      expect(r.y + r.h).toBeLessThanOrEqual(220 + 1e-9)
    }
  })

  it("returns rectangles in the input order", () => {
    const rects = squarify([1, 9], { x: 0, y: 0, w: 100, h: 100 })
    expect(area(at(rects, 1))).toBeGreaterThan(area(at(rects, 0)))
  })

  it("keeps aspect ratios reasonable for skewed data", () => {
    const rects = squarify([1134, 568, 257, 98, 54, 50, 41, 39], {
      x: 0,
      y: 0,
      w: 900,
      h: 420,
    })
    const worst = Math.max(
      ...rects.slice(0, 4).map((r) => Math.max(r.w / r.h, r.h / r.w)),
    )
    expect(worst).toBeLessThan(4)
  })

  it("handles empty input and zero values", () => {
    expect(squarify([], { x: 0, y: 0, w: 10, h: 10 })).toEqual([])
    const rects = squarify([0, 5], { x: 0, y: 0, w: 10, h: 10 })
    expect(area(at(rects, 0))).toBe(0)
    expect(area(at(rects, 1))).toBeCloseTo(100, 6)
  })
})
