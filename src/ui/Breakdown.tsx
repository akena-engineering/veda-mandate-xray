import { fmt } from "./format"

export type Part = { key: string; className: string; n: number; label: string }

// A proportional bar and its legend, for counts that add up to one whole:
// permissions by kind, or actions by verdict. Empty parts are left out.
// Without a listClass only the bar is drawn.
export function Breakdown({
  parts,
  listClass = "legend",
}: {
  parts: Part[]
  listClass?: string | null
}) {
  const shown = parts.filter((p) => p.n > 0)
  return (
    <>
      <div className="meter" aria-hidden="true">
        {shown.map((p) => (
          <span key={p.key} className={p.className} style={{ flexGrow: p.n }} />
        ))}
      </div>
      {listClass && (
        <ul className={listClass}>
          {shown.map((p) => (
            <li key={p.key}>
              <span className={`dot ${p.className}`} />
              <b>{fmt(p.n)}</b> {p.label}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
