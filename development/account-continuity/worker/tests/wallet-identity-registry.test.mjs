import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../migrations/0010_multi-chain-wallet-identity-registry.sql", import.meta.url),
  "utf8",
);
const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const readiness = await readFile(
  new URL("../../WALLET-INTEGRATION-READINESS.md", import.meta.url),
  "utf8",
);

test("the namespace-aware registry models EVM, Tron, Solana and Bitcoin identities without storing secrets", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS auth_wallet_identity_registry/);
  for (const namespace of ["eip155", "tron", "solana", "bip122"]) {
    assert.ok(migration.includes("'" + namespace + "'"), namespace + " namespace is missing");
  }
  for (const field of [
    "chain_namespace",
    "chain_reference",
    "address_key",
    "address_format",
    "wallet_family",
    "proof_method",
    "provider_brand",
  ]) {
    assert.ok(migration.includes(field), field + " registry field is missing");
  }
  assert.doesNotMatch(migration, /private_key|seed_phrase|mnemonic|secret_words|rpc_credential|session_token/i);
});

test("legacy EVM primary and linked identities are backfilled with their distinct roles and proof method", () => {
  assert.match(migration, /FROM auth_primary_wallets\s+WHERE active = 1/);
  assert.match(migration, /'primary:' \|\| wallet_id/);
  assert.match(migration, /FROM auth_linked_wallets/);
  assert.match(migration, /'linked:' \|\| link_id/);
  assert.match(migration, /'eip155'/);
  assert.match(migration, /'eip191-personal-sign'/);
  assert.match(migration, /'wallet-capabilities-only'/);
  assert.match(migration, /auth_wallet_identity_one_primary_per_account_idx/);
});

test("legacy EVM writes remain synchronized while the registry is introduced as a shadow model", () => {
  assert.match(migration, /auth_primary_wallets_registry_insert/);
  assert.match(migration, /auth_linked_wallets_registry_insert/);
  assert.match(migration, /auth_linked_wallets_registry_update/);
  assert.match(migration, /ON CONFLICT\(identity_id\) DO UPDATE/);
  assert.match(worker, /INSERT INTO auth_primary_wallets/);
  assert.match(worker, /INSERT INTO auth_linked_wallets/);
  assert.match(readiness, /shadow registry/);
  assert.match(readiness, /existing EVM account-authentication routes remain authoritative/);
});

test("primary ownership cannot be edited, deleted or replaced by a linked wallet", () => {
  assert.match(migration, /auth_wallet_identity_registry_primary_no_update/);
  assert.match(migration, /auth_wallet_identity_registry_role_immutable/);
  assert.match(migration, /auth_wallet_identity_registry_no_delete/);
  assert.match(migration, /auth_primary_wallets_no_update/);
  assert.match(migration, /auth_primary_wallets_no_delete/);
  assert.match(migration, /The permanent primary wallet identity is immutable/);
  assert.match(migration, /The permanent primary wallet identity cannot be deleted/);
  assert.match(migration, /auth_wallet_identity_active_evm_address_idx/);
  assert.match(migration, /auth_wallet_identity_active_chain_address_idx/);
});

test("new chain namespaces do not become selectable sign-in methods merely by being registered", () => {
  assert.match(worker, /verifyEvmPersonalSignature\(payload\.message, payload\.signature, address\)/);
  assert.match(readiness, /must not render them as available choices/);
  assert.match(readiness, /adapter and Worker verification are complete/);
});
