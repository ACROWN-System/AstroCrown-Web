import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const ui = await readFile(
  new URL("../../prototype/account-ui.js", import.meta.url),
  "utf8",
);
const adminWalletUi = await readFile(
  new URL("../../prototype/admin-wallet-ui.js", import.meta.url),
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
const noticeCss = await readFile(
  new URL("../../../page-status-notice.css", import.meta.url),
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

test("wallet chooser, agreement links and connection status share the site visual language", () => {
  const dialogStyleStart = css.indexOf(".account-dialog {");
  const dialogStyleEnd = css.indexOf(".account-dialog::backdrop", dialogStyleStart);
  assert.ok(dialogStyleStart >= 0 && dialogStyleEnd > dialogStyleStart);
  assert.match(css, /\.account-wallet-picker \{[\s\S]*?background:#fff/);
  assert.match(css, /\.account-agreement a \{[\s\S]*?text-decoration:underline/);
  assert.match(css, /\.account-agreement-error[\s\S]*?color:#ff777d/);
  assert.match(css, /\.wallet-session-item\.is-active/);
  assert.match(css, /\.wallet-add-section > summary/);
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
  assert.doesNotMatch(ui, /WalletConnect QR|WalletConnectProvider|walletconnect:\/\/|WalletConnectModal|@walletconnect\//i);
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
  assert.doesNotMatch(ui, /WalletConnect QR|WalletConnectProvider|walletconnect:\/\/|WalletConnectModal|@walletconnect\//i);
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
  assert.doesNotMatch(ui, /WalletConnect QR|WalletConnectProvider|walletconnect:\/\/|WalletConnectModal|@walletconnect\//i);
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

test("the wallet chooser has no duplicate account-creation link or retired tabs", () => {
  const start = ui.indexOf("function walletProviderMarkup(context)");
  const end = ui.indexOf("\n  function walletSecurityNoticeMarkup", start);
  assert.ok(start >= 0 && end > start);
  const chooser = ui.slice(start, end);
  assert.ok(chooser.includes("account-wallet-picker-header"));
  assert.ok(chooser.includes("account-wallet-detected-grid"));
  assert.ok(chooser.includes("account-wallet-more"));
  assert.doesNotMatch(chooser, /New to AstroCrown|Create an account|data-account-mode/);
  assert.doesNotMatch(ui, /renderTabs|data-account-mode|Already have an account\?/);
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

test("non-detected wallet cards open concise official installation guidance without connecting", () => {
  assert.match(ui, /var WALLET_INSTALLATION_URLS = Object\.freeze\(/);
  assert.match(ui, /function showWalletInstallationDialog\(walletId, walletName\)/);
  assert.match(ui, /link\.target = "_blank"/);
  assert.match(ui, /link\.rel = "noopener noreferrer"/);
  assert.match(ui, /dismiss\.textContent = "×"/);
  assert.match(ui, /dismiss\.setAttribute\("aria-label", "Close wallet installation dialog"\)/);
  assert.match(ui, /dismiss\.addEventListener\("click", function \(\) \{[\s\S]*?dialog\.close\(\)/);
  assert.match(ui, /refresh\.textContent = "Refresh"/);
  assert.match(ui, /refresh\.addEventListener\("click", function \(\) \{[\s\S]*?window\.location\.reload\(\)/);
  assert.match(ui, /Install the " \+ selectedName \+\s*" extension using the official link below\. When you return to AstroCrown, click Refresh to detect the wallet\."/);
  assert.doesNotMatch(ui, /Return to AstroCrown|Install or enable the extension in a supported browser profile|appears under Detected wallets, select it and press Connect/);
  assert.match(ui, /showWalletInstallationDialog\(button\.dataset\.walletCatalogId, selectedName\)/);
  assert.doesNotMatch(ui, /catalogHelp\.textContent = guidance/);
  for (const walletId of [
    "xverse", "unisat", "leather", "tronlink", "metamask", "phantom", "rabby",
    "core-wallet", "solflare", "backpack", "trust-wallet", "coinbase-wallet",
    "okx-wallet", "bitget-wallet", "tokenpocket", "coin98",
  ]) {
    assert.match(ui, new RegExp('"' + walletId + '": "https://'));
  }
});

test("a catalogue card cannot silently choose a wallet that was not detected", () => {
  assert.match(ui, /button\.dataset\.walletCatalogId && !button\.dataset\.walletProviderId/);
  assert.match(ui, /showWalletInstallationDialog\(button\.dataset\.walletCatalogId, selectedName\)/);
  assert.match(ui, /if \(button\.dataset\.walletCatalogId && !button\.dataset\.walletProviderId\) \{[\s\S]*?showWalletInstallationDialog\(button\.dataset\.walletCatalogId, selectedName\);\s*return;\s*\}/);
  assert.match(ui, /selectedWalletProviderFromForm/);
  assert.match(ui, /Select a detected wallet card before continuing/);
});

test("Wallet popup browser connections remain separate from persistent Account dashboard wallets", () => {
  const walletStart = ui.indexOf("function renderWalletOnly()");
  const walletEnd = ui.indexOf("async function refreshBrowserRecognition()", walletStart);
  const walletView = ui.slice(walletStart, walletEnd);
  assert.match(walletView, /walletSessionListMarkup\(\)/);
  assert.match(ui, /var walletOnlyConnections = \[\]/);
  assert.doesNotMatch(walletView, /accountState\.linkedWallets|primaryIdentityWallet/);
  assert.match(ui, /var primaryWallet = accountState\.primaryIdentityWallet \|\| \{\}/);
  assert.match(ui, /var linkedWallets = Array\.isArray\(accountState\.linkedWallets\)/);
  assert.match(ui, /additionalWalletManagerMarkup\(linkedWallets, primaryWallet\)/);
  assert.match(ui, /Additional-wallet linking is currently qualified only for accounts whose permanent owner is an EVM wallet/);
});

test("detected wallet cards select first and the Wallet-only Connect action starts the connection", () => {
  assert.doesNotMatch(ui, /id="account-wallet-signin"/);
  assert.doesNotMatch(ui, />Sign in with wallet<\/button>/);
  assert.match(ui, /id="wallet-only-connect-action" type="button" disabled>Connect/);
  assert.match(css, /\.wallet-only-connect-action \{ width:100%; margin-top:10px; \}/);
  assert.match(ui, /if \(button\.id === "wallet-only-connect-action"\) \{\s*await connectWalletOnlyFromCurrentSelection\(\);/);
  assert.match(ui, /if \(mode === "signin"\) \{\s*await beginPrimaryWalletSignIn\(\);/);
  assert.match(ui, /showAgreementGate\("account"\)/);
  assert.match(ui, /showAgreementGate\("wallet"\)/);
  const walletCardHandler = ui.slice(ui.indexOf("if (button.dataset.walletProviderId)"), ui.indexOf('if (button.id === "open-account-hub")'));
  assert.match(walletCardHandler, /Wallet selected\. Review the selection, then choose Connect/);
  assert.doesNotMatch(walletCardHandler, /connectWalletOnlyFromCurrentSelection/);
  assert.match(ui, /accounts\.length === 1\) accountSelect\.value = accounts\[0\]/);
  assert.match(ui, /function recordWalletOnlyAgreement\(wallet\)/);
  assert.match(ui, /\/api\/wallet\/connection\/consent/);
  assert.match(ui, /accountCreated: false/);
  assert.match(ui, /accountLinked: false/);
  assert.match(ui, /transactionAuthorized: false/);
  assert.match(ui, /walletSessionRecordStorageKey = "astrocrown\.wallet-session\.v3"/);
  assert.match(ui, /localStorage\.getItem\(walletSessionRecordStorageKey\)/);
  assert.match(ui, /localStorage\.setItem\(walletSessionRecordStorageKey/);
  assert.match(ui, /provider\.request\("wallet_getAccount", null\)/);
  assert.doesNotMatch(ui, /sessionStorage\.setItem\([^,]*(?:signature|private|secret|seed)/i);
  assert.match(ui, /Bitcoin Core is a desktop\/full-node application/);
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

test("Account and Wallet entry points open distinct contexts with identical compact agreement wording", () => {
  const start = ui.indexOf("async function openAccountDialog()");
  const end = ui.indexOf("function openWalletDialog()", start);
  assert.ok(start >= 0 && end > start);
  const accountHandler = ui.slice(start, end);
  assert.ok(accountHandler.indexOf("dialog.showModal()") < accountHandler.indexOf("await refreshStatus()"));
  assert.ok(accountHandler.includes('setAttribute("aria-busy", "true")'));
  assert.ok(homepage.includes('<span>Account</span>'));
  assert.ok(homepage.indexOf('id="open-account-dialog"') < homepage.indexOf('id="wallet-connect-trigger"'));
  assert.ok(ui.includes("astrocrown:open-wallet-dialog"));
  assert.ok(homepage.includes("astrocrown:header-wallet-connect"));
  const accountStart = ui.indexOf("function renderSignIn()");
  const accountEnd = ui.indexOf("function hydrateWalletSessionConnections()", accountStart);
  const accountView = ui.slice(accountStart, accountEnd);
  const walletStart = ui.indexOf("function renderWalletOnly()");
  const walletEnd = ui.indexOf("async function refreshBrowserRecognition()", walletStart);
  const walletView = ui.slice(walletStart, walletEnd);
  assert.match(ui, /function agreementMarkup\(context\)/);
  assert.match(ui, /I agree to the <a href=/);
  assert.match(ui, /Terms &amp; Conditions · Last updated:/);
  assert.match(ui, /Privacy Policy · Last updated:/);
  assert.ok(accountView.includes('agreementMarkup("account")'));
  assert.ok(walletView.includes('agreementMarkup("wallet")'));
  assert.ok(walletView.indexOf("Connected wallets") < walletView.indexOf("Add wallet"));
  assert.doesNotMatch(accountView, /Genesis/);
  assert.doesNotMatch(walletView, /Genesis/);
  const noticeStart = ui.indexOf("function walletSecurityNoticeMarkup(context)");
  const noticeEnd = ui.indexOf("function ownerWalletWarningMarkup()", noticeStart);
  const notice = ui.slice(noticeStart, noticeEnd);
  assert.match(notice, /off-chain message signature to prove control of the permanent owner wallet/);
  assert.match(notice, /does not create an AstroCrown account, link the wallet to an account or authorize a transaction/);
  assert.match(notice, /never asks for your seed phrase, private key or recovery phrase/);
});

test("the staging notice describes only the permanent AstroCrown account identity", () => {
  const start = ui.indexOf("function renderDevelopmentNotice()");
  const end = ui.indexOf("function walletProviderMarkup", start);
  const notice = ui.slice(start, end);
  assert.match(notice, /STAGING · ACCOUNT/);
  assert.match(notice, /Registration is free/);
  assert.match(notice, /off-chain wallet signature/);
  assert.match(notice, /never submits a blockchain transaction or authorizes spending/);
  assert.match(notice, /primary owner wallet/);
  assert.match(notice, /cannot be replaced or recovered by AstroCrown/);
  assert.doesNotMatch(notice, /Genesis|qualifying USDT|multiplier|purchase allowance/i);
});

test("new-account-only owner warning remains a separate acknowledgement and explicit action", () => {
  const start = ui.indexOf("function ownerWalletWarningMarkup()");
  const end = ui.indexOf("function renderSignIn()", start);
  assert.ok(start >= 0 && end > start);
  const warning = ui.slice(start, end);
  assert.match(warning, /account-new-owner-panel" hidden/);
  assert.match(warning, /Permanent owner-wallet requirement/);
  assert.match(warning, /permanent owner and identity authority/);
  assert.match(warning, /If you permanently lose access to this exact wallet, you permanently lose access to your AstroCrown account/);
  assert.match(warning, /account-wallet-loss-accepted/);
  assert.match(warning, /Create account/);
  assert.doesNotMatch(warning, /Terms &amp; Conditions|Privacy Policy/);
  assert.doesNotMatch(warning, /Genesis|qualifying USDT|multiplier|purchase allowance/i);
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

test("the authenticated Account avatar opens a compact menu by explicit click and supports keyboard dismissal", () => {
  assert.match(noticeCss, /\.site-header \.avatar-trigger:not\(\.is-authenticated\)\{width:auto;min-width:82px/);
  assert.match(noticeCss, /\.site-header \.avatar-trigger\.is-authenticated\{width:auto;min-width:64px;max-width:none/);
  assert.match(ui, /account-avatar-trigger-mark/);
  assert.match(ui, /account-avatar-trigger-menu-icon/);
  assert.match(css, /\.account-menu-panel/);
  assert.match(ui, /document\.addEventListener\("click", function \(event\) \{[\s\S]*?target\.closest\("#open-account-dialog"\)/);
  assert.doesNotMatch(ui, /openButton\.addEventListener\("click"/);
  assert.match(ui, /openButton\.dataset\.accountAuthenticated = authenticated \? "true" : "false"/);
  assert.match(ui, /function openAccountMenu\(focusFirst\)/);
  assert.match(ui, /accountMenu\.addEventListener\("focusout"/);
  assert.match(ui, /accountMenu\.addEventListener\("keydown"/);
  assert.doesNotMatch(ui, /accountMenuSlot\.addEventListener\("mouseenter"/);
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

test("one Account dialog handles both returning users and new owners without signup tabs", () => {
  const start = ui.indexOf("function renderSignIn()");
  const end = ui.indexOf("function hydrateWalletSessionConnections()", start);
  const view = ui.slice(start, end);
  assert.match(view, /agreementMarkup\("account"\)/);
  assert.match(view, /ownerWalletWarningMarkup\(\)/);
  assert.match(ui, /function ownerWalletWarningMarkup\(\)[\s\S]*?account-new-owner-panel/);
  assert.match(ui, /function beginPrimaryWalletSignIn\(\)/);
  assert.match(ui, /ACCOUNT_CREATION_REQUIRES_OWNER_ACKNOWLEDGEMENT/);
  assert.match(ui, /function createAccountAfterOwnerAcknowledgement\(\)/);
  assert.match(ui, /Welcome back!/);
  assert.match(ui, /Account created successfully/);
  assert.match(ui, /function finishPrimaryWalletAuthentication\(result, created\)/);
  assert.doesNotMatch(ui, /renderTabs|renderCreate|renderSuccess|data-account-mode|Sign Up|Already have an account\?/);
});

test("provider discovery is read-only and both context-specific agreement gates precede wallet access", () => {
  const discoveryStart = ui.indexOf("async function refreshWalletProviderChoices()");
  const discoveryEnd = ui.indexOf("async function discoverAdditionalWalletProviders()", discoveryStart);
  assert.ok(discoveryStart >= 0 && discoveryEnd > discoveryStart);
  const discovery = ui.slice(discoveryStart, discoveryEnd);
  assert.ok(discovery.includes('window.dispatchEvent(new Event("eip6963:requestProvider"))'));
  assert.doesNotMatch(discovery, /eth_requestAccounts|personal_sign|wallet_requestPermissions/);
  const gate = ui.indexOf("function showAgreementGate(context)");
  const connect = ui.indexOf("async function connectWalletOnlyFromCurrentSelection()");
  const account = ui.indexOf("async function beginPrimaryWalletSignIn()");
  assert.ok(gate >= 0 && connect > gate && account > gate);
  assert.match(ui.slice(connect, connect + 650), /showAgreementGate\("wallet"\)/);
  assert.match(ui.slice(account, account + 650), /showAgreementGate\("account"\)/);
  assert.match(worker, /validateAccountAgreement\(payload\)/);
  assert.match(ui, /accountTermsVersion/);
  assert.match(ui, /walletTermsVersion/);
  assert.match(ui, /privacyPolicyVersion/);
});

test("wallet cards use the same shared push/release sound controller as Market Discovery", () => {
  assert.ok(homepage.includes('button:not(:disabled)'));
  assert.ok(homepage.includes('playMechanicalSound("push")'));
  assert.ok(homepage.includes('playMechanicalSound("release")'));
  assert.ok(homepage.includes("addPrecisionClick(context, output, 0.035, 0.010, 1550)"));
  assert.ok(homepage.includes("addPrecisionClick(context, output, 0.032, 0.011, 1900)"));
  assert.ok(ui.includes('class="account-wallet-card account-wallet-detected-card'));
});


test("wallet-only agreement writes are capped per originating IP before per-wallet rate limits", () => {
  const start = worker.indexOf("async function recordWalletOnlyAgreement");
  const end = worker.indexOf("\nasync function status", start);
  assert.ok(start >= 0 && end > start, "wallet-only agreement endpoint must exist");
  const endpoint = worker.slice(start, end);
  const ipLimit = 'await rateLimit(db, env, request, "wallet-only-agreement-ip", "shared", 60, 300);';
  const identityLimit = 'await rateLimit(db, env, request, "wallet-only-agreement", identityDigest, 20, 300);';
  assert.ok(endpoint.includes(ipLimit), "a fixed per-IP/action ceiling must exist");
  assert.ok(endpoint.includes(identityLimit), "the per-wallet limit must remain in place");
  assert.ok(endpoint.indexOf(ipLimit) < endpoint.indexOf(identityLimit), "the IP ceiling must run before identity buckets are created");
});

test("Bitcoin Add wallet connection refreshes the provider and verifies its current mainnet address", () => {
  assert.match(ui, /async function connectBitcoinWallet\(entry, forceRefresh\)/);
  assert.match(ui, /if \(forceRefresh !== true && entry\.bitcoinNetwork === "mainnet" &&\s*Array\.isArray\(entry\.bitcoinAccounts\)\) return entry\.bitcoinAccounts/);
  assert.match(ui, /entry\.bitcoinAccounts = null;[\s\S]*?entry\.bitcoinNetwork = "";/);
  assert.match(ui, /var accounts = await connectBitcoinWallet\(entry, true\)/);
  assert.match(ui, /entry\.bitcoinNetwork = "mainnet"/);
  assert.match(ui, /entry\.bitcoinNetwork !== "mainnet"/);
  assert.match(ui, /bitcoinNetworkIsMainnet\(connected\.network\)/);
  assert.match(ui, /leatherNetwork && !bitcoinNetworkIsMainnet\(leatherNetwork\)/);
  assert.match(ui, /await walletNetworkForEntry\(entry\)/);
  assert.doesNotMatch(
    ui,
    /if \(entry\.family === "bitcoin"\) return \{ chainNamespace: "bip122", chainReference: "000000000019d6689c085ae165831e93" \}/,
    "Bitcoin mainnet must not be asserted solely from the wallet family",
  );
});

test("EVM wallet reuse checks already-authorized addresses before requesting account access", () => {
  const authStart = ui.indexOf("async function authenticateWithPrimaryWallet");
  const providerStart = ui.indexOf("var provider = selectedWalletProviderFromForm();", authStart);
  const accountSelectStart = ui.indexOf('var accountSelect = document.getElementById("account-wallet-account");', providerStart);
  assert.ok(authStart >= 0 && providerStart > authStart && accountSelectStart > providerStart);
  const accessFlow = ui.slice(providerStart, accountSelectStart);
  const existingAccessCheck = accessFlow.indexOf('var accounts = await provider.request({ method: "eth_accounts" });');
  const interactiveAccessRequest = accessFlow.indexOf('accounts = await provider.request({ method: "eth_requestAccounts" });');
  assert.ok(existingAccessCheck >= 0, "existing EVM permission must be checked first");
  assert.ok(interactiveAccessRequest > existingAccessCheck, "interactive account access is only the fallback");
  assert.match(accessFlow, /if \(!Array\.isArray\(accounts\) \|\| !accounts\.length\) \{/);
  assert.doesNotMatch(accessFlow, /wallet_requestPermissions/, "MetaMask-specific permission requests must not precede the existing-access check");
  assert.doesNotMatch(accessFlow, /walletAccessGrantedProviderId/, "connection reuse must be based on provider authorization, not a tab-local flag");
});

test("administrator wallet connect button captures its pending request and first enrollment is owner-bound", () => {
  const requestStart = adminWalletUi.indexOf("function requestHeaderWalletConnection(options)");
  const requestEnd = adminWalletUi.indexOf('document.addEventListener("astrocrown:header-wallet-connect"', requestStart);
  assert.ok(requestStart >= 0 && requestEnd > requestStart);
  const requestFlow = adminWalletUi.slice(requestStart, requestEnd);
  assert.match(requestFlow, /var pending = pendingHeaderWalletConnection/);
  assert.match(requestFlow, /pendingHeaderWalletConnection !== pending \|\| pending\.connecting/);
  assert.match(requestFlow, /options && options\.firstEnrollment/);
  assert.match(requestFlow, /No administrator wallet is registered yet/);
  assert.match(adminWalletUi, /primaryIdentityWallet\.chainNamespace !== "eip155"/);
  assert.match(adminWalletUi, /primaryIdentityWallet\.address\.toLowerCase\(\)/);
  assert.match(adminWalletUi, /accountStatus\.primaryIdentityWallet/);
  assert.match(adminWalletUi, /requestJson\("\/api\/account\/status"\)/);
  assert.match(adminWalletUi, /requestJson\("\/api\/admin\/wallet-enrollment-challenge"/);
  assert.match(adminWalletUi, /requestJson\("\/api\/admin\/wallet-enrollment-verify"/);
});

test("administrator wallet request exposes a direct connection action without widening authority", () => {
  assert.match(adminWalletUi, /id="admin-wallet-connect-start">Connect administrator wallet/);
  assert.match(adminWalletUi, /connectButton\.addEventListener\("click", function \(\) \{[\s\S]*?dispatchEvent\(new CustomEvent\("astrocrown:header-wallet-connect"\)\)/);
  assert.match(adminWalletUi, /connectButton\.focus\(\)/);
  assert.match(adminWalletUi, /requestJson\("\/api\/account\/status"\)/);
  assert.match(adminWalletUi, /accountStatus\.adminRoleAssigned !== true/);
  assert.match(adminWalletUi, /requestJson\("\/api\/admin\/wallet-options"\)/);
  assert.match(adminWalletUi, /walletOptions\.wallets\.find/);
  assert.match(adminWalletUi, /requestJson\("\/api\/admin\/wallet-challenge"/);
  assert.match(adminWalletUi, /requestJson\("\/api\/admin\/wallet-verify"/);
  assert.doesNotMatch(adminWalletUi, /eth_sendTransaction|eth_signTransaction|wallet_sendCalls|sendTransaction\s*\(/);
  assert.match(homepage, /Connect administrator wallet/);
});

test("administrator wallet and account requests retain their active workspace context", () => {
  assert.match(ui, /Object\.defineProperty\(window, "AstroCrownAccountWorkspaceAPI"/);
  assert.match(ui, /apiPath: function \(path\)[\s\S]*?return "\/w\/" \+ accountWorkspaceId \+ path/);
  assert.match(ui, /window\.AstroCrownAccountWorkspaceAPI\.apiPath\(path\)/);

  const routeHelper = adminWalletUi.indexOf("function workspaceApiPath(path)");
  const requestHelper = adminWalletUi.indexOf("async function requestJson(path, body)");
  assert.ok(routeHelper >= 0 && requestHelper > routeHelper);
  assert.match(adminWalletUi.slice(routeHelper, requestHelper), /AstroCrownAccountWorkspaceAPI/);
  assert.match(adminWalletUi.slice(routeHelper, requestHelper), /throw new Error\("The account workspace context is unavailable/);
  assert.match(adminWalletUi, /fetch\(workspaceApiPath\(path\), options\)/);
  assert.doesNotMatch(adminWalletUi, /fetch\(path, options\)/);
  assert.match(adminWalletUi, /requestJson\("\/api\/admin\/wallet-options"/);
  assert.match(adminWalletUi, /requestJson\("\/api\/account\/status"/);
});

  assert.match(adminWalletUi, /id="admin-wallet-connect-start">Connect administrator wallet/);
  assert.match(adminWalletUi, /connectButton\.addEventListener\("click", function \(\) \{[\s\S]*?dispatchEvent\(new CustomEvent\("astrocrown:header-wallet-connect"\)\)/);
  assert.match(adminWalletUi, /connectButton\.focus\(\)/);
  assert.match(adminWalletUi, /requestJson\("\/api\/account\/status"\)/);
  assert.match(adminWalletUi, /accountStatus\.adminRoleAssigned !== true/);
  assert.match(adminWalletUi, /requestJson\("\/api\/admin\/wallet-options"\)/);
  assert.match(adminWalletUi, /walletOptions\.wallets\.find/);
  assert.match(adminWalletUi, /requestJson\("\/api\/admin\/wallet-challenge"/);
  assert.match(adminWalletUi, /requestJson\("\/api\/admin\/wallet-verify"/);
  assert.doesNotMatch(adminWalletUi, /eth_sendTransaction|eth_signTransaction|wallet_sendCalls|sendTransaction\s*\(/);
  assert.match(homepage, /Connect administrator wallet/);
});

test("administrator wallet and account requests retain their active workspace context", () => {
  assert.match(ui, /Object\.defineProperty\(window, "AstroCrownAccountWorkspaceAPI"/);
  assert.match(ui, /apiPath: function \(path\)[\s\S]*?return "\/w\/" \+ accountWorkspaceId \+ path/);
  assert.match(ui, /window\.AstroCrownAccountWorkspaceAPI\.apiPath\(path\)/);

  const routeHelper = adminWalletUi.indexOf("function workspaceApiPath(path)");
  const requestHelper = adminWalletUi.indexOf("async function requestJson(path, body)");
  assert.ok(routeHelper >= 0 && requestHelper > routeHelper);
  assert.match(adminWalletUi.slice(routeHelper, requestHelper), /AstroCrownAccountWorkspaceAPI/);
  assert.match(adminWalletUi.slice(routeHelper, requestHelper), /throw new Error\("The account workspace context is unavailable/);
  assert.match(adminWalletUi, /fetch\(workspaceApiPath\(path\), options\)/);
  assert.doesNotMatch(adminWalletUi, /fetch\(path, options\)/);
  assert.match(adminWalletUi, /requestJson\("\/api\/admin\/wallet-options"/);
  assert.match(adminWalletUi, /requestJson\("\/api\/account\/status"/);
});
