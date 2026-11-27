import {
  type Address,
  createPublicClient,
  type Hex,
  http,
  parseAbi,
} from "viem"
import { mainnet } from "viem/chains"

const ABI = parseAbi(["function manageRoot(address) view returns (bytes32)"])

// Keyless public RPC, so no RPC key ends up in the browser bundle.
export const PUBLIC_RPC = "https://ethereum-rpc.publicnode.com"

// Re-reads each strategist's root on load, so "live" means now, not the
// snapshot's block.
export const readLiveRoots = async (
  manager: Address,
  strategists: Address[],
  rpcUrl = PUBLIC_RPC,
): Promise<{ block: number; roots: Record<string, Hex> }> => {
  const client = createPublicClient({
    chain: mainnet,
    transport: http(rpcUrl, { timeout: 10_000 }),
  })
  const block = await client.getBlockNumber()
  const values = await Promise.all(
    strategists.map((s) =>
      client.readContract({
        address: manager,
        abi: ABI,
        functionName: "manageRoot",
        args: [s],
        blockNumber: block,
      }),
    ),
  )
  return {
    block: Number(block),
    roots: Object.fromEntries(
      strategists.map((s, i) => [
        s.toLowerCase(),
        (values[i] as Hex).toLowerCase() as Hex,
      ]),
    ),
  }
}
