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

test("legacy EVM writes remain synchronized for compatibility while the namespace registry governs authentication", () => {
  assert.match(migration, /auth_primary_wallets_registry_insert/);
  assert.match(migration, /auth_linked_wallets_registry_insert/);
  assert.match(migration, /auth_linked_wallets_registry_update/);
  assert.match(migration, /ON CONFLICT\(identity_id\) DO UPDATE/);
  assert.match(worker, /INSERT INTO auth_primary_wallets/);
  assert.match(worker, /INSERT INTO auth_linked_wallets/);
  assert.match(readiness, /The registry is authoritative for primary-wallet authentication lookups/);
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

test("account sign-in uses namespace-aware challenges and exposes only fully qualified family proof adapters", () => {
  assert.match(worker, /PRIMARY_WALLET_AUTH_ADAPTERS/);
  assert.match(worker, /"eip155:eip191-personal-sign": "evm-eoa"/);
  assert.match(worker, /"solana:solana-ed25519-message": "solana-wallet-standard"/);
  assert.match(worker, /"bip122:bitcoin-bip322-simple": "bitcoin-browser-wallet"/);
  assert.match(worker, /"tron:tip191-message": "tronlink-browser-wallet"/);
  assert.match(worker, /auth_wallet_identity_challenges/);
  assert.match(worker, /auth_wallet_identity_registry/);
  assert.match(worker, /primaryWalletAuthAdapter\(challenge\.chain_namespace, challenge\.proof_method\)/);
  assert.match(worker, /walletFamily !== challenge\.wallet_family/);
  assert.match(worker, /chain_namespace = \? AND address_key = \?/);
  assert.match(worker, /walletIdentity: \{/);
  assert.match(readiness, /account Worker retains the existing EVM EOA authentication contract/);
});

test("only explicitly qualified namespace and proof-method pairs become sign-in adapters", () => {
  assert.match(worker, /"tron:tip191-message": "tronlink-browser-wallet"/);
  assert.match(worker, /"bip122:bitcoin-bip322-simple": "bitcoin-browser-wallet"/);
  assert.match(worker, /"solana:solana-ed25519-message": "solana-wallet-standard"/);
  assert.doesNotMatch(worker, /"tron:tron-transaction-sign"/);
  assert.doesNotMatch(worker, /"tron:tronweb-transaction-sign"/);
  assert.doesNotMatch(worker, /"bip122:bitcoin-bip137"/);
  assert.match(readiness, /hardware, air-gapped and desktop adapters remain withheld/i);
});


test("the exact migration executes against SQLite and preserves identity and permission invariants", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  try {
    db.exec(`
      CREATE TABLE auth_accounts (
        account_id TEXT PRIMARY KEY
      );

      CREATE TABLE auth_primary_wallets (
        wallet_id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL UNIQUE REFERENCES auth_accounts(account_id) ON DELETE CASCADE,
        address TEXT NOT NULL COLLATE NOCASE UNIQUE,
        chain_id INTEGER NOT NULL CHECK (chain_id > 0),
        created_at TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
        proof_type TEXT NOT NULL CHECK (proof_type = 'eip191-personal-sign')
      );

      CREATE TABLE auth_linked_wallets (
        link_id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES auth_accounts(account_id) ON DELETE CASCADE,
        address TEXT NOT NULL COLLATE NOCASE,
        chain_id INTEGER NOT NULL CHECK (chain_id > 0),
        family TEXT NOT NULL CHECK (family = 'evm-eoa'),
        linked_at TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
        revoked_at TEXT,
        permission_scope TEXT NOT NULL CHECK (permission_scope = 'wallet-capabilities-only'),
        permission_authorized_at TEXT,
        UNIQUE (account_id, address),
        CHECK (
          (active = 1 AND revoked_at IS NULL AND permission_authorized_at IS NOT NULL)
          OR
          (active = 0 AND revoked_at IS NOT NULL AND permission_authorized_at IS NULL)
        )
      );
    `);

    db.prepare("INSERT INTO auth_accounts(account_id) VALUES (?), (?), (?)")
      .run("account-one", "account-two", "account-three");
    db.prepare(
      "INSERT INTO auth_primary_wallets(wallet_id,account_id,address,chain_id,created_at,active,proof_type) VALUES(?,?,?,?,?,1,'eip191-personal-sign')",
    ).run("owner-one", "account-one", "0x1111111111111111111111111111111111111111", 1, "2026-11-29T00:00:00.000Z");
    db.prepare(
      "INSERT INTO auth_linked_wallets(link_id,account_id,address,chain_id,family,linked_at,active,revoked_at,permission_scope,permission_authorized_at) VALUES(?,?,?,?,?, ?,1,NULL,'wallet-capabilities-only',?)",
    ).run("linked-active", "account-one", "0x2222222222222222222222222222222222222222", 8453, "evm-eoa", "2026-11-29T00:01:00.000Z", "2026-11-29T00:01:00.000Z");
    db.prepare(
      "INSERT INTO auth_linked_wallets(link_id,account_id,address,chain_id,family,linked_at,active,revoked_at,permission_scope,permission_authorized_at) VALUES(?,?,?,?,?, ?,0,?,'wallet-capabilities-only',NULL)",
    ).run("linked-revoked", "account-one", "0x3333333333333333333333333333333333333333", 1, "evm-eoa", "2026-11-29T00:02:00.000Z", "2026-11-29T00:03:00.000Z");

    db.exec(migration);

    const backfilled = db.prepare(
      "SELECT identity_id, wallet_role, chain_namespace, chain_reference, address_key, active, permission_scope FROM auth_wallet_identity_registry ORDER BY identity_id",
    ).all();
    assert.equal(backfilled.length, 3);
    assert.deepEqual(
      backfilled.map((row) => [row.identity_id, row.wallet_role, row.chain_namespace, row.active]),
      [
        ["linked:linked-active", "linked", "eip155", 1],
        ["linked:linked-revoked", "linked", "eip155", 0],
        ["primary:owner-one", "primary", "eip155", 1],
      ],
    );

    db.prepare(
      "INSERT INTO auth_primary_wallets(wallet_id,account_id,address,chain_id,created_at,active,proof_type) VALUES(?,?,?,?,?,1,'eip191-personal-sign')",
    ).run("owner-two", "account-two", "0x4444444444444444444444444444444444444444", 1, "2026-11-29T00:04:00.000Z");
    assert.equal(
      db.prepare("SELECT wallet_family FROM auth_wallet_identity_registry WHERE identity_id='primary:owner-two'").get().wallet_family,
      "evm-eoa",
    );

    db.prepare(
      "INSERT INTO auth_linked_wallets(link_id,account_id,address,chain_id,family,linked_at,active,revoked_at,permission_scope,permission_authorized_at) VALUES(?,?,?,?,?, ?,1,NULL,'wallet-capabilities-only',?)",
    ).run("linked-new", "account-two", "0x5555555555555555555555555555555555555555", 10, "evm-eoa", "2026-11-29T00:05:00.000Z", "2026-11-29T00:05:00.000Z");
    db.prepare(
      "UPDATE auth_linked_wallets SET active=0,revoked_at=?,permission_authorized_at=NULL WHERE link_id='linked-new'",
    ).run("2026-11-29T00:06:00.000Z");
    const revokedMirror = db.prepare(
      "SELECT active, revoked_at, permission_authorized_at FROM auth_wallet_identity_registry WHERE identity_id='linked:linked-new'",
    ).get();
    assert.equal(revokedMirror.active, 0);
    assert.equal(revokedMirror.revoked_at, "2026-11-29T00:06:00.000Z");
    assert.equal(revokedMirror.permission_authorized_at, null);

    const namespaceRows = [
      ["solana-primary", "account-three", "primary", "solana", "mainnet", "11111111111111111111111111111111", "11111111111111111111111111111111", "solana-base58-32", "solana-standard", "solana-ed25519-message"],
      ["bitcoin-linked", "account-three", "linked", "bip122", "000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f", "bc1qexample", "bc1qexample", "bitcoin-segwit", "bitcoin-provider", "bip322-message"],
      ["tron-linked", "account-three", "linked", "tron", "mainnet", "TExamplePublicAddress", "TExamplePublicAddress", "tron-base58check", "tron-wallet", "tip191-message"],
    ];
    for (const row of namespaceRows) {
      db.prepare(
        "INSERT INTO auth_wallet_identity_registry(identity_id,account_id,wallet_role,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,created_at,active,permission_scope,permission_authorized_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?,?)",
      ).run(
        ...row.slice(0, 10),
        "2026-11-29T00:07:00.000Z",
        row[2] === "linked" ? "wallet-capabilities-only" : null,
        row[2] === "linked" ? "2026-11-29T00:07:00.000Z" : null,
      );
    }
    assert.equal(
      db.prepare("SELECT COUNT(*) AS count FROM auth_wallet_identity_registry WHERE chain_namespace IN ('solana','bip122','tron')").get().count,
      3,
    );

    assert.throws(
      () => db.prepare("UPDATE auth_wallet_identity_registry SET wallet_family='changed' WHERE identity_id='primary:owner-one'").run(),
      /permanent primary wallet identity is immutable/i,
    );
    assert.throws(
      () => db.prepare("DELETE FROM auth_wallet_identity_registry WHERE identity_id='primary:owner-one'").run(),
      /wallet identity history cannot be deleted/i,
    );
    assert.throws(
      () => db.prepare("UPDATE auth_wallet_identity_registry SET wallet_role='primary' WHERE identity_id='linked:linked-active'").run(),
      /cannot be moved to another account or promoted to primary/i,
    );
    assert.throws(
      () => db.prepare("UPDATE auth_primary_wallets SET address='0x6666666666666666666666666666666666666666' WHERE wallet_id='owner-one'").run(),
      /permanent primary wallet identity is immutable/i,
    );
    assert.throws(
      () => db.prepare("DELETE FROM auth_primary_wallets WHERE wallet_id='owner-one'").run(),
      /permanent primary wallet identity cannot be deleted/i,
    );
    assert.throws(
      () => db.prepare(
        "INSERT INTO auth_wallet_identity_registry(identity_id,account_id,wallet_role,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,created_at,active,permission_scope,permission_authorized_at) VALUES('duplicate-evm','account-two','linked','eip155','8453','0x1111111111111111111111111111111111111111','0x1111111111111111111111111111111111111111','evm-checksummed-hex','evm-eoa','eip191-personal-sign','2026-11-29T00:08:00.000Z',1,'wallet-capabilities-only','2026-11-29T00:08:00.000Z')",
      ).run(),
      /UNIQUE constraint failed/i,
    );
  } finally {
    db.close();
  }
});
