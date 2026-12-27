/**
 * Deterministic, dependency-free configuration validation for the Solana
 * configuration preview. The network is supplied by the mode selector.
 *
 * This module does not construct SDK instructions, connect wallets, sign,
 * send, or broadcast transactions.
 */
export const MAX_U64 = (1n << 64n) - 1n;
export const MAX_DECIMALS_MVP = 9;
export const TOKEN_PROGRAM_LABEL = "Solana Token Program (classic SPL)";
export const SUPPORTED_SOLANA_NETWORKS = Object.freeze([
  "solana-mainnet-beta",
  "solana-testnet",
  "solana-devnet"
]);

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BASE58_INDEX = new Map([...BASE58_ALPHABET].map((character, index) => [character, index]));

/** Check that a string is the canonical Base58 encoding of a 32-byte Solana address. */
export function isValidSolanaPublicKey(value) {
  if (typeof value !== "string" || value.length < 32 || value.length > 44
    || !/^[1-9A-HJ-NP-Za-km-z]+$/.test(value)) return false;
  let decoded = 0n;
  for (const character of value) {
    const digit = BASE58_INDEX.get(character);
    if (digit === undefined) return false;
    decoded = decoded * 58n + BigInt(digit);
  }
  let decodedBytes = 0;
  while (decoded > 0n) {
    decoded >>= 8n;
    decodedBytes += 1;
  }
  let leadingZeroBytes = 0;
  while (leadingZeroBytes < value.length && value[leadingZeroBytes] === "1") {
    leadingZeroBytes += 1;
  }
  return leadingZeroBytes + decodedBytes === 32;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseSupplyText(value) {
  if (typeof value !== "string") throw new TypeError("Initial supply must be entered as text to preserve exact precision.");
  const text = value.trim();
  if (!text) throw new Error("Enter an initial supply.");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) {
    throw new Error("Use digits and an optional decimal point. Thousands separators must be groups of three.");
  }
  return text.replaceAll(",", "");
}

/** Convert an amount to exact base units; no floating-point arithmetic is used. */
export function parseInitialSupply(value, decimals) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > MAX_DECIMALS_MVP) {
    throw new RangeError(`Decimals must be an integer from 0 to ${MAX_DECIMALS_MVP} in this MVP.`);
  }
  const normalized = parseSupplyText(value);
  const [whole, fraction = ""] = normalized.split(".");
  if (fraction.length > decimals) {
    throw new Error(`Initial supply has ${fraction.length} fractional digits but the selected token has only ${decimals} decimals.`);
  }
  const scale = 10n ** BigInt(decimals);
  const fractionalUnits = fraction ? BigInt(fraction.padEnd(decimals, "0")) : 0n;
  const baseUnits = BigInt(whole) * scale + fractionalUnits;
  if (baseUnits > MAX_U64) {
    throw new RangeError("Initial supply exceeds Solana's u64 maximum in base units for the selected decimals.");
  }
  return { normalized, baseUnits: baseUnits.toString(), displayAmount: normalized, decimals };
}

export function validateTokenConfiguration(input) {
  const errors = [];
  const warnings = [];
  if (!isPlainObject(input)) {
    return { ok: false, errors: ["Token configuration must be an object."], warnings: [], config: null, supply: null };
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const symbol = typeof input.symbol === "string" ? input.symbol.trim().toUpperCase() : "";
  const decimals = input.decimals;
  const initialSupply = typeof input.initialSupply === "string" ? input.initialSupply : "";
  const mintAuthorityPolicy = input.mintAuthorityPolicy;
  const freezeAuthority = input.freezeAuthority;
  const metadataUri = typeof input.metadataUri === "string" ? input.metadataUri.trim() : "";
  const recipientInput = input.initialRecipientAddress ?? "";
  const initialRecipientAddress = typeof recipientInput === "string" ? recipientInput.trim() : "";
  const network = input.network ?? "solana-mainnet-beta";
  if (!SUPPORTED_SOLANA_NETWORKS.includes(network)) errors.push("Choose a supported Solana network for the selected operating mode.");

  if (!name) errors.push("Token name is required.");
  if (new TextEncoder().encode(name).length > 32) errors.push("Token name must use no more than 32 UTF-8 bytes for on-chain metadata.");
  if (/[\u0000-\u001f\u007f]/.test(name)) errors.push("Token name cannot contain control characters.");
  if (metadataUri) {
    try {
      const uri = new URL(metadataUri);
      if (uri.protocol !== "https:" || uri.username || uri.password || /[\u0000-\u001f\u007f]/.test(metadataUri)) {
        errors.push("Metadata URI must be an absolute HTTPS URL without credentials or control characters.");
      }
      if (new TextEncoder().encode(metadataUri).length > 200) {
        errors.push("Metadata URI must use no more than 200 UTF-8 bytes for Metaplex on-chain metadata.");
      }
    } catch {
      errors.push("Metadata URI must be a valid absolute HTTPS URL, or left blank.");
    }
  }
  if (!/^[A-Z0-9._-]{1,10}$/.test(symbol)) errors.push("Symbol must contain 1–10 letters, digits, dots, underscores or hyphens.");
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > MAX_DECIMALS_MVP) errors.push(`Decimals must be an integer from 0 to ${MAX_DECIMALS_MVP} in this MVP.`);
  if (!["retain", "revoke-after-initial-mint"].includes(mintAuthorityPolicy)) errors.push("Choose a supported mint-authority policy.");
  if (!["none", "creator"].includes(freezeAuthority)) errors.push("Choose whether the creator retains freeze authority or no freeze authority is configured.");
  if (recipientInput !== "" && typeof recipientInput !== "string") {
    errors.push("Initial recipient must be a Solana public address or left as the transaction signer.");
  } else if (typeof recipientInput === "string" && recipientInput !== "" && !initialRecipientAddress) {
    errors.push("Initial recipient cannot be blank; turn off the separate-recipient option to use the transaction signer.");
  } else if (initialRecipientAddress && !isValidSolanaPublicKey(initialRecipientAddress)) {
    errors.push("Initial recipient must be a valid 32-byte Solana public address.");
  }

  let supply = null;
  if (Number.isInteger(decimals) && decimals >= 0 && decimals <= MAX_DECIMALS_MVP) {
    try { supply = parseInitialSupply(initialSupply, decimals); }
    catch (error) { errors.push(error.message); }
  }

  if (mintAuthorityPolicy === "retain") warnings.push("The mint authority can create additional supply while it remains active.");
  warnings.push("Metaplex metadata remains mutable after creation. The transaction signer retains metadata update authority and can later change the token name, symbol and URI.");
  if (freezeAuthority === "creator") warnings.push("The configured freeze authority may freeze token accounts under the Token Program's applicable rules.");
  if (mintAuthorityPolicy === "revoke-after-initial-mint") warnings.push("Revoking mint authority is an irreversible on-chain authority change after it is confirmed.");
  if (decimals === 0) warnings.push("Zero decimals means tokens are indivisible.");

  const config = {
    network,
    tokenProgram:TOKEN_PROGRAM_LABEL,
    name,
    symbol,
    metadataUri,
    decimals,
    initialSupply:supply?.normalized ?? initialSupply,
    initialSupplyBaseUnits:supply?.baseUnits ?? null,
    mintAuthorityPolicy,
    freezeAuthority,
    initialRecipientAddress
  };
  return { ok:errors.length === 0, errors, warnings, config:errors.length ? null : config, supply };
}

/**
 * Human-readable preview only. Returned steps are not SDK Instruction
 * objects and are not executable; a later wallet-qualified adapter must build them.
 */
export function buildSolanaInstructionPlan(input) {
  const validation = validateTokenConfiguration(input);
  if (!validation.ok) return { ok:false, executable:false, errors:validation.errors, warnings:validation.warnings, steps:[] };

  const steps = [{
    id:"create-mint",
    title:"Create and initialize mint",
    detail:`Create a mint account with ${validation.config.decimals} decimals and the selected mint/freeze authority configuration.`,
    requiresWallet:true
  }];
  if (validation.supply.baseUnits !== "0") {
    steps.push({
      id:"derive-recipient-account",
      title:"Resolve recipient token account",
      detail:validation.config.initialRecipientAddress
        ? "Derive or create the associated token account for " + validation.config.initialRecipientAddress + ". The transaction signer pays the rent and signs; the recipient address does not connect or sign."
        : "Derive or create the associated token account for the selected transaction signer, who remains the default initial recipient.",
      requiresWallet:true
    });
    steps.push({
      id:"mint-initial-supply",
      title:"Mint initial supply",
      detail:`Mint ${validation.supply.displayAmount} ${validation.config.symbol} (${validation.supply.baseUnits} base units) using a checked mint operation.`,
      requiresWallet:true
    });
  }
  if (validation.config.mintAuthorityPolicy === "revoke-after-initial-mint") {
    steps.push({
      id:"revoke-mint-authority",
      title:"Revoke mint authority",
      detail:"Set mint authority to none after the initial mint. This is a separate irreversible authority change and must be explicitly reviewed.",
      requiresWallet:true
    });
  }
  return {
    ok:true,
    executable:false,
    network:validation.config.network,
    tokenProgram:TOKEN_PROGRAM_LABEL,
    rawSupply:validation.supply.baseUnits,
    decimals:validation.config.decimals,
    steps,
    warnings:validation.warnings,
    note:"NOVA composition is a human-readable plan only. A separate Solana DevNet adapter builds a fresh transaction only after network identity verification, wallet signer authorization and live fee/rent review. Mainnet and Testnet issuance remain unavailable."
  };
}
