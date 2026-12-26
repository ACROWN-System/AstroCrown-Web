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
  assert.match(preview.text, /name: "Example Token"/);
  assert.match(preview.text, /symbol: "EXAMPLE"/);
  assert.match(preview.text, /decimals: 6/);
  assert.match(preview.text, /baseUnits: "1000000000000"/);
  assert.match(preview.text, /uri: "https:\\/\\/example\\.com\\/token\\.json"/);
  assert.match(preview.text, /operation: "Create fungible metadata"/);
  assert.match(preview.text, /operation: "Mint initial supply"/);
  assert.match(preview.text, /Mainnet and Testnet transaction signing remain unavailable/);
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
  assert.match(preview.text, /name: "Orbit \\"One\\\""/);
  assert.match(preview.text, /tokenStandard: "FungibleAsset"/);
  assert.match(preview.text, /mintAfterCreation: "none"/);
  assert.match(preview.text, /freeze: "creator wallet"/);
  assert.match(preview.text, /operation: "Revoke mint authority"/);
  assert.match(preview.text, /timing: "after initial mint"/);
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
  const preview = buildSolanaSourcePreview(validConfig({
    name: 'Token"; throw new Error("injected") //',
    metadataUri: "https://example.com/metadata.json"
  }));
  assert.equal(preview.ok, false, "invalid characters are rejected before source generation");
  const safePreview = buildSolanaSourcePreview(validConfig({
    name: 'Token "One"',
    metadataUri: "https://example.com/metadata.json"
  }));
  assert.equal(safePreview.ok, true);
  assert.match(safePreview.text, /name: "Token \\"One\\\""/);
  assert.doesNotMatch(safePreview.text, /throw new Error/);
});
