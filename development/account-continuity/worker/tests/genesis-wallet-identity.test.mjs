import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { normalizeDisplayName, randomDisplayName, explorerUrl, createMessage } from "../src/genesis.js";

test("display names normalize whitespace and reserve case-insensitive identity", () => {
  const normalized = normalizeDisplayName("  Silver   Comet  ");
  assert.equal(normalized.name, "Silver Comet");
  assert.equal(normalized.normalized, "silver comet");
});

test("display names use Unicode compatibility normalization before validation", () => {
  const normalized = normalizeDisplayName("Ａｍｂｅｒ  Voyager");
  assert.equal(normalized.name, "Amber Voyager");
  assert.equal(normalized.normalized, "amber voyager");
});

test("reserved and unsafe display names are rejected", () => {
  for (const name of ["Genesis", "Admin", "Space Empire", "AB", "name<script>", "Étoile"]) {
    assert.throws(() => normalizeDisplayName(name));
  }
});

test("random public display names satisfy the allowed grammar", () => {
  const name = normalizeDisplayName(randomDisplayName());
  assert.match(name.name, /^[A-Za-z0-9][A-Za-z0-9 _-]{2,27}$/);
  assert.match(name.normalized, /^[a-z0-9][a-z0-9 _-]{2,27}$/);
});

test("explorer links are generated only from fixed network origins and valid transaction shapes", () => {
  const eth = "0x" + "a".repeat(64);
  const tron = "b".repeat(64);
  const solana = "1".repeat(64);
  assert.equal(explorerUrl("ethereum", eth), "https://etherscan.io/tx/" + eth);
  assert.equal(explorerUrl("tron", tron), "https://tronscan.org/#/transaction/" + tron);
  assert.equal(explorerUrl("solana", solana), "https://solscan.io/tx/" + solana);
  assert.equal(explorerUrl("ethereum", "https://evil.example/"), null);
  assert.equal(explorerUrl("bitcoin", eth), null);
});

test("wallet proof messages bind domain, chain, address, purpose and irrecoverable wallet-loss rule", () => {
  const message = createMessage({
    origin: "https://astrocrown.example",
    network: "ethereum",
    address: "0x1111111111111111111111111111111111111111",
    purpose: "RENAME",
    walletRole: "PAYMENT_AND_DELIVERY",
    requestedDisplayName: "Silver Comet 2042",
    challengeId: "gch_abcdefghijklmnopqrstuvwx",
    nonce: "nonce-abcdefghijklmnopqrstuvwx",
    issuedAt: "2026-11-18T00:00:00.000Z",
    expiresAt: "2026-11-18T00:10:00.000Z"
  });
  assert.match(message, /Domain: astrocrown\.example/);
  assert.match(message, /Network: ethereum:mainnet/);
  assert.match(message, /Purpose: RENAME/);
  assert.match(message, /Address purpose: PAYMENT_AND_DELIVERY/);
  assert.match(message, /Requested public display name: Silver Comet 2042/);
  assert.match(message, /Nonce: nonce-/);
  assert.match(message, /primary wallet is the sole Genesis identity and recovery anchor/);
  assert.match(message, /does not authorize a transaction/);
});


test("Genesis profile creation requires deliberate enrolment and cannot occur merely by opening the profile", async () => {
  const source = await readFile(new URL("../src/genesis.js", import.meta.url), "utf8");
  const start = source.indexOf("async function currentIdentity");
  const end = source.indexOf("async function identityProfile", start);
  assert.ok(start >= 0 && end > start, "currentIdentity implementation must be present.");
  const currentIdentity = source.slice(start, end);
  assert.ok(currentIdentity.includes("WHERE astro_account_id=?"));
  assert.equal(currentIdentity.includes("getOrCreateIdentity"), false);
  assert.ok(source.includes('url.pathname === "/api/genesis/enrol/challenge"'));
  assert.ok(source.includes('url.pathname === "/api/genesis/enrol/verify"'));
  assert.ok(source.includes('consumeChallenge(db, payload.challengeId, "IDENTIFY", config)'));
  assert.ok(source.includes("await authenticateSignature(challenge, payload.signature)"));
  assert.ok(source.includes("const identity = await getOrCreateIdentity(db, accountIdentity)"));
  const meStart = source.indexOf('url.pathname === "/api/genesis/me"');
  const meEnd = source.indexOf('if (request.method !== "POST")', meStart);
  const meRoute = source.slice(meStart, meEnd);
  assert.equal(meRoute.includes("getOrCreateIdentity"), false);
  assert.ok(meRoute.includes("enrolled: false"));
});

test("Genesis enrolment proof clearly identifies the separate programme-enrolment purpose", () => {
  const message = createMessage({
    origin: "https://astrocrown.example",
    network: "ethereum",
    address: "0x1111111111111111111111111111111111111111",
    purpose: "IDENTIFY",
    challengeId: "gch_abcdefghijklmnopqrstuvwx",
    nonce: "nonce-abcdefghijklmnopqrstuvwx",
    issuedAt: "2026-12-01T00:00:00.000Z",
    expiresAt: "2026-12-01T00:10:00.000Z"
  });
  assert.ok(message.includes("Purpose: Genesis programme enrolment"));
  assert.ok(message.includes("creates a programme profile only"));
  assert.ok(message.includes("Genesis Member status requires a separate qualifying acquisition"));
  assert.ok(message.includes("off-chain message signature only"));
});
