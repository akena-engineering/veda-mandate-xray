<p align="center">
  <img src="docs/header.svg" alt="Mandate X-ray: every permission a Veda vault's strategist has, next to what it actually did" width="100%" />
</p>

One page that shows what a Veda vault's strategist may do with depositors' money, grouped by where it can go, and what the strategist actually did in the last 30 days. The first vault is ether.fi Liquid ETH.

## Demo

[![Watch the demo](docs/demo-poster.jpg)](docs/demo.mp4)

[Watch the demo (1.3 min, mp4, narrated)](docs/demo.mp4)

## How it works

A BoringVault's manager only runs a call if its Merkle proof leads to the strategist's `manageRoot`. Veda publishes the trees as leaf files in [Veda-Labs/boring-vault](https://github.com/Veda-Labs/boring-vault/tree/main/leafs). The indexer (`scripts/index.ts`) writes one snapshot per vault to `public/data/<slug>.json`, and the page reads only that file.

1. Reads the vault's leaf files at a pinned commit. It recomputes every leaf digest and the root, and keeps only the files that match.
2. Reads `ManageRootUpdated` from the manager since its deploy block and compares each strategist's live root with the published ones (`src/core/mandate.ts` → `rootCheck`).
3. For every `manageVaultWithMerkleVerification` call in the last 30 days, it decodes the calldata, asks the call's decoder for the packed addresses (with the drone target appended, as the manager does) and rebuilds the leaf digest (`src/core/leaf.ts`, `src/core/classify.ts`). Decoders are queried at the latest block: they are pure functions of the calldata, so the answer is the same as when the call ran. A decoder that reverts today is marked can't be verified.
4. Each action is then marked: in the mandate, published with a different decoder, not in the published files (most likely a permission added after the last published tree), or can't be verified. Calls made through another contract can't be checked without tracing. They are counted from `BoringVaultManaged(callsMade)` and shown as not in the transaction input.

The page reads one live value in the browser: the current roots (`src/chain/liveRoots.ts`). Only standard JSON-RPC is used, with no `debug_*` methods.

## Run

Node 24 and pnpm 10.

```bash
pnpm install
pnpm dev                                  # http://localhost:5173
pnpm typecheck && pnpm lint && pnpm test
pnpm index                                # re-index; RPC from ETH_RPC_URL (env or .env.local), else publicnode
```

The indexer asks for `eth_getLogs` in 50k-block windows and shrinks them when the node times out. Finding the deploy block needs archive `eth_getCode`, so it uses a public archive node for that. The first full index takes about 20 minutes. GitHub responses and the root history are cached in `scripts/.cache` (gitignored), so later runs take about 10.

## Not yet

- Other Veda vaults: the indexer takes `--vault <slug>` for any entry in `src/data/vaults.ts`, but the page shows only the first
- Strategists added after the snapshot: the page re-reads live roots only for strategists the snapshot knows, so re-index to pick up new ones
- Tracing calls made through strategist contracts
- Watching `setManageRoot` and publishing the new tree automatically

---

Built by [Akena](https://akena.co). Independent tool, not affiliated with Veda or ether.fi.
