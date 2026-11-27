export type Rect = { x: number; y: number; w: number; h: number }

// Squarified treemap (Bruls, Huijsing, van Wijk 2000). Returns one rectangle
// per value, in input order, tiling `box` with areas proportional to values.
export const squarify = (values: number[], box: Rect): Rect[] => {
  const total = values.reduce((s, v) => s + Math.max(v, 0), 0)
  const out: Rect[] = values.map(() => ({ x: box.x, y: box.y, w: 0, h: 0 }))
  if (total === 0) return out

  const scale = (box.w * box.h) / total
  // Lay out largest first, then map back to the caller's order.
  const items = values
    .map((v, i) => ({ i, a: Math.max(v, 0) * scale }))
    .filter((it) => it.a > 0)
    .sort((p, q) => q.a - p.a)

  let free = { ...box }
  const worst = (row: number[], side: number) => {
    const s = row.reduce((a, b) => a + b, 0)
    const max = Math.max(...row)
    const min = Math.min(...row)
    return Math.max(
      (side * side * max) / (s * s),
      (s * s) / (side * side * min),
    )
  }

  let row: typeof items = []
  const placeRow = () => {
    const sum = row.reduce((s, it) => s + it.a, 0)
    const horizontal = free.w >= free.h
    const thickness = horizontal ? sum / free.h : sum / free.w
    let offset = 0
    for (const it of row) {
      const length = it.a / thickness
      out[it.i] = horizontal
        ? { x: free.x, y: free.y + offset, w: thickness, h: length }
        : { x: free.x + offset, y: free.y, w: length, h: thickness }
      offset += length
    }
    free = horizontal
      ? { x: free.x + thickness, y: free.y, w: free.w - thickness, h: free.h }
      : { x: free.x, y: free.y + thickness, w: free.w, h: free.h - thickness }
    row = []
  }

  for (const it of items) {
    const side = Math.min(free.w, free.h)
    const current = row.map((r) => r.a)
    if (
      row.length === 0 ||
      worst([...current, it.a], side) <= worst(current, side)
    ) {
      row.push(it)
    } else {
      placeRow()
      row.push(it)
    }
  }
  if (row.length > 0) placeRow()
  return out
}
