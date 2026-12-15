/**
 * Vigil.OS — Ethereum / Wagmi / Alchemy configuration
 *
 * Reads from VITE_ environment variables. Missing public Sepolia contract
 * address falls back to the already deployed, read-only-verified demo contract:
 *   VITE_ALCHEMY_RPC_URL  — full Alchemy RPC URL for Sepolia
 *   VITE_ALCHEMY_API_KEY  — Alchemy API key
 *   VITE_ETH_NETWORK      — "sepolia" | "mainnet"
 *   VITE_CHAIN_ID         — 11155111 (Sepolia) | 1 (mainnet)
 *   VITE_CONTRACT_ADDRESS — optional override of the existing Sepolia contract
 */

import { http, createConfig, createStorage } from "wagmi";
import { sepolia, mainnet } from "wagmi/chains";
import { injected, metaMask } from "wagmi/connectors";
import { resolveSepoliaNotaryAddress, ZERO_CONTRACT_ADDRESS } from "./known-contracts";

// ─── Env helpers ──────────────────────────────────────────────

export const ALCHEMY_RPC_URL: string =
  (import.meta.env["VITE_ALCHEMY_RPC_URL"] as string | undefined) ||
  "https://ethereum-sepolia-rpc.publicnode.com";

export const ALCHEMY_API_KEY: string =
  (import.meta.env["VITE_ALCHEMY_API_KEY"] as string | undefined) ?? "";

export const ETH_NETWORK: "sepolia" | "mainnet" =
  ((import.meta.env["VITE_ETH_NETWORK"] as string | undefined) as "sepolia" | "mainnet" | undefined) ?? "sepolia";

export const CHAIN_ID: number =
  Number((import.meta.env["VITE_CHAIN_ID"] as string | undefined) ?? 11155111);

// The original app displayed "Not Deployed" when local .env was absent or
// VITE_CONTRACT_ADDRESS was blank, despite the existing verified Sepolia deploy.
// Use that known contract as the testnet default; never fall back on mainnet.
export const CONTRACT_ADDRESS: `0x${string}` =
  ETH_NETWORK === "sepolia" && CHAIN_ID === sepolia.id
    ? resolveSepoliaNotaryAddress(import.meta.env["VITE_CONTRACT_ADDRESS"] as string | undefined)
    : ZERO_CONTRACT_ADDRESS;

export const isConfigured: boolean =
  ETH_NETWORK === "sepolia" &&
  CHAIN_ID === sepolia.id &&
  CONTRACT_ADDRESS !== ZERO_CONTRACT_ADDRESS;

// ─── Active chain ─────────────────────────────────────────────

export const activeChain = ETH_NETWORK === "mainnet" ? mainnet : sepolia;

export const ETHERSCAN_BASE =
  ETH_NETWORK === "mainnet"
    ? "https://etherscan.io"
    : "https://sepolia.etherscan.io";

export function etherscanTx(txHash: string) {
  return `${ETHERSCAN_BASE}/tx/${txHash}`;
}

export function etherscanAddress(addr: string) {
  return `${ETHERSCAN_BASE}/address/${addr}`;
}

// ─── Wagmi config ─────────────────────────────────────────────

// Always provide transports for both chains to satisfy wagmi's type constraints
const sepoliaTransport = { [sepolia.id]: http(ALCHEMY_RPC_URL) };
const mainnetTransport = { [mainnet.id]: http(ALCHEMY_RPC_URL) };
const chainTransports = ETH_NETWORK === "mainnet"
  ? { ...sepoliaTransport, ...mainnetTransport }
  : { ...mainnetTransport, ...sepoliaTransport };

export const wagmiConfig = createConfig({
  chains: [activeChain],
  // Keep the approved wallet connector in origin-local browser storage so
  // opening another Vigil.OS tab does not require a new connection prompt.
  // Browsers/profiles and embedded previews have independent storage.
  storage: createStorage({
    storage: typeof window === "undefined" ? undefined : window.localStorage,
  }),
  connectors: [
    // Explicit MetaMask first: Brave's built-in injected wallet otherwise
    // competes with the MetaMask extension when connecting.
    metaMask(),
    injected(),
  ],
  transports: chainTransports,
});

