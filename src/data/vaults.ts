import type { Address } from "viem"

export type VaultConfig = {
  slug: string
  name: string
  vault: Address
  manager: Address
  baseSymbol: string
}

// Mainnet Veda vaults whose live manager has published leaf files.
// One vault for now: the page shows the first entry.
export const VAULTS: VaultConfig[] = [
  {
    slug: "liquid-eth",
    name: "ether.fi Liquid ETH",
    vault: "0xf0bb20865277aBd641a307eCe5Ee04E79073416C",
    manager: "0xf9f7969C357ce6dfd7973098Ea0D57173592bCCa",
    baseSymbol: "ETH",
  },
]
