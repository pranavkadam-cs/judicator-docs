/**
 * Existing public Sepolia DocumentNotary deployment.
 * This is a CONTRACT ADDRESS, not a wallet or signing key.
 * Verified by scripts/verify-sepolia-contracts.mjs on chain 11155111.
 *
 * A missing/zero VITE_CONTRACT_ADDRESS should never tell the user to pay to
 * deploy a replacement contract when this verified demo contract exists.
 */
export const DEFAULT_SEPOLIA_NOTARY_ADDRESS =
  "0x8F8be67eBFC758d4423fd51c9281fc410493D348" as const;

export const ZERO_CONTRACT_ADDRESS =
  "0x0000000000000000000000000000000000000000" as const;

/**
 * Respect a valid explicitly configured address (the second documented
 * contract is supported). A blank or zero value uses the existing demo
 * deployment. An invalid nonblank address fails closed rather than silently
 * targeting a different contract.
 */
export function resolveSepoliaNotaryAddress(
  configured: string | undefined | null,
): `0x${string}` {
  const raw = configured?.trim();
  if (!raw || /^0x0{40}$/i.test(raw)) {
    return DEFAULT_SEPOLIA_NOTARY_ADDRESS;
  }
  return /^0x[0-9a-fA-F]{40}$/.test(raw)
    ? (raw as `0x${string}`)
    : ZERO_CONTRACT_ADDRESS;
}
