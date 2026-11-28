import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const ui = await readFile(
  new URL("../../prototype/account-ui.js", import.meta.url),
  "utf8",
);
const worker = await readFile(
  new URL("../src/index.js", import.meta.url),
  "utf8",
);

test("wallet chooser is organized by connection type with network subsections", () => {
  for (const connectionType of [
    "Browser extensions",
    "Mobile wallet applications",
    "Desktop applications and full nodes",
    "Hardware wallets",
    "QR-code and air-gapped connections",
  ]) {
    assert.ok(ui.includes('title: "' + connectionType + '"'), connectionType + " section is missing");
  }
  for (const network of ["Bitcoin", "Ethereum and EVM", "Solana", "Multi-chain"]) {
    assert.ok(ui.includes('title: "' + network + '"'), network + " subsection is missing");
  }
});

test("catalogue includes the agreed broad wallet choices", () => {
  for (const wallet of [
    "MetaMask",
    "Trust Wallet",
    "Phantom",
    "Phantom (EVM)",
    "Coinbase Wallet",
    "Rabby",
    "OKX Wallet",
    "Bitget Wallet",
    "TokenPocket",
    "Coin98",
    "Core Wallet (Ava Labs)",
    "Bitcoin Core",
    "Xverse",
    "UniSat",
    "Leather",
    "Electrum",
    "Sparrow Wallet",
    "Ledger",
    "Trezor",
    "Keystone",
    "BitBox02",
    "Coldcard",
    "Passport",
    "SeedSigner",
    "Solflare",
    "Backpack",
  ]) {
    assert.ok(ui.includes('name: "' + wallet + '"'), wallet + " is missing");
  }
});

test("common catalogue wallets use locally bundled brand logos", () => {
  for (const asset of [
    "backpack.svg",
    "bitbox.svg",
    "bitget.svg",
    "coin98.svg",
    "coinbase.svg",
    "exodus.svg",
    "electrum.svg",
    "keystone-device.svg",
    "coldcard.svg",
    "passport.svg",
    "seedsigner.svg",
    "ledger.svg",
    "metamask.svg",
    "okx.svg",
    "phantom.svg",
    "rabby.svg",
    "solflare.svg",
    "token-pocket.svg",
    "trezor.svg",
    "trust.svg",
    "wallet-connect.svg",
    "unisat.svg",
  ]) {
    assert.ok(ui.includes('"' + asset + '"'), asset + " is not mapped to the catalogue");
  }
  assert.match(ui, /WALLET_LOGO_ASSETS/);
  assert.match(ui, /wallet-logos\//);
  assert.match(ui, /loading="lazy" decoding="async"/);
  assert.match(ui, /entry\.info\.icon/);
});

test("AstroWallet remains featured, coming soon and inactive", () => {
  assert.match(ui, /account-wallet-card-featured[\s\S]*?disabled aria-disabled="true"[\s\S]*?AstroWallet[\s\S]*?Coming soon/);
});

test("only detected EVM injected providers can be selected for the current sign-in backend", () => {
  assert.match(ui, /wallet\.family !== "evm"/);
  assert.match(ui, /EIP-6963\/EIP-1193 provider is detected/);
  assert.match(ui, /Connection and sign-in integration not enabled yet/);
  assert.match(ui, /No account connection or wallet permission has been requested/);
  assert.match(worker, /walletAuthFamily: "evm-eoa"/);
  assert.match(worker, /primaryWalletAuthentication: "EIP-191 personal-sign"/);
});

test("a catalogue card cannot silently choose a wallet that was not detected", () => {
  assert.match(ui, /button\.dataset\.walletCatalogId && !button\.dataset\.walletProviderId/);
  assert.match(ui, /was not detected in this browser/);
  assert.match(ui, /selectedWalletProviderFromForm/);
  assert.match(ui, /Select a detected wallet card before continuing/);
});

test("clicking a detected wallet card starts sign-in without a separate sign-in button", () => {
  assert.doesNotMatch(ui, /id="account-wallet-signin"/);
  assert.doesNotMatch(ui, />Sign in with wallet<\/button>/);
  assert.match(ui, /if \(mode === "signin"\) \{\s*await beginPrimaryWalletSignIn\(\);/);
  assert.match(ui, /if \(mode === "signin" && selectedWalletAddress\) \{\s*beginPrimaryWalletSignIn\(\);/);
  assert.match(ui, /accounts\.length === 1\) accountSelect\.value = accounts\[0\]/);
  assert.match(ui, /selecting it will continue the sign-in request/);
});

test("sign-up wallet-card clicks connect first but keep account creation behind explicit consent", () => {
  assert.match(ui, /await authenticateWithPrimaryWallet\(false, "", null, true\)/);
  assert.match(ui, /walletLossAcknowledged/);
  assert.match(ui, /termsAccepted/);
  assert.match(ui, /Create account with selected wallet/);
  assert.match(ui, /if \(!selectedWalletProviderId \|\| !selectedWalletAddress\)/);
});

test("a changed wallet address list cannot silently replace a previously selected owner address", () => {
  assert.match(ui, /var previouslySelectedAddress = requestedAddress \|\| selectedWalletAddress/);
  assert.match(ui, /else if \(!previouslySelectedAddress && accounts\.length === 1\) accountSelect\.value = accounts\[0\]/);
  assert.match(ui, /Your previously selected wallet address is no longer available/);
  assert.match(ui, /AstroCrown will not silently replace your selected owner identity/);
});
