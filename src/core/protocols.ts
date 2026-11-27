// Names for the counterparties that appear in Liquid ETH's published
// mandate, checked against Veda's own leaf descriptions (2026-11-04).
// Covers the top ~40 contracts (≈ 85 % of leaves); the rest show
// a short address. Extend when more vaults are indexed.
const BOOK: Record<string, string> = {
  // Swaps and aggregators
  "0xcf5540fffcdc3d510b18bfca6d2b9987b0772559": "Odos",
  "0x1111111254eeb25477b68fb85ed929f73a960582": "1inch",
  "0xcbbcc9d3dca889aa2692a72add2107ef05bd716e": "ether.fi swapper",
  "0xe592427a0aece92de3edee1f18e0157c05861564": "Uniswap V3",
  "0xc36442b4a4522e871399cd717abdd847ab11fe88": "Uniswap V3",
  "0x13f4ea83d0bd40e75c8222255bc855a974568dd4": "PancakeSwap V3",
  "0x46a15b0b27311cedf172ab29e4f4766fbe7f4364": "PancakeSwap V3",
  "0x556b9306565093c855aea9ae92a594704c2cd59e": "PancakeSwap V3",
  // Pendle
  "0x888888888889758f76e7103c6cbf23abbf58f946": "Pendle",
  "0x000000000000c9b3e2c3ec88b1b4c0cd853f4321": "Pendle",
  // Lending
  "0x87870bca3f3fd6335c3f4ce8392d69350b4fa4e2": "Aave V3",
  "0x4e033931ad43597d96d6bcc25c280717730b58b1": "Aave V3",
  "0xbbbbbbbbbb9cc5e90e3b3af64bdaf62c37eeffcb": "Morpho",
  "0xc13e21b648a5ee794902342038ff3adab66be987": "SparkLend",
  "0xf8b2c637a68cf6a17b1df9f8992eebeff63d2dff": "Dolomite",
  // ether.fi core and vaults
  "0x308861a430be4cce5502d0a12724771fc6daf216": "ether.fi",
  "0x35fa164735182de50811e8e2e824cfb9b6118ac2": "ether.fi",
  "0xcd5fe23c85820f7b72d0926fc9b05b43e359b7ee": "ether.fi",
  "0x929b44db23740e65df3a81ea4aab716af1b88474": "ether.fi vaults",
  "0x99de9e5a3ec2750a6983c8732e6e795a35e7b861": "ether.fi vaults",
  "0x739a1effaddb0b07ef1284598819232df4fd8d16": "ether.fi vaults",
  "0xd445c65e4821dbd4ed0114ecdf6325c69fad7653": "ether.fi vaults",
  // ITB position managers
  "0x778ac5d0ee062502fadaa2d300a51de0869f7995": "ITB position managers",
  "0xa40afb15275a94f64af37c0ceaaaa45cb568a361": "ITB position managers",
  "0x2a601fc6c0cb854fda82715e49ab04c5340a0396": "ITB position managers",
  "0x774a82afadb5a63d92b980d179d8b0f2e6d577a0": "ITB position managers",
  "0xb5204c5ee9549ba053cd482813b4fa167805dc93": "ITB position managers",
  "0xc1d4e31c05457f7a87f49e0ef556977e9e216250": "ITB position managers",
  "0xc4f5ee078a1c4da280330546c29840d45ab32753": "ITB position managers",
  "0x572f323aa330b467c356c5a30bf9a20480f4fd52": "ITB position managers",
  // Bridges
  "0xcd2eb13d6831d4602d80e5db9230a57596cdca63": "LayerZero",
  "0x72ce9c846789fdb6fc1f34ac4ad25dd9ef7031ef": "Arbitrum bridge",
  // Other venues
  "0x0a42b2f3a0d54157dbd7cc346335a4f1909fc02c": "Veda drone",
  "0x52e523b849c584f86bf460a3cf2962b118ce2506": "Withdraw queue",
  "0x38d43a6cb8da0e855a42fb6b0733a0498531d774": "Swell",
  "0xcccc62962d17b8914c62d74ffb843d73b2a3cccc": "Cap (cUSD)",
  "0x1202f5c7b4b9e47a1a484e8b270be34dbbc75055": "Resolv",
  // Strategist contract that calls the manager for an automated strategy.
  "0x607d0c7e3578802eb46d388cb86cfba8ff657306": "strategist contract",
}

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

export const protocolName = (address: string): string | undefined =>
  BOOK[address.toLowerCase()]
