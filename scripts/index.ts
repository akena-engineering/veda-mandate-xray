// Builds public/data/<vault>.json: Veda's published leaf files for the
// vault's manager (read at one pinned commit and verified by recomputing
// digests and roots), the strategists' live roots and root history, and every
// recent manage call classified against the published mandate.
//
//   pnpm index -- --vault liquid-eth [--days 30]
//
// Logs come from ETH_RPC_URL (env or .env.local) or a public RPC; the
// manager's deploy block comes from an archive-capable public RPC, because
// a pruned endpoint can't serve historical eth_getCode.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import {
  type Address,
  createPublicClient,
  decodeAbiParameters,
  decodeFunctionData,
  getAddress,
  type Hex,
  http,
  type PublicClient,
  parseAbi,
  parseAbiItem,
} from "viem"
import { mainnet } from "viem/chains"
import { z } from "zod"
import { getLogsChunked } from "../src/chain/logs"
import { buildIndex, classify } from "../src/core/classify"
import {
  leafDigest,
  merkleRoot,
  sameAddress,
  withDroneTarget,
} from "../src/core/leaf"
import { isPadding, LeafFile, toLeafRecord } from "../src/data/leafFile"
import {
  type ManageCall,
  type PublishedTree,
  type Strategist,
  type Uninspected,
  VaultSnapshot,
} from "../src/data/snapshot"
import { VAULTS } from "../src/data/vaults"

const here = dirname(fileURLToPath(import.meta.url))
const CACHE = join(here, ".cache")
const REPO = "Veda-Labs/boring-vault"
const BLOCKS_PER_DAY = 7_200n

const arg = (name: string, fallback?: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : fallback
}
const slug = arg("vault", "liquid-eth")
const days = BigInt(arg("days", "30") ?? "30")
const config = VAULTS.find((v) => v.slug === slug)
if (!config) throw new Error(`Unknown vault "${slug}"`)

const logsRpc = process.env.ETH_RPC_URL ?? "https://ethereum-rpc.publicnode.com"
const archiveRpc = "https://eth.drpc.org"
const chain: PublicClient = createPublicClient({
  chain: mainnet,
  // No transport retries: getLogsChunked shrinks the window on errors.
  transport: http(logsRpc, { retryCount: 0, timeout: 30_000 }),
  batch: { multicall: true },
})
const archive: PublicClient = createPublicClient({
  chain: mainnet,
  transport: http(archiveRpc, { retryCount: 3, timeout: 15_000 }),
})
const log = (...a: unknown[]) => console.log("[index]", ...a)
const progress = (label: string) => {
  let last = -1
  return (done: bigint, total: bigint) => {
    const pct = Number((done * 100n) / total)
    if (pct >= last + 10 || pct === 100) {
      last = pct
      log(`${label}: ${pct}%`)
    }
  }
}

const MANAGER_ABI = parseAbi([
  "function manageRoot(address) view returns (bytes32)",
  "function manageVaultWithMerkleVerification(bytes32[][] manageProofs, address[] decodersAndSanitizers, address[] targets, bytes[] targetData, uint256[] values)",
])
const ROOT_UPDATED = parseAbiItem(
  "event ManageRootUpdated(address indexed strategist, bytes32 oldRoot, bytes32 newRoot)",
)
const MANAGED = parseAbiItem("event BoringVaultManaged(uint256 callsMade)")
const VAULT_ABI = parseAbi([
  "function totalSupply() view returns (uint256)",
  "function decimals() view returns (uint8)",
])
const ACCOUNTANT_ABI = parseAbi(["function getRate() view returns (uint256)"])

// --- GitHub ---------------------------------------------------------------

const github = async <T>(path: string): Promise<T> => {
  const res = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    headers: { "user-agent": "mandate-xray" },
  })
  if (!res.ok) throw new Error(`GitHub ${path}: HTTP ${res.status}`)
  return (await res.json()) as T
}

// Blobs are content-addressed, so a cache keyed by blob sha never goes stale.
const blob = async (sha: string, url: string): Promise<string> => {
  const path = join(CACHE, "blobs", `${sha}.json`)
  if (existsSync(path)) return readFileSync(path, "utf8")
  const res = await fetch(url, { headers: { "user-agent": "mandate-xray" } })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  const body = await res.text()
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, body)
  return body
}

const isMainnetFile = (path: string) =>
  path.startsWith("leafs/Mainnet/") || /^leafs\/Mainnet[^/]*\.json$/.test(path)

// Every leaf file for this vault's manager, all read at one pinned commit.
const publishedTrees = async (): Promise<{
  commit: string
  trees: PublishedTree[]
  accountant?: string
}> => {
  const head = await github<{ sha: string }>("commits/main")
  const tree = await github<{ tree: { path: string; sha: string }[] }>(
    `git/trees/${head.sha}?recursive=1`,
  )
  const files = tree.tree.filter(
    (t) =>
      t.path.startsWith("leafs/") &&
      t.path.endsWith(".json") &&
      isMainnetFile(t.path),
  )
  log(`${files.length} mainnet leaf files at ${REPO}@${head.sha.slice(0, 7)}`)
  const trees: PublishedTree[] = []
  let accountant: string | undefined
  for (const f of files) {
    const raw = await blob(
      f.sha,
      `https://raw.githubusercontent.com/${REPO}/${head.sha}/${f.path}`,
    )
    const parsed = LeafFile.safeParse(JSON.parse(raw))
    if (!parsed.success) continue
    const file = parsed.data
    if (
      !sameAddress(file.metadata.ManagerAddress, config.manager) ||
      !sameAddress(file.metadata.BoringVaultAddress, config.vault)
    ) {
      continue
    }
    accountant ??= file.metadata.AccountantAddress
    const real = file.leafs.filter((l) => !isPadding(l)).map(toLeafRecord)
    const digestsRecomputed = real.every((l) => leafDigest(l) === l.digest)
    const rootRecomputed =
      merkleRoot(file.leafs.map((l) => l.LeafDigest)) ===
      file.metadata.ManageRoot
    const commits = await github<
      { sha: string; commit: { committer: { date: string } } }[]
    >(`commits?path=${encodeURIComponent(f.path)}&sha=${head.sha}&per_page=1`)
    const last = commits[0]
    trees.push({
      file: f.path,
      commit: last?.sha.slice(0, 7) ?? "unknown",
      committedAt: last?.commit.committer.date ?? "",
      root: file.metadata.ManageRoot,
      rootRecomputed,
      digestsRecomputed,
      leaves: real,
    })
    log(
      `published ${f.path}: ${real.length} leaves, root ${file.metadata.ManageRoot.slice(0, 10)}…`,
      `digests ${digestsRecomputed ? "✓" : "✗"} root ${rootRecomputed ? "✓" : "✗"}`,
    )
  }
  return { commit: head.sha, trees, ...(accountant ? { accountant } : {}) }
}

// --- chain ----------------------------------------------------------------

// First block where the manager has code, by binary search on an archive node.
const deployBlock = async (head: bigint): Promise<bigint> => {
  let lo = 15_000_000n
  let hi = head
  while (lo < hi) {
    const mid = (lo + hi) / 2n
    const code = await archive.getCode({
      address: config.manager,
      blockNumber: mid,
    })
    if (code && code !== "0x") hi = mid
    else lo = mid + 1n
  }
  return lo
}

const blockTime = new Map<bigint, number>()
const timeOf = async (block: bigint) => {
  const t = blockTime.get(block)
  if (t !== undefined) return t
  const b = await chain.getBlock({ blockNumber: block })
  blockTime.set(block, Number(b.timestamp))
  return Number(b.timestamp)
}

// The decoder returns the call's address arguments as abi-encoded `bytes`.
// Decoders are pure, so asking at the latest block is fine.
const packed = new Map<string, Hex | null>()
const packedArgs = async (decoder: Address, data: Hex): Promise<Hex | null> => {
  const key = `${decoder}:${data}`
  if (packed.has(key)) return packed.get(key) ?? null
  let value: Hex | null = null
  try {
    const res = await chain.call({ to: decoder, data })
    if (res.data) value = decodeAbiParameters([{ type: "bytes" }], res.data)[0]
  } catch {
    value = null
  }
  packed.set(key, value)
  return value
}

// Root history only grows, so it is cached and extended on later runs.
const RootLog = z.object({
  strategist: z.string(),
  root: z.string(),
  block: z.number(),
  tx: z.string(),
})
const RootCache = z.object({ toBlock: z.number(), logs: z.array(RootLog) })
type RootLog = z.infer<typeof RootLog>

const rootHistory = async (head: bigint): Promise<RootLog[]> => {
  const path = join(CACHE, `roots-${config.manager.toLowerCase()}.json`)
  const cached = existsSync(path)
    ? RootCache.parse(JSON.parse(readFileSync(path, "utf8")))
    : null
  const from = cached ? BigInt(cached.toBlock + 1) : await deployBlock(head)
  log(
    cached
      ? `root history cached to block ${cached.toBlock}`
      : `manager deployed at block ${from}`,
  )
  const fresh = await getLogsChunked(
    (fromBlock, toBlock) =>
      chain.getLogs({
        address: config.manager,
        event: ROOT_UPDATED,
        fromBlock,
        toBlock,
      }),
    from,
    head,
    { initial: 50_000n, onProgress: progress("root history") },
  )
  const logs = [
    ...(cached?.logs ?? []),
    ...fresh.map((l) => ({
      strategist: (l.args.strategist as string).toLowerCase(),
      root: (l.args.newRoot as string).toLowerCase(),
      block: Number(l.blockNumber),
      tx: l.transactionHash,
    })),
  ]
  mkdirSync(CACHE, { recursive: true })
  writeFileSync(path, JSON.stringify({ toBlock: Number(head), logs }))
  return logs
}

const main = async () => {
  const { commit, trees: published, accountant } = await publishedTrees()
  if (published.length === 0)
    throw new Error("No published leaf files for this manager")
  // Only files that recompute are trusted for matching.
  const index = buildIndex(
    published.filter((p) => p.rootRecomputed && p.digestsRecomputed),
  )

  const head = await chain.getBlockNumber()
  log(`head ${head} via ${new URL(logsRpc).host}`)
  const rootLogs = await rootHistory(head)
  log(`${rootLogs.length} ManageRootUpdated events`)

  const fromBlock = head - days * BLOCKS_PER_DAY
  const managedLogs = await getLogsChunked(
    (from, to) =>
      chain.getLogs({
        address: config.manager,
        event: MANAGED,
        fromBlock: from,
        toBlock: to,
      }),
    fromBlock,
    head,
    { initial: 50_000n, onProgress: progress("manage calls") },
  )
  // BoringVaultManaged(callsMade) per transaction: what actually ran,
  // including nested invocations the transaction input doesn't show.
  const callsMade = new Map<Hex, number>()
  for (const l of managedLogs) {
    callsMade.set(
      l.transactionHash,
      (callsMade.get(l.transactionHash) ?? 0) + Number(l.args.callsMade ?? 0n),
    )
  }
  const txHashes = [...callsMade.keys()]
  log(
    `${managedLogs.length} manage events in ${txHashes.length} txs over ${days} days`,
  )

  const calls: ManageCall[] = []
  const uninspected: Uninspected[] = []
  const senders = new Set<string>()
  for (const [n, hash] of txHashes.entries()) {
    const tx = await chain.getTransaction({ hash })
    const made = callsMade.get(hash) ?? 0
    const where = {
      tx: hash,
      at: await timeOf(tx.blockNumber),
      block: Number(tx.blockNumber),
      txIndex: tx.transactionIndex ?? 0,
    }
    if (!tx.to || !sameAddress(tx.to, config.manager)) {
      // Called through another contract: the actions can be counted, not seen.
      uninspected.push({
        ...where,
        via: getAddress(tx.to ?? config.manager),
        actions: made,
        reason: "indirect",
      })
      continue
    }
    senders.add(tx.from.toLowerCase())
    const { args } = decodeFunctionData({ abi: MANAGER_ABI, data: tx.input })
    const [, decoders, targets, datas, values] = args as readonly [
      readonly (readonly Hex[])[],
      readonly Address[],
      readonly Address[],
      readonly Hex[],
      readonly bigint[],
    ]
    for (let i = 0; i < targets.length; i++) {
      const data = datas[i] as Hex
      const raw = await packedArgs(decoders[i] as Address, data)
      const facts = {
        target: getAddress(targets[i] as Address),
        selector: data.slice(0, 10).toLowerCase() as Hex,
        decoder: getAddress(decoders[i] as Address),
        valueNonZero: (values[i] ?? 0n) > 0n,
        // The manager appends a drone's target before hashing.
        packedArgs: raw === null ? null : withDroneTarget(raw, data),
        indirect: false,
      }
      calls.push({
        ...where,
        strategist: getAddress(tx.from),
        index: i,
        target: facts.target,
        selector: facts.selector,
        decoder: facts.decoder,
        value: (values[i] ?? 0n).toString(),
        ...classify(facts, index),
      })
    }
    if (made > targets.length) {
      // Nested invocations (e.g. a flash-loan callback) ran more actions than
      // the top-level input holds.
      uninspected.push({
        ...where,
        via: getAddress(config.manager),
        actions: made - targets.length,
        reason: "nested",
      })
    }
    if ((n + 1) % 10 === 0) log(`decoded ${n + 1}/${txHashes.length} txs`)
  }

  const strategistSet = new Set([
    ...rootLogs.map((l) => l.strategist),
    ...senders,
  ])
  const strategists: Strategist[] = []
  for (const s of strategistSet) {
    const address = getAddress(s)
    const liveRoot = (await chain.readContract({
      address: config.manager,
      abi: MANAGER_ABI,
      functionName: "manageRoot",
      args: [address],
      // Same block as the root history, so the snapshot is consistent.
      blockNumber: head,
    })) as Hex
    const history = []
    for (const l of rootLogs.filter((r) => r.strategist === s)) {
      history.push({
        root: l.root as Hex,
        at: await timeOf(BigInt(l.block)),
        block: l.block,
        tx: l.tx as Hex,
      })
    }
    strategists.push({
      address,
      liveRoot: liveRoot.toLowerCase() as Hex,
      history,
      active: senders.has(s),
    })
  }

  // Assets held, in the base asset: shares × accountant rate.
  let tvl: { amount: string; decimals: number } | undefined
  if (accountant) {
    const [supply, decimals, rate] = await Promise.all([
      chain.readContract({
        address: config.vault,
        abi: VAULT_ABI,
        functionName: "totalSupply",
        blockNumber: head,
      }),
      chain.readContract({
        address: config.vault,
        abi: VAULT_ABI,
        functionName: "decimals",
        blockNumber: head,
      }),
      chain.readContract({
        address: getAddress(accountant),
        abi: ACCOUNTANT_ABI,
        functionName: "getRate",
        blockNumber: head,
      }),
    ])
    tvl = {
      amount: ((supply * rate) / 10n ** BigInt(decimals)).toString(),
      decimals,
    }
  }

  const snapshot = VaultSnapshot.parse({
    slug: config.slug,
    name: config.name,
    vault: config.vault,
    manager: config.manager,
    baseSymbol: config.baseSymbol,
    tvl,
    indexedBlock: Number(head),
    indexedAt: Math.floor(Date.now() / 1000),
    fromBlock: Number(fromBlock),
    published,
    strategists,
    calls: calls.sort(
      (a, b) => b.block - a.block || b.txIndex - a.txIndex || a.index - b.index,
    ),
    uninspected: uninspected.sort(
      (a, b) => b.block - a.block || b.txIndex - a.txIndex,
    ),
    repoCommit: commit,
  })
  const out = join(here, "..", "public", "data", `${config.slug}.json`)
  writeFileSync(out, `${JSON.stringify(snapshot)}\n`)

  const count = (s: string) => calls.filter((c) => c.status === s).length
  log(
    `wrote ${out}: ${calls.length} decoded actions`,
    `exact ${count("exact")}, stale-decoder ${count("stale-decoder")}, unknown ${count("unknown")},`,
    `not-verifiable ${count("not-verifiable")};`,
    `uninspected ${uninspected.reduce((n, u) => n + u.actions, 0)} actions in ${uninspected.length} entries`,
  )
  for (const s of strategists) {
    const pub = published.find((p) => p.root === s.liveRoot)
    log(
      `strategist ${s.address} ${s.active ? "(active)" : ""} live root ${s.liveRoot.slice(0, 10)}… ${pub ? `= ${pub.file}` : "not in any published file"}`,
    )
  }
}

await main()
