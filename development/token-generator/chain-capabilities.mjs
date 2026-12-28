/**
 * Chain and operating-mode registry for NOVA Token Composer.
 * Only adapters with a real configuration path may be selected.
 * Candidate entries are visible as roadmap coverage, never as working adapters.
 */
export const OPERATING_MODES = Object.freeze([
  { id:"mainnet", label:"Mainnet", description:"Real assets and production networks." },
  { id:"testnet", label:"Testnet", description:"Public test networks with valueless test assets." },
  { id:"devnet", label:"DevNet", description:"Development networks and integration testing." }
]);

export const CHAIN_ADAPTERS = Object.freeze([
  {
    id:"solana", label:"Solana", family:"account-based", status:"partial", statusLabel:"PARTIAL · DEVNET TEST ISSUANCE",
    selectable:true,
    networks:Object.freeze({ mainnet:"solana-mainnet-beta", testnet:"solana-testnet", devnet:"solana-devnet" }),
    networkCapabilities:Object.freeze({
      mainnet:"read-only-gateway-pending-provider",
      testnet:"configuration-only",
      devnet:"gated-classic-spl-issuance-and-additional-mint"
    }),
    tokenStandards:["Classic SPL Token"],
    note:"DevNet supports gated Classic SPL + Metaplex creation and conditional additional minting. Mainnet has a read-only gateway implementation awaiting private provider configuration and qualification; Testnet is configuration-only."
  },
  { id:"ethereum", label:"Ethereum", family:"evm", status:"candidate", selectable:false, networks:{}, tokenStandards:["ERC-20 candidate"], note:"Adapter, standard, wallet, fee, deployment and verification paths require qualification." },
  { id:"bnb-smart-chain", label:"BNB Smart Chain", family:"evm", status:"candidate", selectable:false, networks:{}, tokenStandards:["BEP-20 / ERC-20-compatible candidate"], note:"Adapter and network-specific behavior require qualification." },
  { id:"polygon", label:"Polygon", family:"evm", status:"candidate", selectable:false, networks:{}, tokenStandards:["ERC-20-compatible candidate"], note:"Adapter and network-specific behavior require qualification." },
  { id:"avalanche", label:"Avalanche", family:"evm", status:"candidate", selectable:false, networks:{}, tokenStandards:["ERC-20-compatible candidate"], note:"Adapter and network-specific behavior require qualification." },
  { id:"tron", label:"TRON", family:"account-based", status:"candidate", selectable:false, networks:{}, tokenStandards:["TRC-20 candidate"], note:"Adapter, wallet, fee, deployment and verification paths require qualification." },
  { id:"bitcoin", label:"Bitcoin", family:"utxo", status:"research-required", selectable:false, networks:{}, tokenStandards:["UTXO/protocol-specific asset models"], note:"A distinct UTXO model; never present as ERC-20 or SPL." }
]);

export function getChainAdapter(chainId) {
  return CHAIN_ADAPTERS.find((item) => item.id === chainId) ?? null;
}

export function getNetworkId(chainId, mode) {
  if (!OPERATING_MODES.some((item) => item.id === mode)) return null;
  const adapter = getChainAdapter(chainId);
  if (!adapter?.selectable) return null;
  return adapter.networks[mode] ?? null;
}

export function getSelectableChains() {
  return CHAIN_ADAPTERS.filter((item) => item.selectable);
}

export function getCandidateChains() {
  return CHAIN_ADAPTERS.filter((item) => !item.selectable);
}

export function getNetworkCapability(chainId, mode) {
  if (!OPERATING_MODES.some((item) => item.id === mode)) return null;
  const adapter = getChainAdapter(chainId);
  if (!adapter?.selectable) return null;
  return adapter.networkCapabilities?.[mode] ?? null;
}
