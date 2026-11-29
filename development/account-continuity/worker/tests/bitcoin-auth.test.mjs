import test from "node:test";
import assert from "node:assert/strict";
import { ECPairFactory } from "ecpair";
import ecc from "@bitcoinerlab/secp256k1";
import * as bitcoin from "bitcoinjs-lib";
import { Address, Signer, Witness } from "bip322-js";
import {
  BITCOIN_BIP322_PROOF_METHOD,
  BITCOIN_MAINNET_CHAIN_NAMESPACE,
  BITCOIN_MAINNET_CHAIN_REFERENCE,
  createBitcoinPrimaryWalletSignInMessage,
  normalizeBitcoinMainnetAddress,
  verifyBitcoinBip322SimpleSignature,
} from "../src/bitcoin-auth.js";

bitcoin.initEccLib(ecc);
const ECPair = ECPairFactory(ecc);
const origin = "https://astrocrown-account-staging-staging.workers.dev";

function makeWallet() {
  const pair = ECPair.makeRandom({ network: bitcoin.networks.bitcoin });
  const publicKey = Buffer.from(pair.publicKey);
  return {
    pair,
    publicKey,
    p2wpkh: Address.convertPubKeyIntoAddress(publicKey, "p2wpkh").mainnet,
    p2tr: Address.convertPubKeyIntoAddress(publicKey, "p2tr").mainnet,
    p2sh: Address.convertPubKeyIntoAddress(publicKey, "p2sh-p2wpkh").mainnet,
    p2pkh: Address.convertPubKeyIntoAddress(publicKey, "p2pkh").mainnet,
    testnetP2wpkh: Address.convertPubKeyIntoAddress(publicKey, "p2wpkh").testnet,
  };
}

function signMessage(pair, address, message) {
  return Signer.sign(pair.toWIF(), address, message);
}

function makeChallenge(address) {
  return createBitcoinPrimaryWalletSignInMessage(
    { origin },
    address,
    "challenge-id-abcdefghijklmnopqrst",
    "00112233445566778899aabbccddeeff",
    "2026-11-29T00:00:00.000Z",
    "2026-11-29T00:05:00.000Z",
  );
}

test("Bitcoin namespace and address normalization bind mainnet native SegWit and Taproot only", () => {
  const wallet = makeWallet();
  const segwit = normalizeBitcoinMainnetAddress(wallet.p2wpkh);
  const taproot = normalizeBitcoinMainnetAddress(wallet.p2tr);
  assert.equal(BITCOIN_MAINNET_CHAIN_NAMESPACE, "bip122");
  assert.equal(BITCOIN_MAINNET_CHAIN_REFERENCE, "000000000019d6689c085ae165831e93");
  assert.equal(BITCOIN_BIP322_PROOF_METHOD, "bitcoin-bip322-simple");
  assert.equal(segwit.address, wallet.p2wpkh);
  assert.equal(segwit.addressKey, wallet.p2wpkh);
  assert.equal(segwit.addressFormat, "bitcoin-p2wpkh");
  assert.equal(segwit.chainNamespace, "bip122");
  assert.equal(segwit.chainReference, BITCOIN_MAINNET_CHAIN_REFERENCE);
  assert.equal(taproot.addressFormat, "bitcoin-p2tr-single-key");

  for (const unsupported of [
    "",
    "not-a-bitcoin-address",
    wallet.testnetP2wpkh,
    wallet.p2sh,
    wallet.p2pkh,
    "BC1Q" + wallet.p2wpkh.slice(4).toUpperCase(),
  ]) {
    assert.throws(() => normalizeBitcoinMainnetAddress(unsupported));
  }
});

test("BIP-322 Simple P2WPKH signatures prove the exact mainnet address and exact message", () => {
  const wallet = makeWallet();
  const otherWallet = makeWallet();
  const message = makeChallenge(wallet.p2wpkh);
  const signature = signMessage(wallet.pair, wallet.p2wpkh, message);

  assert.equal(
    verifyBitcoinBip322SimpleSignature({ address: wallet.p2wpkh, message, signature }),
    true,
  );
  assert.equal(
    verifyBitcoinBip322SimpleSignature({ address: wallet.p2wpkh, message: message + " altered", signature }),
    false,
  );
  assert.equal(
    verifyBitcoinBip322SimpleSignature({ address: otherWallet.p2wpkh, message, signature }),
    false,
  );
  assert.equal(
    verifyBitcoinBip322SimpleSignature({ address: wallet.p2wpkh, message, signature: signature.slice(0, -4) + "AAAA" }),
    false,
  );
  assert.equal(
    verifyBitcoinBip322SimpleSignature({ address: wallet.p2wpkh, message, signature: "not-a-signature" }),
    false,
  );
});

test("BIP-322 Simple single-key Taproot key-path signatures are verified as Schnorr proofs", () => {
  const wallet = makeWallet();
  const otherWallet = makeWallet();
  const message = makeChallenge(wallet.p2tr);
  const signature = signMessage(wallet.pair, wallet.p2tr, message);
  const decodedWitness = Witness.deserialize(signature);
  assert.equal(decodedWitness.length, 1);
  assert.ok(decodedWitness[0].length === 64 || decodedWitness[0].length === 65);

  assert.equal(
    verifyBitcoinBip322SimpleSignature({ address: wallet.p2tr, message, signature }),
    true,
  );
  assert.equal(
    verifyBitcoinBip322SimpleSignature({ address: wallet.p2tr, message: message + " altered", signature }),
    false,
  );
  assert.equal(
    verifyBitcoinBip322SimpleSignature({ address: otherWallet.p2tr, message, signature }),
    false,
  );
});

test("the BIP-322 smp wrapper is accepted but legacy BIP-137/P2PKH is not", () => {
  const wallet = makeWallet();
  const message = makeChallenge(wallet.p2wpkh);
  const signature = signMessage(wallet.pair, wallet.p2wpkh, message);
  assert.equal(
    verifyBitcoinBip322SimpleSignature({ address: wallet.p2wpkh, message, signature: "smp" + signature }),
    true,
  );

  const legacyMessage = makeChallenge(wallet.p2pkh);
  const legacySignature = signMessage(wallet.pair, wallet.p2pkh, legacyMessage);
  assert.equal(
    verifyBitcoinBip322SimpleSignature({ address: wallet.p2pkh, message: legacyMessage, signature: legacySignature }),
    false,
  );
});

test("Bitcoin login challenges bind the exact mainnet CAIP-2 identity and never authorize a transaction", () => {
  const wallet = makeWallet();
  const message = makeChallenge(wallet.p2wpkh);
  assert.ok(message.startsWith(new URL(origin).host + " wants you to sign in with your Bitcoin account:"));
  assert.ok(message.includes(wallet.p2wpkh));
  assert.ok(message.includes("Chain: bip122:" + BITCOIN_MAINNET_CHAIN_REFERENCE));
  assert.match(message, /BIP-322 Simple off-chain signature/i);
  assert.match(message, /does not authorize a Bitcoin transaction, PSBT, asset transfer or spending/i);
});
