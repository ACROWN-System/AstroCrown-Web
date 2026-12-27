import assert from "node:assert/strict";
import test from "node:test";
import { buildSolanaSourcePreview } from "../source-preview.mjs";

const validConfig = (overrides = {}) => ({
  name: "Example Token",
  symbol: "EXAMPLE",
  decimals: 6,
  initialSupply: "1000000",
  mintAuthorityPolicy: "retain",
  freezeAuthority: "none",
  metadataUri: "https://example.com/token.json",
  network: "solana-devnet",
  ...overrides
});

test("generates a source blueprint bound to the current Solana token settings", () => {
  const preview = buildSolanaSourcePreview(validConfig());
  assert.equal(preview.ok, true);
  assert.equal(preview.network, "solana-devnet");
  assert.equal(preview.tokenStandard, "Fungible");
  assert.ok(preview.text.includes('name: ' + JSON.stringify("Example Token")));
  assert.ok(preview.text.includes('symbol: ' + JSON.stringify("EXAMPLE")));
  assert.ok(preview.text.includes("decimals: 6"));
  assert.ok(preview.text.includes('baseUnits: ' + JSON.stringify("1000000000000")));
  assert.ok(preview.text.includes('uri: ' + JSON.stringify("https://example.com/token.json")));
  assert.ok(preview.text.includes('operation: "Create fungible metadata"'));
  assert.ok(preview.text.includes('operation: "Mint initial supply"'));
  assert.ok(preview.text.includes("Mainnet and Testnet transaction signing remain unavailable"));
  assert.equal(preview.instructionCount, 5);
});

test("shows a distinct initial recipient while keeping the transaction signer separate", () => {
  const recipient = "11111111111111111111111111111111";
  const preview = buildSolanaSourcePreview(validConfig({ initialRecipientAddress: recipient }));
  assert.equal(preview.ok, true);
  assert.ok(preview.text.includes("transactionSigner: \"selected Wallet Standard account\""));
  assert.ok(preview.text.includes("initialRecipient: " + JSON.stringify(recipient)));
  assert.ok(preview.text.includes("recipient: " + JSON.stringify(recipient)));
  assert.ok(preview.note.includes("recipient address is not a signer"));
});

test("uses the zero-decimal Metaplex profile and reflects authority changes", () => {
  const preview = buildSolanaSourcePreview(validConfig({
    name: 'Orbit "One"',
    decimals: 0,
    initialSupply: "42",
    mintAuthorityPolicy: "revoke-after-initial-mint",
    freezeAuthority: "creator"
  }));
  assert.equal(preview.ok, true);
  assert.equal(preview.tokenStandard, "FungibleAsset");
  assert.ok(preview.text.includes('name: ' + JSON.stringify('Orbit "One"')));
  assert.ok(preview.text.includes('tokenStandard: "FungibleAsset"'));
  assert.ok(preview.text.includes('mintAfterCreation: "none"'));
  assert.ok(preview.text.includes('freeze: "transaction signer"'));
  assert.ok(preview.text.includes('operation: "Revoke mint authority"'));
  assert.ok(preview.text.includes('timing: "after initial mint"'));
});

test("does not invent a recipient account or mint instruction for zero supply", () => {
  const preview = buildSolanaSourcePreview(validConfig({ initialSupply: "0" }));
  assert.equal(preview.ok, true);
  assert.doesNotMatch(preview.text, /Create recipient associated token account/);
  assert.doesNotMatch(preview.text, /operation: "Mint initial supply"/);
});

test("invalid configuration produces no generated source", () => {
  const preview = buildSolanaSourcePreview(validConfig({ symbol: "BAD SYMBOL" }));
  assert.equal(preview.ok, false);
  assert.deepEqual(preview.lines, []);
  assert.equal(preview.text, "");
  assert.match(preview.errors.join(" "), /Symbol/);
});

test("escapes user-entered strings as JavaScript literals instead of injecting source", () => {
  const hostileName = '";throw 1//';
  const preview = buildSolanaSourcePreview(validConfig({
    name: hostileName,
    metadataUri: "https://example.com/metadata.json"
  }));
  assert.equal(preview.ok, true);
  assert.ok(preview.text.includes('name: ' + JSON.stringify(hostileName)));
  assert.equal(preview.lines.filter((line) => line.includes("throw 1")).length, 2, "both name fields must retain user text as JSON-quoted data");
});
