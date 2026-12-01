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
const css = await readFile(
  new URL("../../prototype/account-prototype.css", import.meta.url),
  "utf8",
);
const homepage = await readFile(
  new URL("../../../index.html", import.meta.url),
  "utf8",
);

const catalogStart = ui.indexOf("var WALLET_CATALOG_GROUPS = [");
const catalogEnd = ui.indexOf("var WALLET_LOGO_ASSETS", catalogStart);
assert.ok(catalogStart >= 0 && catalogEnd > catalogStart, "wallet catalogue data must exist");
const catalog = ui.slice(catalogStart, catalogEnd);

test("detected wallets are presented first and the remaining catalogue is progressively disclosed", () => {
  assert.match(ui, /id="account-wallet-detected-grid"/);
  assert.match(ui, /<details class="account-wallet-more"/);
  assert.match(ui, /<summary><span>More wallets<\/span><\/summary>/);
  assert.match(ui, /id="account-wallet-provider-grid"/);
  assert.match(ui, /function detectedWalletCardMarkup\(entry\)/);
  assert.match(ui, /detectedContainer\.appendChild\(card\)/);
  assert.match(ui, /card.hidden = fallbackFeatured \|\| \(\(wallet\.family === "evm" \|\| wallet\.family === "solana" \|\| wallet\.family === "bitcoin" \|\| wallet\.family === "tron"\) && Boolean\(providerEntry\)\)/);
  assert.match(ui, /renderFeaturedWalletFallback\(detectedContainer, false\)/);
  assert.match(ui, /No compatible browser wallet detected\. Choose a common wallet below, or open More wallets\./);
});


test("the no-detection state presents six common wallets and does not repeat them inside More wallets", () => {
  const start = ui.indexOf("var WALLET_FALLBACK_FEATURED = [");
  const end = ui.indexOf("];", start);
  assert.ok(start >= 0 && end > start, "featured fallback wallet list must exist");
  const featured = [...ui.slice(start, end).matchAll(/"([a-z0-9-]+)"/g)].map(match => match[1]);
  assert.deepEqual(featured, ["metamask", "trust-wallet", "coinbase-wallet", "phantom", "okx-wallet", "rabby"]);
  assert.match(ui, /function renderFeaturedWalletFallback\(container, previewOnly, append\)/);
  assert.match(ui, /account-wallet-featured-fallback-card/);
  assert.match(ui, /var fallbackFeatured = discoveredPrimaryWalletProviders\.length === 0 && WALLET_FALLBACK_FEATURED\.indexOf\(id\) !== -1/);
  assert.match(ui, /card\.hidden = fallbackFeatured \|\|/);
});

test("the chooser alone is white while the account dialog remains blue, with centered logos and a tinted disclosure row", () => {
  const dialogStyleStart = css.indexOf(".account-dialog {");
  const dialogStyleEnd = css.indexOf(".account-dialog::backdrop", dialogStyleStart);
  const finalWalletStyleStart = css.lastIndexOf("/* Wallet chooser refinement: keep the surrounding account dialog blue.");
  assert.ok(dialogStyleStart >= 0 && dialogStyleEnd > dialogStyleStart);
  assert.ok(finalWalletStyleStart >= 0, "final wallet presentation overrides must exist");
  const dialogStyles = css.slice(dialogStyleStart, dialogStyleEnd);
  const finalWalletStyles = css.slice(finalWalletStyleStart);
  assert.match(dialogStyles, /linear-gradient\(145deg, rgba\(15,31,52/);
  assert.match(finalWalletStyles, /\.account-wallet-picker \{[\s\S]*?background:#fff/);
  assert.match(finalWalletStyles, /border:2px solid #c69d2a/);
  assert.match(finalWalletStyles, /\.account-wallet-create-prompt \.account-text-button/);
  assert.match(finalWalletStyles, /\.account-wallet-detected-card,[\s\S]*?flex-direction:column/);
  assert.match(finalWalletStyles, /\.account-wallet-more > summary[\s\S]*?background:#f8f4e9/);
  assert.match(css, /transform:rotate\(45deg\)/);
});

test("WalletConnect is not offered as a connection method or wallet catalogue entry", () => {
  assert.doesNotMatch(ui, /name: "WalletConnect QR connection"|walletconnect-qr|wallet-connect\.svg/);
  assert.match(ui, /accessibleLabel: "Air-gapped wallet options"/);
  assert.match(catalog, /name: "SeedSigner"/);
});

test("the catalogue retains assistive connection-method context without splitting the visual grid", () => {
  for (const type of ["browser", "mobile", "desktop", "hardware", "airgapped"]) {
    assert.ok(catalog.includes('type: "' + type + '"'), type + " grouping is missing");
  }
  assert.ok(ui.includes("function walletCatalogCardMarkup(wallet, groupLabel)"));
  assert.ok(ui.includes("account-wallet-sr-only"));
  assert.ok(!ui.includes("account-wallet-catalog-cluster"));
  assert.ok(css.includes("grid-template-columns:repeat(3,minmax(0,1fr))"));
  assert.ok(!css.includes("account-wallet-catalog-cluster"));
});

test("wallet catalogue groups flow into one grid so only the final row can be incomplete", () => {
  assert.ok(ui.includes("return availableWallets.map(function (wallet) {"));
  assert.ok(ui.includes("return walletCatalogCardMarkup(wallet, group.accessibleLabel);"));
  assert.ok(css.includes("grid-template-columns:repeat(3,minmax(0,1fr))"));
  assert.ok(!css.includes("account-wallet-catalog-cluster"));
});

test("each wallet brand appears only once in the expanded catalogue", () => {
  const names = [...catalog.matchAll(/name: "([^"]+)"/g)].map(match => match[1]);
  assert.ok(names.length > 20, "the agreed broad wallet catalogue must remain available");
  assert.equal(new Set(names).size, names.length, "wallet names must not be repeated across connection methods");
  for (const wallet of [
    "MetaMask",
    "Trust Wallet",
    "Phantom",
    "Coinbase Wallet",
    "Rabby",
    "OKX Wallet",
    "Bitget Wallet",
    "TokenPocket",
    "Coin98",
    "Core Extension (Ava Labs)",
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
    "SafePal",
    "Exodus",
  ]) {
    assert.ok(catalog.includes('name: "' + wallet + '"'), wallet + " is missing");
  }
  assert.doesNotMatch(catalog, /Phantom \(EVM\)|Coldcard \(PSBT\)/);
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
    "unisat.svg",
    "xverse.svg",
  ]) {
    assert.ok(ui.includes('"' + asset + '"'), asset + " is not mapped to the catalogue");
  }
  assert.match(ui, /WALLET_LOGO_ASSETS/);
  assert.ok(ui.includes('"Xverse": "xverse.svg"'));
  assert.ok(!ui.includes("cdn.prod.website-files.com"), "Xverse logo must not depend on remote CDN");
  assert.match(ui, /wallet-logos\//);
  assert.match(ui, /loading="lazy" decoding="async"/);
  assert.match(ui, /entry\.info\.icon/);
});

test("AstroWallet is not presented until its secure wallet application and signing integration are operational", () => {
  assert.doesNotMatch(ui, /AstroWallet|account-wallet-card-featured|Coming soon/);
});


test("only wallet families with a qualified account-signature adapter are rendered in the chooser", () => {
  assert.match(ui, /WALLET_AUTH_ADAPTERS_READY = Object\.freeze/);
  assert.match(ui, /evm: true/);
  assert.match(ui, /solana: true/);
  assert.match(ui, /bitcoin: true/);
  assert.match(ui, /tron: true/);
  assert.match(ui, /evm: true/);
  assert.match(ui, /solana: true/);
  assert.match(ui, /bitcoin: true/);
  assert.match(ui, /tron: true/);
  assert.match(ui, /var availableWallets = group\.wallets\.filter\(function \(wallet\) \{\s*return WALLET_AUTH_ADAPTERS_READY\[wallet\.family\] === true;/);
  assert.match(ui, /if \(!availableWallets\.length\) return ""/);
  assert.match(ui, /wallet\.family !== "evm"/);
});


test("Solana wallet cards are enabled only for wallets discovered through direct Wallet Standard message-signing capabilities", () => {
  assert.match(ui, /wallet-standard:register-wallet/);
  assert.match(ui, /wallet-standard:app-ready/);
  assert.match(ui, /standard:connect/);
  assert.match(ui, /solana:signOffchainMessage/);
  assert.match(ui, /solana:signMessage/);
  assert.match(ui, /supportedMessageVersions\.indexOf\(1\)/);
  assert.match(ui, /solanaAccountIsMainnet/);
  assert.match(ui, /walletCatalogProviderFor\(wallet, discoveredPrimaryWalletProviders\)/);
  assert.match(ui, /wallet\.family === "solana"/);
  assert.match(ui, /\/api\/account\/primary-wallet\/solana\/options/);
  assert.match(ui, /\/api\/account\/primary-wallet\/solana\/verify/);
  assert.match(worker, /"solana:solana-ed25519-message": "solana-wallet-standard"/);
  assert.match(worker, /"solana:solana-offchain-message-v1": "solana-wallet-standard"/);
  assert.match(worker, /verifySolanaPrimaryWalletSignature/);
  assert.doesNotMatch(ui, /walletconnect|WalletConnect QR/i);
});

test("Bitcoin wallet sign-in is limited to directly detected UniSat, Xverse and Leather mainnet message-signing providers", () => {
  assert.match(ui, /window\.unisat/);
  assert.match(ui, /window\.XverseProviders && window\.XverseProviders\.BitcoinProvider/);
  assert.match(ui, /window\.LeatherProvider/);
  assert.match(ui, /provider\.getChain\(\)/);
  assert.match(ui, /chain\.enum !== "BITCOIN_MAINNET"/);
  assert.match(ui, /provider\.signMessage\(message, "bip322-simple"\)/);
  assert.match(ui, /provider\.request\("wallet_connect"/);
  assert.match(ui, /protocol: "BIP322"/);
  assert.match(ui, /type: "bip322"/);
  assert.match(ui, /network: "mainnet"/);
  assert.match(ui, /\/api\/account\/primary-wallet\/bitcoin\/options/);
  assert.match(ui, /\/api\/account\/primary-wallet\/bitcoin\/verify/);
  assert.match(ui, /primaryEntry\.family === "bitcoin"/);
  assert.match(worker, /"bip122:bitcoin-bip322-simple": "bitcoin-browser-wallet"/);
  assert.match(worker, /issueBitcoinPrimaryWalletAuthenticationChallenge/);
  assert.match(worker, /verifyBitcoinPrimaryWalletAuthentication/);
  assert.match(worker, /verifyBitcoinBip322SimpleSignature/);
  assert.doesNotMatch(ui, /bitcoin-core.*request\(|bitcoin-core.*rpc/i);
  assert.doesNotMatch(ui, /walletconnect|WalletConnect QR/i);
});


test("TronLink is selectable only through a directly detected TIP-6963 provider and its TIP-191 mainnet proof path", () => {
  assert.match(ui, /TIP6963:announceProvider/);
  assert.match(ui, /TIP6963:requestProvider/);
  assert.match(ui, /info\.name !== "TronLink"/);
  assert.match(ui, /info\.rdns !== "org\.tronlink\.www"/);
  assert.match(ui, /announcedTronWalletProviders\.set\(info\.uuid/);
  assert.match(ui, /function refreshTronLinkProviderChoices/);
  assert.match(ui, /window\.tron/);
  assert.match(ui, /eth_requestAccounts/);
  assert.match(ui, /wallet_switchEthereumChain/);
  assert.match(ui, /TRON_MAINNET_CHAIN_ID = "0x2b6653dc"/);
  assert.match(ui, /trx\.signMessageV2\(challenge\.message\)/);
  assert.match(ui, /provider\.request\(\{ method: "eth_chainId" \}\)/);
  assert.match(ui, /provider\.request\(\{ method: "eth_accounts" \}\)/);
  assert.match(ui, /afterSigningTronWeb\.defaultAddress\.base58 !== address/);
  assert.match(ui, /finally \{[\s\S]*?removeListener\("chainChanged"/);
  assert.match(ui, /finally \{[\s\S]*?removeListener\("accountsChanged"/);
  assert.match(ui, /\/api\/account\/primary-wallet\/tron\/options/);
  assert.match(ui, /\/api\/account\/primary-wallet\/tron\/verify/);
  assert.match(ui, /primaryEntry\.family === "tron"/);
  assert.match(worker, /"tron:tip191-message": "tronlink-browser-wallet"/);
  assert.match(worker, /verifyTronPrimaryWalletSignature/);
  assert.match(worker, /transactionAuthorized: false/);
  assert.doesNotMatch(ui, /trx\.sign\s*\(/);
  assert.doesNotMatch(ui, /transactionBuilder|sendRawTransaction/);
  assert.doesNotMatch(ui, /tron_requestAccounts/);
  assert.doesNotMatch(ui, /walletconnect|WalletConnect QR/i);
});

test("the currently visible wallet brands have qualified EVM adapters and Core is categorized as an extension", () => {
  const evmWallets = [...catalog.matchAll(/name: "([^"]+)", family: "evm"/g)].map(match => match[1]);
  assert.deepEqual(evmWallets, [
    "MetaMask",
    "Phantom",
    "Rabby",
    "Core Extension (Ava Labs)",
    "Trust Wallet",
    "Coinbase Wallet",
    "OKX Wallet",
    "Bitget Wallet",
    "TokenPocket",
    "Coin98",
  ]);
  const browserStart = catalog.indexOf('type: "browser"');
  const mobileStart = catalog.indexOf('type: "mobile"');
  const desktopStart = catalog.indexOf('type: "desktop"');
  assert.ok(browserStart >= 0 && mobileStart > browserStart && desktopStart > mobileStart);
  assert.match(catalog.slice(browserStart, mobileStart), /id: "core-wallet"/);
  assert.doesNotMatch(catalog.slice(mobileStart, desktopStart), /id: "core-wallet"/);
});

test("EIP-6963 discovery listener remains installed and direct EVM provider aliases are discovered without relays", () => {
  assert.match(ui, /function ensureEip6963WalletDiscoveryListener\(\)/);
  assert.match(ui, /window\.addEventListener\("eip6963:announceProvider"/);
  assert.doesNotMatch(ui, /removeEventListener\("eip6963:announceProvider"/);
  assert.match(ui, /window\.dispatchEvent\(new Event\("eip6963:requestProvider"\)\)/);
  for (const expression of [
    "window.phantom && window.phantom.ethereum",
    "window.avalanche",
    "window.okxwallet &&",
    "window.bitkeep && window.bitkeep.ethereum",
    "window.tokenpocket && window.tokenpocket.ethereum",
    "window.coin98 && window.coin98.provider",
  ]) {
    assert.ok(ui.includes(expression), expression + " direct provider is missing");
  }
  assert.match(ui, /function canonicalWalletProviderName\(value\)/);
  assert.match(ui, /function walletProviderIdentityKey\(entry, fallbackFamily\)/);
  assert.match(ui, /function walletProviderAlreadyListed\(entries, candidate, fallbackFamily\)/);
  assert.match(ui, /walletProviderAlreadyListed\(target, candidate, "evm"\)/);
  assert.match(ui, /discoveredWalletProviders = deduplicateWalletProviders\(discoveredWalletProviders, "evm"\)/);
  assert.match(ui, /discoveredTronWalletProviders = deduplicateWalletProviders\(discoveredTronWalletProviders, "tron"\)/);
  assert.match(ui, /if \(!injectedProviders\.length && window\.ethereum && typeof window\.ethereum\.request === "function"\)/);
});


test("wallet adapter selection is reflected in both detected and catalogue cards", () => {
  assert.match(ui, /var walletChoiceGrids = \[/);
  assert.match(ui, /getElementById\("account-wallet-detected-grid"\)/);
  assert.match(ui, /getElementById\("account-wallet-provider-grid"\)/);
  assert.match(ui, /card\.setAttribute\("aria-pressed", card\.dataset\.walletProviderId === selectedId/);
});

test("multi-network adapters appear under one wallet brand without losing connection choices", () => {
  assert.match(ui, /function walletProviderBrandGroups\(entries\)/);
  assert.match(ui, /"brand:" \+ brand/);
  assert.match(ui, /function detectedWalletBrandCardMarkup\(entries\)/);
  assert.match(ui, /data-wallet-provider-id=/);
  assert.match(ui, /walletProviderBrandGroups\(discoveredPrimaryWalletProviders\)/);
  assert.match(ui, /Choose a network connection/);
  assert.match(ui, /walletBrandGroups\.length \+ " compatible wallet app"/);
  assert.match(ui, /walletProviderFamilyLabel\(entry\)/);
  assert.match(css, /\.account-wallet-adapter-button/);
  // The raw adapter list remains the source for explicit per-network selection.
  assert.match(ui, /discoveredPrimaryWalletProviders\.forEach\(function \(entry\)/);
});

test("wallet discovery collapses different wrappers for the same installed wallet brand", () => {
  assert.match(ui, /canonicalWalletProviderName/);
  assert.match(ui, /walletProviderIdentityKey\(entry, fallbackFamily\)/);
  assert.match(ui, /family \+ ":" \+ brand/);
  assert.match(ui, /candidateReference === existingReference/);
  assert.match(ui, /discoveredPrimaryWalletProviders = deduplicateWalletProviders\(/);
  assert.match(ui, /discoveredTronWalletProviders = deduplicateWalletProviders/);
  assert.match(ui, /announcedTronWalletProviders\.values\(\)/);
  assert.match(ui, /walletProviderAlreadyListed\(discoveredTronWalletProviders, directEntry, "tron"\)/);
  assert.match(ui, /add that wrapper as a second wallet when individual providers are exposed/);
});

test("the create-account action remains visible in the wallet chooser header", () => {
  const start = ui.indexOf("function walletProviderMarkup(showCreatePrompt)");
  const end = ui.indexOf("\n  function renderSignIn()", start);
  assert.ok(start >= 0 && end > start, "wallet chooser markup must exist");
  const chooser = ui.slice(start, end);
  assert.ok(chooser.includes("account-wallet-picker-header"));
  assert.ok(chooser.includes("showCreatePrompt === true"));
  assert.ok(chooser.includes("New to AstroCrown?"));
  assert.ok(chooser.includes('data-account-mode="create">Create an account'));
  assert.ok(chooser.indexOf("Create an account") < chooser.indexOf("account-wallet-detected-grid"));
  assert.ok(ui.includes("walletProviderMarkup(true)"));
  assert.ok(ui.includes("walletProviderMarkup(false)"));
  assert.ok(css.includes(".account-wallet-picker-header {"));
  assert.ok(css.includes(".account-wallet-create-prompt .account-text-button"));
  assert.ok(css.includes("border:2px solid #c69d2a"));
  assert.ok(css.includes(".account-wallet-picker .account-wallet-detected-card"));
  assert.ok(css.includes("border-color:#e0d2ac"));
  assert.doesNotMatch(ui.slice(end, ui.indexOf("async function refreshBrowserRecognition", end)), /New to AstroCrown\?/);
});

test("fallback wallet cards appear only when no supported wallet family was detected", () => {
  assert.ok(ui.includes("if (!discoveredPrimaryWalletProviders.length) {\n      renderFeaturedWalletFallback(detectedContainer, false);\n    }"));
  assert.ok(ui.includes("var fallbackFeatured = discoveredPrimaryWalletProviders.length === 0 && WALLET_FALLBACK_FEATURED"));
  assert.doesNotMatch(ui, /if \(!discoveredWalletProviders\.length\)/);
});

test("the chooser exposes only provider families with a server-qualified message-proof adapter", () => {
  assert.match(ui, /wallet\.family !== "evm"/);
  assert.match(ui, /window\.addEventListener\("eip6963:announceProvider"/);
  assert.match(ui, /window\.dispatchEvent\(new Event\("eip6963:requestProvider"\)\)/);
  assert.match(ui, /discoverNamedEvmProviders\(discoveredWalletProviders\)/);
  assert.match(ui, /Not available for AstroCrown sign-in yet/);
  assert.match(ui, /wallet-standard:register-wallet/);
  assert.match(ui, /discoverNamedBitcoinProviders\(discoveredBitcoinWalletProviders\)/);
  assert.match(ui, /primaryEntry\.family === "bitcoin"/);
  assert.match(worker, /"eip155:eip191-personal-sign": "evm-eoa"/);
  assert.match(worker, /"solana:solana-ed25519-message": "solana-wallet-standard"/);
  assert.match(worker, /"bip122:bitcoin-bip322-simple": "bitcoin-browser-wallet"/);
  assert.match(worker, /primaryWalletAuthentication: "EIP-191 personal_sign \(EVM\)/);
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

test("sign-up wallet-card clicks connect only and account creation still requires both acknowledgements", () => {
  assert.ok(ui.includes('await authenticateWithPrimaryWallet(false, "", null, true)'));
  assert.ok(ui.includes("walletLossAcknowledged"));
  assert.ok(ui.includes("termsAccepted"));
  assert.ok(ui.includes("Sign message and create account"));
  assert.ok(ui.includes("if (!selectedWalletProviderId || !selectedWalletAddress)"));
  assert.ok(ui.includes("if (!walletLossInput || !walletLossInput.checked)"));
  assert.ok(ui.includes("if (!termsInput || !termsInput.checked)"));
  assert.ok(ui.includes('authenticateWithPrimaryWallet(true, formValue(form, "referralId")'));
});
test("a changed wallet address list cannot silently replace a previously selected owner address", () => {
  assert.match(ui, /var previouslySelectedAddress = requestedAddress \|\| selectedWalletAddress/);
  assert.match(ui, /else if \(!previouslySelectedAddress && accounts\.length === 1\) accountSelect\.value = accounts\[0\]/);
  assert.match(ui, /Your previously selected wallet address is no longer available/);
  assert.match(ui, /AstroCrown will not silently replace your selected owner identity/);
});



test("wallet logos dominate the chooser and MetaMask follows the pointer", () => {
  assert.ok(css.includes("min-height:154px"));
  assert.ok(css.includes("flex:0 0 72px"));
  assert.ok(css.includes("flex:0 0 58px"));
  assert.ok(ui.includes("account-wallet-logo-follow"));
  assert.ok(ui.includes("pointermove"));
  assert.ok(ui.includes("--wallet-follow-x"));
  assert.ok(ui.includes("prefers-reduced-motion: reduce"));
  assert.ok(ui.includes("gif|apng|webp|avif"), "Animated provider image types should remain supported.");
  assert.ok(ui.indexOf("var providerAnimationIcon") < ui.indexOf("var logoMarkup = providerAnimationIcon"), "Provider SVG and animated image sources take precedence over static bundled logos.");
});

test("the header Log In dialog opens before waiting for the account-status request", () => {
  const start = ui.indexOf("async function openAccountDialog()");
  const end = ui.indexOf("function closeDialog()", start);
  assert.ok(start >= 0 && end > start, "header account entry handler must exist");
  const handler = ui.slice(start, end);
  assert.ok(handler.indexOf("dialog.showModal()") >= 0);
  assert.ok(handler.indexOf("dialog.showModal()") < handler.indexOf("await refreshStatus()"));
  assert.ok(handler.includes('setAttribute("aria-busy", "true")'));
  assert.ok(css.includes(".avatar-trigger:focus-visible"));
});

test("the wallet safety explanation appears between account tabs and sign-in wallet choices", () => {
  const start = ui.indexOf("function renderSignIn()");
  const end = ui.indexOf("async function refreshBrowserRecognition()", start);
  assert.ok(start >= 0 && end > start, "sign-in rendering must exist");
  const view = ui.slice(start, end);
  assert.ok(view.indexOf('renderTabs("signin")') < view.indexOf("walletSecurityNoticeMarkup()"));
  assert.ok(view.indexOf("walletSecurityNoticeMarkup()") < view.indexOf("walletProviderMarkup(true)"));
  assert.ok(view.includes("refreshBrowserRecognition();"));
  assert.ok(view.includes("refreshWalletProviderChoices();"));
  assert.ok(!view.includes("refreshBrowserRecognition().then"));
  const noticeStart = ui.indexOf("function walletSecurityNoticeMarkup()");
  const noticeEnd = ui.indexOf("function renderSignIn()", noticeStart);
  const notice = ui.slice(noticeStart, noticeEnd);
  assert.match(notice, /Connecting a wallet requests address access only/);
  assert.match(notice, /off-chain personal message/);
  assert.match(notice, /off-chain personal message to verify control of the selected owner address/);
  assert.match(notice, /does not submit an on-chain transaction, authorize a token approval or charge a network fee/);
  assert.match(notice, /never asks for your seed phrase, private key or recovery phrase/);
  assert.doesNotMatch(notice, /Genesis|qualifying USDT|multiplier|purchase allowance/i);
  assert.match(notice, /Why wallet sign-in\?/);
});

test("the staging notice describes only the permanent AstroCrown account identity", () => {
  const start = ui.indexOf("function renderDevelopmentNotice()");
  const end = ui.indexOf("function walletProviderMarkup", start);
  const notice = ui.slice(start, end);
  assert.match(notice, /STAGING · ASTROCROWN ACCOUNT/);
  assert.match(notice, /permanent wallet-owned AstroCrown identity, not a disposable test account/);
  assert.match(notice, /Creating an AstroCrown account has no registration fee/);
  assert.match(notice, /off-chain ownership message is a no-cost proof of control/);
  assert.match(notice, /primary wallet you intend to retain/);
  assert.match(notice, /AstroCrown cannot replace it or restore access if you lose it/);
  assert.doesNotMatch(notice, /Genesis|qualifying USDT|multiplier|purchase allowance/i);
});

test("AstroCrown account creation presents requirements and wallet selection on one screen", () => {
  const start = ui.indexOf("function renderCreate()");
  const end = ui.indexOf("function renderSuccess()", start);
  assert.ok(start >= 0 && end > start, "account creation rendering must exist");
  const view = ui.slice(start, end);
  const ownerWarning = view.indexOf("Permanent owner-wallet requirement");
  const walletNotice = view.indexOf("walletSecurityNoticeMarkup()");
  const walletPicker = view.indexOf("walletProviderMarkup(false)");
  const submit = view.indexOf("Sign message and create account");
  assert.ok(ownerWarning >= 0 && walletNotice > ownerWarning, "owner requirements must precede the wallet safety explanation");
  assert.ok(walletPicker > walletNotice && submit > walletPicker, "wallet selection and final signature action must appear on the same signup screen");
  assert.ok(view.includes("account-create-screen"));
  assert.ok(view.includes("Create your permanent AstroCrown account using the wallet that will own it"));
  assert.ok(view.includes("immutable owner and identity authority for this account"));
  assert.ok(view.includes("If you permanently lose access to this exact wallet, you permanently lose access to your AstroCrown account"));
  assert.ok(view.includes("terms-of-use.html"));
  assert.ok(view.includes("privacy-policy.html"));
  assert.ok(view.includes("account-wallet-loss-accepted"));
  assert.ok(view.includes("account-wallet-terms-accepted"));
  assert.ok(view.includes("refreshWalletProviderChoices();"));
  assert.doesNotMatch(view, /account-create-review-step|account-create-wallet-step|data-account-create-step/);
  assert.doesNotMatch(view, /Genesis|qualifying USDT|multiplier|purchase allowance/i);
  assert.doesNotMatch(css, /\\.account-genesis-qualification-note/);
  assert.match(ui, /off-chain ownership message is a no-cost proof of control/);
});
test("permanent wallet-owned account and Genesis records are excluded from staging cleanup", async () => {
  const { readFile } = await import("node:fs/promises");
  const continuity = await readFile(
    new URL("../../PERMANENT-ACCOUNT-AND-GENESIS-DATA-CONTINUITY-REQUIREMENTS.md", import.meta.url),
    "utf8",
  );
  const staging = await readFile(
    new URL("../../PRODUCTION-PARITY-STAGING-AND-THREE-PASS-CLEANUP-REQUIREMENTS.md", import.meta.url),
    "utf8",
  );
  assert.match(continuity, /An AstroCrown account is a permanent, wallet-owned platform identity/);
  assert.match(continuity, /must not be removed by staging cleanup/);
  assert.match(continuity, /same stable AstroCrown account ID/);
  assert.match(continuity, /idempotent, evidence-recorded migration/);
  assert.match(continuity, /180-days-of-inactivity clock applies only to the unused remainder/);
  assert.match(staging, /Permanent account and Genesis records are not cleanup targets/);
  assert.match(staging, /Use synthetic records for automated test fixtures and disposable qualification cases/);
});

test("the header Log In control retains the same compact dimensions as the Wallet control", () => {
  assert.match(css, /\.avatar-trigger \{[\s\S]*?min-width: 35px;[\s\S]*?height: 36px;[\s\S]*?padding: 0 10px;/);
  assert.match(homepage, /\.wallet-trigger \{[\s\S]*?height:36px;/);
  assert.doesNotMatch(css, /\.avatar-trigger \{[\s\S]*?min-width: 76px|height: 40px/);
});

test("one optional wallet-family discovery failure cannot hide successful providers from other families", () => {
  const start = ui.indexOf("async function refreshWalletProviderChoices()");
  const end = ui.indexOf("async function discoverAdditionalWalletProviders()", start);
  assert.ok(start >= 0 && end > start, "wallet discovery routine must exist");
  const discovery = ui.slice(start, end);
  for (const family of ["EVM", "Solana", "Bitcoin", "TRON"]) {
    assert.ok(discovery.includes("discoveryFailures.push(\"" + family + "\")"), family + " failures must be isolated");
  }
  assert.match(discovery, /try \{[\s\S]*?discoverNamedEvmProviders/);
  assert.match(discovery, /try \{[\s\S]*?await refreshSolanaWalletStandardChoices\(\)/);
  assert.match(discovery, /try \{[\s\S]*?discoverNamedBitcoinProviders/);
  assert.match(discovery, /try \{[\s\S]*?await refreshTronLinkProviderChoices\(\)/);
  assert.ok(discovery.indexOf("var walletBrandGroups = walletProviderBrandGroups") > discovery.indexOf("discoveredPrimaryWalletProviders = deduplicateWalletProviders"));
  assert.ok(discovery.includes("detectedContainer.hidden = false"));
});

test("the secondary wallet catalogue uses three columns on desktop and two on narrow screens", () => {
  assert.match(css, /\.account-wallet-catalog \{[\s\S]*?grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css, /@media\(max-width:520px\) \{[\s\S]*?\.account-wallet-catalog \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\); \}/);
});

test("sign-up presents owner requirements, acknowledgements and wallet choice in one screen", () => {
  const start = ui.indexOf("function renderCreate()");
  const end = ui.indexOf("function renderSuccess()", start);
  assert.ok(start >= 0 && end > start, "sign-up rendering must exist");
  const view = ui.slice(start, end);
  assert.ok(view.indexOf("Permanent owner-wallet requirement") < view.indexOf("walletProviderMarkup(false)"));
  assert.ok(view.includes("immutable owner and identity authority"));
  assert.ok(view.includes("Never enter or send your seed phrase or private key"));
  assert.ok(view.includes("walletLossAcknowledged"));
  assert.ok(view.includes("termsAccepted"));
  assert.ok(view.includes("Terms of Use"));
  assert.ok(view.includes("Privacy Policy"));
  assert.ok(view.includes("Sign message and create account"));
  assert.ok(view.includes("Already have an account?"));
  assert.ok(view.includes("How wallet identity and transaction safety work"));
  assert.doesNotMatch(view, /account-create-review-step|account-create-wallet-step|data-account-create-step/);
});

test("signup begins read-only wallet discovery before wallet access and requires both acknowledgements before account creation", () => {
  const renderStart = ui.indexOf("function renderCreate()");
  const renderEnd = ui.indexOf("function renderSuccess()", renderStart);
  assert.ok(renderStart >= 0 && renderEnd > renderStart, "signup rendering must exist");
  const render = ui.slice(renderStart, renderEnd);
  assert.ok(render.indexOf("walletProviderMarkup(false)") >= 0);
  assert.ok(render.indexOf("refreshWalletProviderChoices();") > render.indexOf("content.innerHTML"));

  const discoveryStart = ui.indexOf("async function refreshWalletProviderChoices()");
  const discoveryEnd = ui.indexOf("async function discoverAdditionalWalletProviders()", discoveryStart);
  assert.ok(discoveryStart >= 0 && discoveryEnd > discoveryStart, "primary wallet discovery must exist");
  const discovery = ui.slice(discoveryStart, discoveryEnd);
  assert.ok(discovery.includes('window.dispatchEvent(new Event("eip6963:requestProvider"))'));
  assert.doesNotMatch(discovery, /eth_requestAccounts|personal_sign|wallet_requestPermissions/);

  const cardStart = ui.indexOf("if (button.dataset.walletProviderId)");
  const cardEnd = ui.indexOf('if (button.dataset.accountMode === "signin"', cardStart);
  assert.ok(cardStart >= 0 && cardEnd > cardStart, "explicit wallet-card interaction must exist");
  const cardHandler = ui.slice(cardStart, cardEnd);
  assert.ok(cardHandler.includes('authenticateWithPrimaryWallet(false, "", null, true)'));

  const submitStart = ui.indexOf('content.addEventListener("submit", async function (event)');
  const submitEnd = ui.indexOf('content.addEventListener("change"', submitStart);
  assert.ok(submitStart >= 0 && submitEnd > submitStart, "signup submit handler must exist");
  const submit = ui.slice(submitStart, submitEnd);
  assert.ok(submit.indexOf("walletLossInput.checked") < submit.indexOf("authenticateWithPrimaryWallet(true"));
  assert.ok(submit.indexOf("termsInput.checked") < submit.indexOf("authenticateWithPrimaryWallet(true"));
});
test("wallet cards use the same shared push/release sound controller as Market Discovery", () => {
  assert.ok(homepage.includes('button:not(:disabled)'));
  assert.ok(homepage.includes('playMechanicalSound("push")'));
  assert.ok(homepage.includes('playMechanicalSound("release")'));
  assert.ok(homepage.includes("addPrecisionClick(context, output, 0.035, 0.010, 1550)"));
  assert.ok(homepage.includes("addPrecisionClick(context, output, 0.032, 0.011, 1900)"));
  assert.ok(ui.includes('class="account-wallet-card account-wallet-detected-card" type="button"'));
});
