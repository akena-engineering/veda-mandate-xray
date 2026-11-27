import { useEffect, useMemo, useState } from "react"
import type { Hex } from "viem"
import { readLiveRoots } from "./chain/liveRoots"
import { mandateMap, type RiskClass, rootCheck } from "./core/mandate"
import {
  activitySummary,
  allLeaves,
  mandateSummary,
  rootFinding,
  rootTimeline,
  selectorNames,
} from "./core/summary"
import { parseSnapshot, type VaultSnapshot } from "./data/snapshot"
import { VAULTS } from "./data/vaults"
import { Activity } from "./ui/Activity"
import { fmt, RISK_LABEL, units } from "./ui/format"
import { GroupPanel } from "./ui/GroupPanel"
import { Hero } from "./ui/Hero"
import { MandateMap } from "./ui/MandateMap"
import { RootPanel } from "./ui/RootPanel"
import { riskTile, toTiles } from "./ui/tiles"

const VAULT = VAULTS[0] as (typeof VAULTS)[number]

type Load =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; snapshot: VaultSnapshot }

export default function App() {
  const [load, setLoad] = useState<Load>({ state: "loading" })

  useEffect(() => {
    fetch(`/data/${VAULT.slug}.json`)
      .then((r) => {
        if (!r.ok)
          throw new Error(
            `No snapshot for ${VAULT.name} yet (HTTP ${r.status}). Run pnpm index.`,
          )
        return r.json()
      })
      .then((json) =>
        setLoad({ state: "ready", snapshot: parseSnapshot(json) }),
      )
      .catch((err: unknown) =>
        setLoad({
          state: "error",
          message: err instanceof Error ? err.message : String(err),
        }),
      )
  }, [])

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">Mandate X-ray</span>
          <span className="brand-for">for Veda vaults</span>
        </div>
        {load.state === "ready" && (
          <span className="indexed">
            {load.snapshot.name} · indexed at block{" "}
            {fmt(load.snapshot.indexedBlock)}
          </span>
        )}
      </header>
      {load.state === "loading" && (
        <p className="state">Loading the mandate…</p>
      )}
      {load.state === "error" && <p className="state">{load.message}</p>}
      {load.state === "ready" && <Report snapshot={load.snapshot} />}
      <footer className="footer">
        Built by <a href="https://akena.co">Akena</a>. Independent tool, not
        affiliated with Veda or ether.fi. Data: Veda's public leaf files and
        Ethereum mainnet.
      </footer>
    </div>
  )
}

function Report({ snapshot }: { snapshot: VaultSnapshot }) {
  // Only files whose digests and root recompute count as published, for the
  // map and totals as well as for the root check.
  const verified = useMemo(
    () =>
      snapshot.published.filter((p) => p.rootRecomputed && p.digestsRecomputed),
    [snapshot],
  )
  const leaves = useMemo(() => allLeaves(verified), [verified])
  const tiles = useMemo(() => toTiles(mandateMap(leaves)), [leaves])
  const mandate = useMemo(() => mandateSummary(leaves), [leaves])
  const activity = useMemo(
    () => activitySummary(snapshot.calls, snapshot.uninspected),
    [snapshot],
  )
  const days = Math.round((snapshot.indexedBlock - snapshot.fromBlock) / 7_200)

  const [selected, setSelected] = useState<string | null>(
    tiles[0]?.name ?? null,
  )
  const [risk, setRisk] = useState<RiskClass | null>(null)
  // A risk filter with no tile picked shows that kind across every
  // counterparty; otherwise the picked tile (the largest by default).
  const picked = tiles.find((t) => t.name === selected)
  const tile =
    picked ?? (risk ? riskTile(leaves, risk, RISK_LABEL[risk]) : tiles[0])

  const [live, setLive] = useState<{
    block: number
    roots: Record<string, Hex>
  } | null>(null)
  useEffect(() => {
    readLiveRoots(
      snapshot.manager,
      snapshot.strategists.map((s) => s.address),
    )
      .then(setLive)
      .catch(() => setLive(null))
  }, [snapshot])

  const publishedRoots = verified.map((p) => p.root)
  const ZERO = `0x${"0".repeat(64)}`
  // The root each strategist holds now: the live read when it landed,
  // otherwise the snapshot's.
  const current = snapshot.strategists.map((s) => ({
    s,
    root: live?.roots[s.address.toLowerCase()] ?? s.liveRoot,
  }))
  // Active strategist first, then the others that hold a root now.
  const shown = current
    .filter(({ s, root }) => s.active || root !== ZERO)
    .sort((a, b) => Number(b.s.active) - Number(a.s.active))
  const roots = rootCheck(
    shown.map(({ s, root }) => ({ address: s.address, liveRoot: root })),
    verified,
  ).map((r, i) => {
    const row = shown[i]
    if (!row) return r
    // Dates come from the snapshot's history, so they only describe the root
    // if it hasn't changed since.
    return row.root === row.s.liveRoot
      ? { ...r, ...rootTimeline(row.s, publishedRoots) }
      : { ...r, changedAfterSnapshot: true }
  })
  const names = useMemo(() => selectorNames(leaves), [leaves])

  return (
    <main className="page">
      <Hero
        name={snapshot.name}
        held={
          snapshot.tvl
            ? `${units(snapshot.tvl.amount, snapshot.tvl.decimals)} ${snapshot.baseSymbol}`
            : null
        }
        mandate={mandate}
        activity={activity}
        days={days}
        finding={rootFinding(roots)}
      />

      <section className="section" aria-labelledby="map-h">
        <div className="section-head">
          <h2 id="map-h">The mandate, by where the money can go</h2>
          <p>
            Each tile is a counterparty, sized by how many permissions point at
            it. The stripe shows what kind of permissions they are.
          </p>
        </div>
        <div className="map-layout">
          <MandateMap
            tiles={tiles}
            selected={picked?.name ?? null}
            risk={risk}
            onSelect={setSelected}
            onRisk={(r) => {
              setRisk(r)
              setSelected(null)
            }}
          />
          {tile && (
            <GroupPanel
              key={tile.name}
              tile={tile}
              risk={risk}
              showCounterparty={!picked}
            />
          )}
        </div>
      </section>

      <section className="section" aria-labelledby="activity-h">
        <div className="section-head">
          <h2 id="activity-h">What the strategist actually did</h2>
          <p>
            Each call in a manage transaction, checked against the published
            mandate by recomputing its leaf digest from the calldata and the
            decoder's answer.
          </p>
        </div>
        <Activity
          calls={snapshot.calls}
          uninspected={snapshot.uninspected}
          summary={activity}
          days={days}
          names={names}
        />
      </section>

      <section className="section" aria-labelledby="roots-h">
        <div className="section-head">
          <h2 id="roots-h">Is the public mandate the live one?</h2>
          <p>
            The manager stores one Merkle root per strategist. A depositor can
            only verify a root whose leaf file is public.
          </p>
        </div>
        <RootPanel
          published={snapshot.published}
          roots={roots}
          liveBlock={live?.block ?? null}
        />
      </section>
    </main>
  )
}
