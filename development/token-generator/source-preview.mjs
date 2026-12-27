import { validateTokenConfiguration } from "./solana-token-config.mjs";

const quote = (value) => JSON.stringify(value);

/**
 * Build the readable, configuration-bound source blueprint shown by NOVA.
 *
 * Solana's Classic SPL Token and Metaplex Metadata programs are already
 * deployed programs. Token Studio does not create a bespoke program per
 * token. This blueprint describes the exact token settings and ordered
 * instruction intents used by the existing DevNet transaction adapter.
 * It is a reference view, not a standalone executable transaction.
 */
export function buildSolanaSourcePreview(input) {
  const validation = validateTokenConfiguration(input);
  if (!validation.ok) {
    return {
      ok: false,
      language: "javascript",
      lines: [],
      text: "",
      errors: validation.errors
    };
  }

  const { config, supply } = validation;
  const tokenStandard = config.decimals === 0 ? "FungibleAsset" : "Fungible";
  const instructions = [
    {
      program: "System Program",
      operation: "Create mint account"
    },
    {
      program: "Classic SPL Token Program",
      operation: "Initialize mint",
      decimals: config.decimals,
      mintAuthority: "transaction signer",
      freezeAuthority: config.freezeAuthority === "creator" ? "transaction signer" : null
    },
    {
      program: "Metaplex Token Metadata",
      operation: "Create fungible metadata",
      tokenStandard,
      sellerFeeBasisPoints: 0,
      mutable: true,
      updateAuthority: "transaction signer"
    }
  ];

  if (BigInt(supply.baseUnits) > 0n) {
    instructions.push({
      program: "Associated Token Program",
      operation: "Create recipient associated token account",
      recipient: config.initialRecipientAddress || "selected transaction signer (default)"
    });
    instructions.push({
      program: "Classic SPL Token Program",
      operation: "Mint initial supply",
      amountBaseUnits: supply.baseUnits,
      decimals: config.decimals
    });
  }

  if (config.mintAuthorityPolicy === "revoke-after-initial-mint") {
    instructions.push({
      program: "Classic SPL Token Program",
      operation: "Revoke mint authority",
      newAuthority: null,
      timing: "after initial mint"
    });
  }

  const lines = [
    "// NOVA-generated Solana token deployment blueprint",
    "// Standard on-chain programs execute these operations; no custom token program is generated.",
    "export const tokenBlueprint = Object.freeze({",
    `  network: ${quote(config.network)},`,
    '  standard: "Classic SPL Token + Metaplex Token Metadata",',
    `  name: ${quote(config.name)},`,
    `  symbol: ${quote(config.symbol)},`,
    `  decimals: ${config.decimals},`,
    "  supply: Object.freeze({",
    `    displayAmount: ${quote(supply.displayAmount)},`,
    `    baseUnits: ${quote(supply.baseUnits)},`,
    "  }),",
    "  roles: Object.freeze({",
    '    transactionSigner: "selected Wallet Standard account",',
    `    initialRecipient: ${quote(config.initialRecipientAddress || "selected transaction signer (default)")},`,
    "  }),",
    "  authorities: Object.freeze({",
    '    mintDuringCreation: "transaction signer",',
    `    mintAfterCreation: ${quote(config.mintAuthorityPolicy === "revoke-after-initial-mint" ? "none" : "transaction signer")},`,
    `    freeze: ${quote(config.freezeAuthority === "creator" ? "transaction signer" : null)},`,
    '    metadataUpdate: "transaction signer",',
    "  }),",
    "  metadata: Object.freeze({",
    `    name: ${quote(config.name)},`,
    `    symbol: ${quote(config.symbol)},`,
    `    uri: ${quote(config.metadataUri)},`,
    `    tokenStandard: ${quote(tokenStandard)},`,
    "    sellerFeeBasisPoints: 0,",
    "    mutable: true,",
    "  }),",
    "  instructions: Object.freeze([",
    ...instructions.flatMap((item) => [
      "    Object.freeze({",
      `      program: ${quote(item.program)},`,
      `      operation: ${quote(item.operation)},`,
      ...Object.entries(item)
        .filter(([key]) => key !== "program" && key !== "operation")
        .map(([key, value]) => `      ${key}: ${quote(value)},`),
      "    }),"
    ]),
    "  ]),",
    "});",
    "",
    "// The DevNet adapter independently rebuilds, reviews and signs a fresh transaction.",
    "// Mainnet and Testnet transaction signing remain unavailable in this release."
  ];

  return {
    ok: true,
    language: "javascript",
    network: config.network,
    tokenStandard,
    instructionCount: instructions.length,
    lines,
    text: lines.join("\n"),
    note: "Reference blueprint only. The recipient address is not a signer; the selected transaction signer pays fees and rent. The chain-specific adapter rebuilds the transaction and enforces network, wallet, fee, balance, expiry and recovery checks."
  };
}
