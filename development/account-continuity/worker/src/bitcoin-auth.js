import { Buffer } from "node:buffer";
import { BIP322, Address } from "bip322-js";
import * as bitcoin from "bitcoinjs-lib";
import ecc from "@bitcoinerlab/secp256k1";

bitcoin.initEccLib(ecc);

export const BITCOIN_MAINNET_CHAIN_REFERENCE = "000000000019d6689c085ae165831e93";
export const BITCOIN_MAINNET_CHAIN_NAMESPACE = "bip122";
export const BITCOIN_BIP322_PROOF_METHOD = "bitcoin-bip322-simple";
export const BITCOIN_WALLET_FAMILY = "bitcoin-browser-wallet";

function mainnetOutputScript(address) {
  if (typeof address !== "string" || address.length < 14 || address.length > 90 ||
      address !== address.trim() || address !== address.toLowerCase()) {
    throw new Error("The Bitcoin address is not in canonical lowercase mainnet format.");
  }
  if (!/^bc1(?:q|p)/.test(address) || !Address.isValidBitcoinAddress(address)) {
    throw new Error("Only native SegWit or Taproot Bitcoin mainnet addresses are supported.");
  }
  const network = Address.getNetworkFromAddess(address);
  if (network.bech32 !== bitcoin.networks.bitcoin.bech32) {
    throw new Error("The Bitcoin address does not belong to mainnet.");
  }
  const script = Address.convertAdressToScriptPubkey(address);
  if (Address.isP2WPKH(address)) {
    if (script.length !== 22 || script[0] !== 0x00 || script[1] !== 0x14) {
      throw new Error("The Bitcoin SegWit address is not a single-key P2WPKH address.");
    }
    return { script, addressFormat: "bitcoin-p2wpkh" };
  }
  if (Address.isP2TR(address)) {
    if (script.length !== 34 || script[0] !== 0x51 || script[1] !== 0x20) {
      throw new Error("The Bitcoin Taproot address is not a single-key P2TR output.");
    }
    return { script, addressFormat: "bitcoin-p2tr-single-key" };
  }
  throw new Error("This Bitcoin script type is not enabled for AstroCrown account sign-in.");
}

export function normalizeBitcoinMainnetAddress(address) {
  const checked = mainnetOutputScript(address);
  return {
    address,
    addressKey: address,
    addressFormat: checked.addressFormat,
    chainNamespace: BITCOIN_MAINNET_CHAIN_NAMESPACE,
    chainReference: BITCOIN_MAINNET_CHAIN_REFERENCE,
  };
}

export function createBitcoinPrimaryWalletSignInMessage(config, address, challengeId, nonce, issuedAt, expiresAt) {
  const origin = new URL(config.origin);
  return [
    origin.host + " wants you to sign in with your Bitcoin account:",
    address,
    "",
    "AstroCrown primary identity wallet sign-in. This BIP-322 Simple off-chain signature proves control of this exact Bitcoin mainnet address only. It does not authorize a Bitcoin transaction, PSBT, asset transfer or spending.",
    "",
    "URI: " + origin.origin,
    "Version: 1",
    "Chain: " + BITCOIN_MAINNET_CHAIN_NAMESPACE + ":" + BITCOIN_MAINNET_CHAIN_REFERENCE,
    "Nonce: " + nonce,
    "Issued At: " + issuedAt,
    "Expiration Time: " + expiresAt,
    "Request ID: " + challengeId,
  ].join("\n");
}

function decodeBip322SimpleSignature(value) {
  if (typeof value !== "string" || value.length > 4096) {
    throw new Error("The Bitcoin signature is missing or too large.");
  }
  // BIP-322 specifies the 'smp' variant prefix. Some deployed wallet APIs
  // return the same Simple witness stack without that prefix; both forms are
  // accepted, but legacy ECDSA/BIP-137 signatures are never accepted here.
  const supplied = value.startsWith("smp") ? value.slice(3) : value;
  if (!supplied || !/^[A-Za-z0-9+/]+={0,2}$/.test(supplied) ||
      supplied.includes("=") && supplied.length % 4 !== 0) {
    throw new Error("The Bitcoin BIP-322 Simple signature encoding is invalid.");
  }
  const encoded = supplied + "=".repeat((4 - supplied.length % 4) % 4);
  const binary = atob(encoded);
  if (btoa(binary) !== encoded) throw new Error("The Bitcoin BIP-322 signature is not canonical Base64.");
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
  if (bytes.length < 1 || bytes.length > 2048) throw new Error("The Bitcoin witness stack has an invalid size.");
  return bytes;
}

function decodeDerSignatureWithHashType(buffer) {
  if (!(buffer instanceof Uint8Array) || buffer.length < 9 || buffer.length > 73) {
    throw new Error("The SegWit signature length is invalid.");
  }
  const hashType = buffer[buffer.length - 1];
  if (hashType !== bitcoin.Transaction.SIGHASH_ALL) {
    throw new Error("BIP-322 SegWit signatures must use SIGHASH_ALL.");
  }
  const der = buffer.subarray(0, -1);
  if (der.length < 8 || der.length > 72 || der[0] !== 0x30 || der[1] !== der.length - 2 ||
      der[2] !== 0x02) throw new Error("The ECDSA signature is not strict DER.");
  const lenR = der[3];
  if (!lenR || 5 + lenR >= der.length || der[4 + lenR] !== 0x02) {
    throw new Error("The ECDSA R value is malformed.");
  }
  const lenS = der[5 + lenR];
  if (!lenS || 6 + lenR + lenS !== der.length) throw new Error("The ECDSA S value is malformed.");
  const r = der.subarray(4, 4 + lenR);
  const s = der.subarray(6 + lenR);
  if ((r[0] & 0x80) || (r.length > 1 && r[0] === 0 && !(r[1] & 0x80)) ||
      (s[0] & 0x80) || (s.length > 1 && s[0] === 0 && !(s[1] & 0x80))) {
    throw new Error("The ECDSA signature is not strict DER encoded.");
  }
  const toCompact = integer => {
    const value = integer[0] === 0 ? integer.subarray(1) : integer;
    if (value.length > 32) throw new Error("An ECDSA integer exceeds its permitted length.");
    const result = Buffer.alloc(32, 0);
    Buffer.from(value).copy(result, 32 - value.length);
    return result;
  };
  return {
    hashType,
    signature: Buffer.concat([toCompact(r), toCompact(s)], 64),
  };
}

export function verifyBitcoinBip322SimpleSignature({ address, message, signature }) {
  try {
    const normalized = normalizeBitcoinMainnetAddress(address);
    if (typeof message !== "string" || message.length < 1 || message.length > 8192) return false;
    const witnessBytes = decodeBip322SimpleSignature(signature);
    const scriptPubKey = Buffer.from(mainnetOutputScript(normalized.address).script);
    const toSpend = BIP322.buildToSpendTx(message, scriptPubKey);
    const toSign = BIP322.buildToSignTx(toSpend.getId(), scriptPubKey);
    toSign.updateInput(0, { finalScriptWitness: Buffer.from(witnessBytes) });
    const signedTransaction = toSign.extractTransaction();
    const witness = signedTransaction.ins[0]?.witness || [];

    if (normalized.addressFormat === "bitcoin-p2wpkh") {
      if (witness.length !== 2 || witness[1].length !== 33 ||
          (witness[1][0] !== 0x02 && witness[1][0] !== 0x03)) return false;
      const pubkey = Buffer.from(witness[1]);
      const pubkeyHash = bitcoin.crypto.hash160(pubkey);
      if (!Buffer.from(pubkeyHash).equals(scriptPubKey.subarray(2))) return false;
      const decoded = decodeDerSignatureWithHashType(witness[0]);
      const signingScript = bitcoin.payments.p2pkh({ hash: scriptPubKey.subarray(2) }).output;
      if (!signingScript) return false;
      const messageHash = signedTransaction.hashForWitnessV0(
        0, signingScript, 0n, bitcoin.Transaction.SIGHASH_ALL,
      );
      return ecc.verify(messageHash, pubkey, decoded.signature);
    }

    if (normalized.addressFormat === "bitcoin-p2tr-single-key") {
      if (witness.length !== 1) return false;
      const encoded = witness[0];
      if (encoded.length !== 64 && encoded.length !== 65) return false;
      const hashType = encoded.length === 64 ? bitcoin.Transaction.SIGHASH_DEFAULT : encoded[64];
      if (hashType !== bitcoin.Transaction.SIGHASH_DEFAULT &&
          hashType !== bitcoin.Transaction.SIGHASH_ALL) return false;
      const signatureBytes = encoded.subarray(0, 64);
      const outputKey = scriptPubKey.subarray(2);
      if (outputKey.length !== 32) return false;
      const messageHash = signedTransaction.hashForWitnessV1(
        0, [scriptPubKey], [0n], hashType,
      );
      return ecc.verifySchnorr(messageHash, outputKey, signatureBytes);
    }
    return false;
  } catch {
    return false;
  }
}
