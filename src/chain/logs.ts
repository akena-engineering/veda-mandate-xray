// Fetches logs over a long block range in windows. Nodes cap the range per
// request differently (and time out on busy ranges), so the window halves
// on an error and grows back after successes, but never again to a size
// that already failed.
export const getLogsChunked = async <T>(
  fetchRange: (from: bigint, to: bigint) => Promise<T[]>,
  from: bigint,
  to: bigint,
  {
    initial = 100_000n,
    min = 1_000n,
    onProgress,
  }: {
    initial?: bigint
    min?: bigint
    onProgress?: (done: bigint, total: bigint) => void
  } = {},
): Promise<T[]> => {
  const out: T[] = []
  let window = initial
  // Largest size not yet seen failing.
  let ceiling = initial
  let start = from
  while (start <= to) {
    const end = start + window - 1n > to ? to : start + window - 1n
    try {
      out.push(...(await fetchRange(start, end)))
      onProgress?.(end - from + 1n, to - from + 1n)
      start = end + 1n
      if (window < ceiling)
        // biome-ignore lint/complexity/useMathMinMax: bigint, Math.min doesn't take it
        window = window * 2n > ceiling ? ceiling : window * 2n
    } catch (err) {
      if (window <= min) throw err
      window = window / 2n < min ? min : window / 2n
      ceiling = window
    }
  }
  return out
}
