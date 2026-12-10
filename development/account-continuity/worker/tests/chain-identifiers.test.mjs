import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  formatCaip2ChainId,
  formatCaip10AccountId,
  parseCaip2ChainId,
} from "../src/chain-identifiers.js";

const migration = await readFile(
  new URL("../migrations/0013_caip-extensible-chain-identities.sql", import.meta.url),
  "utf8",
);
const registryMigration = await readFile(
  new URL("../migrations/0010_multi-chain-wallet-identity-registry.sql", import.meta.url),
  "utf8",
);
const challengeMigration = await readFile(
  new URL("../migrations/0011_namespace-aware-wallet-auth-challenges.sql", import.meta.url),
  "utf8",
);
const agreementMigration = await readFile(
  new URL("../migrations/0012_agreement-acceptance-records.sql", import.meta.url),
  "utf8",
);

test("CAIP-2 identifiers accept established and future namespaces without granting login capability", () => {
  const identifiers = [
    "eip155:1",
    "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
    "bip122:000000000019d6689c085ae165831e93",
    "tron:728126428",
    "cosmos:cosmoshub-4",
    "aptos:1",
    "sui:mainnet",
    "polkadot:91b171bb158e2d3848fa23a9f1c25182",
    "ton:mainnet",
    "xrpl:mainnet",
  ];
  for (const identifier of identifiers) {
    const parsed = parseCaip2ChainId(identifier);
    assert.equal(formatCaip2ChainId(parsed.namespace, parsed.reference), identifier);
  }
  assert.throws(() => parseCaip2ChainId("APTOS:1"), /CAIP-2/);
  assert.throws(() => parseCaip2ChainId("ab:1"), /CAIP-2/);
  assert.throws(() => parseCaip2ChainId("toolongns:1"), /CAIP-2/);
  assert.throws(() => parseCaip2ChainId("aptos:bad/reference"), /CAIP-2/);
  assert.throws(() => parseCaip2ChainId("aptos:one:two"), /CAIP-2/);
  assert.throws(() => parseCaip2ChainId("aptos:"), /CAIP-2/);
  assert.throws(() => parseCaip2ChainId("aptos:" + "1".repeat(33)), /CAIP-2/);
});

test("CAIP-10 account IDs retain the case-sensitive chain-specific address", () => {
  assert.equal(
    formatCaip10AccountId("eip155", "1", "0xAbCd000000000000000000000000000000000001"),
    "eip155:1:0xAbCd000000000000000000000000000000000001",
  );
  assert.equal(
    formatCaip10AccountId("tron", "728126428", "TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL"),
    "tron:728126428:TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL",
  );
  assert.throws(() => formatCaip10AccountId("aptos", "1", "address:with:colons"), /CAIP-10/);
  assert.throws(() => formatCaip10AccountId("aptos", "1", " "), /CAIP-10/);
  assert.throws(() => formatCaip10AccountId("aptos", "1", "address_with_underscore"), /CAIP-10/);
});

test("CAIP extensibility migration normalises live Solana/TRON identities and preserves immutable evidence", async () => {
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
        active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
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
    db.prepare("INSERT INTO auth_accounts(account_id) VALUES (?), (?), (?), (?), (?)")
      .run("account-one", "account-two", "account-three", "account-four", "account-five");

    db.prepare(
      "INSERT INTO auth_primary_wallets(wallet_id,account_id,address,chain_id,created_at,active,proof_type) VALUES(?,?,?,?,?,1,'eip191-personal-sign')",
    ).run("owner-one", "account-one", "0x1111111111111111111111111111111111111111", 1, "2026-12-05T00:00:00.000Z");
    db.exec(registryMigration);

    const addIdentity = db.prepare(
      "INSERT INTO auth_wallet_identity_registry(identity_id,account_id,wallet_role,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,created_at,active,revoked_at,permission_scope,permission_authorized_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,1,NULL,?,?)",
    );
    addIdentity.run(
      "solana-owner", "account-two", "primary", "solana", "mainnet",
      "11111111111111111111111111111111", "11111111111111111111111111111111",
      "solana-base58-32", "solana-wallet-standard", "solana-ed25519-message",
      "2026-12-05T00:01:00.000Z", null, null,
    );
    addIdentity.run(
      "tron-linked", "account-one", "linked", "tron", "0x2b6653dc",
      "TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL", "TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL",
      "tron-base58check-41", "tronlink-browser-wallet", "tip191-message",
      "2026-12-05T00:02:00.000Z", "wallet-capabilities-only", "2026-12-05T00:02:00.000Z",
    );

    db.exec(challengeMigration);
    db.prepare(
      "INSERT INTO auth_wallet_identity_challenges(challenge_id,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    ).run(
      "ephemeral-challenge", "solana", "mainnet", "11111111111111111111111111111111",
      "11111111111111111111111111111111", "solana-base58-32", "solana-wallet-standard",
      "solana-ed25519-message", "old chain-bound challenge", 100, 400,
    );

    db.exec(agreementMigration);
    db.prepare(
      "INSERT INTO auth_agreement_acceptances(acceptance_id,account_id,consent_scope,wallet_identity_hash,chain_namespace,chain_reference,provider_id,account_terms_version,wallet_terms_version,privacy_policy_version,accepted_at) VALUES(?,?,'account',?,?,?,?,?,?,?,?)",
    ).run(
      "historical-acceptance", "account-two", "a".repeat(64), "solana", "mainnet",
      "solflare", "terms-0.6", "wallet-0.1", "privacy-0.6", "2026-12-05T00:03:00.000Z",
    );

    db.exec(migration);

    const normalized = db.prepare(
      "SELECT identity_id,chain_namespace,chain_reference FROM auth_wallet_identity_registry WHERE identity_id IN ('solana-owner','tron-linked') ORDER BY identity_id",
    ).all().map((row) => ({ ...row }));
    assert.deepEqual(normalized, [
      { identity_id: "solana-owner", chain_namespace: "solana", chain_reference: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp" },
      { identity_id: "tron-linked", chain_namespace: "tron", chain_reference: "728126428" },
    ]);

    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM auth_wallet_identity_challenges").get().count, 0);
    const historical = db.prepare(
      "SELECT chain_namespace,chain_reference FROM auth_agreement_acceptances WHERE acceptance_id='historical-acceptance'",
    ).get();
    assert.deepEqual({ ...historical }, { chain_namespace: "solana", chain_reference: "mainnet" });

    // New namespaces are representable in storage, but authentication remains
    // gated by the Worker adapter allowlist, not by this database constraint.
    addIdentity.run(
      "aptos-owner", "account-three", "primary", "aptos", "1",
      "0x" + "a".repeat(64), "0x" + "a".repeat(64),
      "aptos-account-address", "aptos-wallet-standard", "aptos-sign-message",
      "2026-12-05T00:04:00.000Z", null, null,
    );
    addIdentity.run(
      "sui-owner", "account-four", "primary", "sui", "mainnet",
      "0x" + "b".repeat(64), "0x" + "b".repeat(64),
      "sui-address", "sui-wallet-standard", "sui-sign-personal-message",
      "2026-12-05T00:05:00.000Z", null, null,
    );

    // CAIP-10 account-address syntax excludes underscores in both live identity
    // records and ephemeral challenges; the chain-reference syntax still allows them.
    assert.throws(() => addIdentity.run(
      "invalid-caip10-address", "account-three", "linked", "aptos", "1",
      "address_with_underscore", "address_with_underscore",
      "aptos-account-address", "aptos-wallet-standard", "aptos-sign-message",
      "2026-12-05T00:05:30.000Z", "wallet-capabilities-only", "2026-12-05T00:05:30.000Z",
    ), /CHECK constraint failed/);

    const insertChallenge = db.prepare(
      "INSERT INTO auth_wallet_identity_challenges(challenge_id,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    );
    assert.throws(() => insertChallenge.run(
      "invalid-address-challenge", "aptos", "1", "address_with_underscore",
      "address_with_underscore", "aptos-account-address", "aptos-wallet-standard",
      "aptos-sign-message", "challenge", 100, 400,
    ), /CHECK constraint failed/);

    // EVM EOAs remain one identity across EVM networks; contract accounts are
    // chain-specific so future ERC-1271/6492 adapters can represent them safely.
    assert.throws(() => addIdentity.run(
      "duplicate-eoa", "account-five", "primary", "eip155", "8453",
      "0x1111111111111111111111111111111111111111", "0x1111111111111111111111111111111111111111",
      "evm-checksummed-hex", "evm-eoa", "eip191-personal-sign",
      "2026-12-05T00:06:00.000Z", null, null,
    ), /UNIQUE constraint failed/);
    addIdentity.run(
      "contract-mainnet", "account-five", "primary", "eip155", "1",
      "0xcccccccccccccccccccccccccccccccccccccccc", "0xcccccccccccccccccccccccccccccccccccccccc",
      "evm-checksummed-hex", "evm-1271-contract", "eip1271-contract-signature",
      "2026-12-05T00:07:00.000Z", null, null,
    );
    addIdentity.run(
      "contract-base", "account-five", "linked", "eip155", "8453",
      "0xcccccccccccccccccccccccccccccccccccccccc", "0xcccccccccccccccccccccccccccccccccccccccc",
      "evm-checksummed-hex", "evm-1271-contract", "eip1271-contract-signature",
      "2026-12-05T00:08:00.000Z", "wallet-capabilities-only", "2026-12-05T00:08:00.000Z",
    );

    // The same contract address can represent distinct chain-specific
    // identities across networks, but cannot be registered twice on one chain.
    assert.throws(() => addIdentity.run(
      "contract-mainnet-duplicate", "account-three", "linked", "eip155", "1",
      "0xcccccccccccccccccccccccccccccccccccccccc", "0xcccccccccccccccccccccccccccccccccccccccc",
      "evm-checksummed-hex", "evm-1271-contract", "eip1271-contract-signature",
      "2026-12-05T00:09:00.000Z", "wallet-capabilities-only", "2026-12-05T00:09:00.000Z",
    ), /UNIQUE constraint failed/);


    assert.throws(
      () => db.prepare("UPDATE auth_wallet_identity_registry SET proof_method='changed' WHERE identity_id='solana-owner'").run(),
      /permanent primary wallet identity is immutable/i,
    );
    assert.throws(
      () => db.prepare("DELETE FROM auth_wallet_identity_registry WHERE identity_id='solana-owner'").run(),
      /wallet identity history cannot be deleted/i,
    );
    assert.throws(
      () => db.prepare("UPDATE auth_agreement_acceptances SET provider_id='changed' WHERE acceptance_id='historical-acceptance'").run(),
      /append-only/i,
    );
    assert.throws(
      () => db.prepare("DELETE FROM auth_agreement_acceptances WHERE acceptance_id='historical-acceptance'").run(),
      /append-only/i,
    );

    // Legacy table triggers must continue mirroring qualified EVM identities.
    db.prepare(
      "INSERT INTO auth_linked_wallets(link_id,account_id,address,chain_id,family,linked_at,active,revoked_at,permission_scope,permission_authorized_at) VALUES(?,?,?,?,?, ?,1,NULL,'wallet-capabilities-only',?)",
    ).run(
      "linked-after-migration", "account-three", "0x2222222222222222222222222222222222222222",
      1, "evm-eoa", "2026-12-05T00:09:00.000Z", "2026-12-05T00:09:00.000Z",
    );
    assert.equal(
      db.prepare("SELECT COUNT(*) AS count FROM auth_wallet_identity_registry WHERE identity_id='linked:linked-after-migration'").get().count,
      1,
    );
  } finally {
    db.close();
  }
});
