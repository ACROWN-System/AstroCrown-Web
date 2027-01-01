import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";

const workerRoot = resolve(import.meta.dirname, "..");
const repositoryRoot = resolve(workerRoot, "../../..");
const publicRoot = resolve(workerRoot, "public");

async function readPublic(path) {
  return readFile(resolve(publicRoot, path), "utf8");
}

function readPageStatusConfig(html) {
  const marker = '<script type="application/json" id="astro-page-status-config">';
  const start = html.indexOf(marker);
  const end = html.indexOf("</script>", start);
  assert.ok(start >= 0 && end > start, "Missing page-status config.");
  return JSON.parse(html.slice(start + marker.length, end));
}

test("all staging/browser qualification workflows build Token Studio before copying the restricted site", async () => {
  const workflowPaths = [
    ".github/workflows/account-staging-worker-qualification.yml",
    ".github/workflows/account-browser-wallet-qualification.yml",
    ".github/workflows/account-remote-browser-qualification.yml"
  ];
  for (const relativePath of workflowPaths) {
    const workflow = await readFile(resolve(repositoryRoot, relativePath), "utf8");
    const buildPosition = workflow.indexOf("npm --prefix ../../token-generator run build");
    const sitePosition = workflow.indexOf("npm run build:site");
    assert.ok(buildPosition >= 0, relativePath + " must build the isolated Token Studio bundle");
    assert.ok(sitePosition > buildPosition, relativePath + " must build Token Studio before copying the restricted site");
  }
  const browserWorkflow = await readFile(resolve(repositoryRoot, ".github/workflows/account-browser-wallet-qualification.yml"), "utf8");
  assert.ok(browserWorkflow.includes("python scripts/test-token-studio-browser-qualification.py"),
    "Chromium wallet qualification must exercise the Token Studio DevNet UI");
  const tokenStudioBrowserTest = await readFile(resolve(workerRoot, "scripts/test-token-studio-browser-qualification.py"), "utf8");
  const tokenStudioCompatibility = await readFile(resolve(repositoryRoot, "development/token-generator/asset-compatibility.mjs"), "utf8");
  const tokenStudioCostCatalogue = await readFile(resolve(repositoryRoot, "development/token-generator/provider-cost-catalogue.mjs"), "utf8");
  const tokenStudioLiquiditySimulator = await readFile(resolve(repositoryRoot, "development/token-generator/liquidity-simulator.mjs"), "utf8");
  const tokenStudioMediaProviders = await readFile(resolve(repositoryRoot, "development/token-generator/media-provider-qualification.mjs"), "utf8");
  const tokenStudioComposer = await readFile(resolve(repositoryRoot, "development/token-generator/composer.js"), "utf8");
  const tokenStudioMediaProviderQualification = await readFile(resolve(repositoryRoot, "development/token-generator/MEDIA-PROVIDER-QUALIFICATION.md"), "utf8");
  assert.match(tokenStudioMediaProviders, /qualificationStatus:"research-candidate"/);
  assert.match(tokenStudioMediaProviders, /exactEndpoint402CheckRequired:true/);
  assert.match(tokenStudioMediaProviders, /function selectQualifiedMediaProvider/);
  assert.doesNotMatch(tokenStudioMediaProviders, /qualificationStatus:"qualified"/);
  assert.doesNotMatch(tokenStudioComposer, /media-provider-qualification/);
  assert.match(tokenStudioMediaProviderQualification, /No provider is production-qualified or enabled/);
  assert.match(tokenStudioMediaProviderQualification, /exact 402 challenge/);
  assert.match(tokenStudioCostCatalogue, /calculateOpenAiImageCost/);
  assert.match(tokenStudioCostCatalogue, /calculateCloudflareR2StandardMonthlyCost/);
  assert.match(tokenStudioCostCatalogue, /validateArIoTurboUploadQuote/);
  assert.match(tokenStudioCostCatalogue, /customerPriceBookConfigured: false/);
  assert.match(tokenStudioCostCatalogue, /assessFixedServicePriceCoverage/);
  assert.match(tokenStudioCostCatalogue, /acceptsCrypto === true/);
  assert.match(tokenStudioLiquiditySimulator, /simulateConstantProductSwap/);
  assert.match(tokenStudioLiquiditySimulator, /BigInt/);
  assert.match(tokenStudioBrowserTest, /liquidity-simulation-result/);
  assert.match(tokenStudioBrowserTest, /The local liquidity simulator must not invoke blockchain RPC/);
  assert.match(tokenStudioBrowserTest, /provider-cost-catalogue/);
  assert.match(tokenStudioCompatibility, /getAssetFormatCompatibility/);
  assert.match(tokenStudioCompatibility, /animation_url/);
  assert.match(tokenStudioBrowserTest, /asset-compatibility-summary/);
  assert.match(tokenStudioBrowserTest, /decimals\.select_option\("0"\)/);
  assert.match(tokenStudioBrowserTest, /getGenesisHash/);
  assert.match(tokenStudioBrowserTest, /getFeeForMessage/);
  assert.match(tokenStudioBrowserTest, /signTransaction/);
  assert.match(tokenStudioBrowserTest, /rejectNextSignature/);
  assert.match(tokenStudioBrowserTest, /wallet balance changed after the quote and is now insufficient/);
  assert.match(tokenStudioBrowserTest, /wallet_signature_rejections/);
  assert.match(tokenStudioBrowserTest, /transaction_submissions/);
  assert.match(tokenStudioBrowserTest, /assert rpc_methods\.count\("sendTransaction"\) == 0/);
  assert.match(tokenStudioBrowserTest, /EXPECTED_GENESIS_HASH/);
  const deployScript = await readFile(resolve(workerRoot, "scripts/deploy-staging.mjs"), "utf8");
  const tokenStudioLockPosition = deployScript.indexOf('runNpm(["--prefix", "../../token-generator", "install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"])');
  const tokenStudioInstallPosition = deployScript.indexOf('runNpm(["--prefix", "../../token-generator", "ci", "--no-audit", "--no-fund"])');
  const tokenStudioBuildPosition = deployScript.indexOf('runNpm(["--prefix", "../../token-generator", "run", "build"])');
  const workerTestPosition = deployScript.indexOf('runNpm(["test"])');
  const restrictedSiteBuildPosition = deployScript.indexOf('runNpm(["run", "build:site"])');
  assert.ok(tokenStudioLockPosition >= 0, "manual Cloudflare staging deployment must lock Token Studio dependencies");
  assert.ok(tokenStudioInstallPosition > tokenStudioLockPosition, "manual Cloudflare staging deployment must install the locked Token Studio dependencies");
  assert.ok(tokenStudioBuildPosition > tokenStudioInstallPosition, "manual Cloudflare staging deployment must build Token Studio after installing its dependencies");
  assert.ok(workerTestPosition > tokenStudioBuildPosition, "manual Cloudflare staging deployment must build Token Studio before Worker tests that build the full site");
  assert.ok(restrictedSiteBuildPosition > workerTestPosition, "manual Cloudflare staging deployment must rebuild the restricted site after tests");
});

test("Worker staging build publishes the account, Genesis and Coming Soon page-status experience", async () => {
  await access(resolve(publicRoot, "supporters/index.html"));
  await access(resolve(publicRoot, "supporters/supporters.js"));
  await access(resolve(publicRoot, "supporters/wallet-provider-adapters.mjs"));
  await access(resolve(publicRoot, "assets/genesis-member-dna.svg"));
  const homepage = await readPublic("index.html");
  const genesis = await readPublic("supporters/index.html");
  const comingSoon = await readPublic("coming-soon.html");
  const noticeCss = await readPublic("page-status-notice.css");
  const noticeJs = await readPublic("page-status-notice.js");
  const walletConnectionTerms = await readPublic("account-continuity/prototype/wallet-connection-terms.html");
  const accountUi = await readPublic("account-continuity/prototype/account-ui.js");
  const accountTerms = await readPublic("account-continuity/prototype/terms-of-use.html");
  const privacyPolicy = await readPublic("account-continuity/prototype/privacy-policy.html");
  const developmentWorkspaceHtml = await readPublic("development-workspace/index.html");
  const developmentWorkspaceCss = await readPublic("development-workspace/workspace.css");
  const developmentWorkspaceJs = await readPublic("development-workspace/workspace.js");
  const accountWorkerSource = await readFile(resolve(workerRoot, "src/index.js"), "utf8");
  assert.match(developmentWorkspaceHtml, /Development Workspace/);
  assert.match(developmentWorkspaceHtml, /id="token-studio-frame"/);
  assert.match(developmentWorkspaceHtml, /PRIVATE STAGING ENVIRONMENT/);
  assert.match(developmentWorkspaceHtml, /noindex,nofollow,noarchive/);
  assert.match(developmentWorkspaceCss, /data-viewport="mobile"/);
  assert.match(developmentWorkspaceJs, /api\/development-workspace\/status/);
  assert.match(developmentWorkspaceJs, /token-generator/);
  assert.match(accountUi, /accountState\.developmentWorkspaceAccess !== true/);
  assert.match(accountUi, /accountWorkspaceId/);
  assert.doesNotMatch(accountUi, /account-token-studio-card/);
  assert.match(accountWorkerSource, /isDevelopmentWorkspaceProtectedPath/);
  assert.match(accountWorkerSource, /hasDevelopmentWorkspaceAccess/);
  assert.match(accountWorkerSource, /isTokenStudioProjectApi/);
  assert.match(accountWorkerSource, /astro-account-runtime/);
  assert.match(accountWorkerSource, /allowSameOriginFrame: isTokenStudioPreviewPath/);
  assert.match(walletConnectionTerms, /Wallet Connection Terms &amp; Conditions/);
  assert.match(walletConnectionTerms, /DRAFT ONLY — NOT APPROVED FOR PRODUCTION OR REAL-USER ACCEPTANCE/);
  assert.match(walletConnectionTerms, /does not create an AstroCrown account/);
  assert.match(walletConnectionTerms, /does not authorize a blockchain transaction/);
  assert.match(walletConnectionTerms, /Bitcoin Core RPC credentials/);
  assert.match(accountTerms, /Terms &amp; Conditions/);
  assert.match(accountTerms, /incorporate the applicable wallet-connection provisions/i);
  assert.match(privacyPolicy, /Privacy Policy/);
  assert.match(privacyPolicy, /Wallet-only agreement records/);

  assert.ok(homepage.includes('href="./supporters/">Genesis Programme'));
  assert.match(homepage, /astro-account-runtime/);
  assert.match(homepage, /astro-page-id" content="market-discovery"/);
  assert.match(homepage, /astro-page-environment" content="STAGING"/);
  assert.match(homepage, /"environment":"STAGING"/);
  assert.match(homepage, /"noticeVersion":"market-discovery-2026-12-01-v4"/);
  const stagedHomeConfig = readPageStatusConfig(homepage);
  const accountCapability = stagedHomeConfig.actionCapabilities.find((action) => action.id === "wallet-account-entry");
  assert.equal(accountCapability.state, "ENABLED");
  assert.match(accountCapability.detail, /permanent wallet-owned AstroCrown account/i);
  assert.match(accountCapability.detail, /Genesis mainnet payment acceptance is not open yet/i);
  assert.equal(stagedHomeConfig.actionCapabilities.find((action) => action.id === "genesis-payments").state, "DISABLED");
  assert.match(homepage, /"deploymentVersion":"STAGING_CANDIDATE:[A-Za-z0-9._-]+"/);
  assert.match(homepage, /data-page-status-dialog/);
  assert.match(homepage, /data-page-status-actions/);
  assert.equal((homepage.match(/coming-soon\.html\?destination=/g) || []).length, 21);
  assert.equal((homepage.match(/href="\.\/token-generator\/"/g) || []).length, 0, "public homepage navigation must not link directly to Token Studio");
  assert.match(homepage, /discovery-card-disabled/);
  assert.match(homepage, /<span class="tile-status">Under development<\/span>/);
  assert.match(homepage, /id="token-studio-development-page"/);
  assert.match(homepage, /Token Studio is in active development/);
  assert.match(accountUi, /account-development-workspace-card/);
  assert.match(accountUi, /accountState\.developmentWorkspaceAccess !== true/);
  assert.match(accountUi, /data-account-feature="development-workspace"/);
  assert.match(accountUi, /accountWorkspaceId/);
  assert.match(accountUi, /development-workspace\//);
  assert.doesNotMatch(accountUi, /account-token-studio-card/);
  assert.doesNotMatch(accountUi, /href="\.\/token-generator\/"/);
  assert.equal((homepage.match(/class="discovery-card(?: discovery-card-disabled)?"/g) || []).length, 13);
  assert.match(homepage, /href="\.\/coming-soon\.html\?destination=Website%20Studio&amp;route=%2Fwebsite-studio%2F"/);
  assert.match(homepage, /<span class="tile-title">Website Studio<\/span>/);
  assert.match(homepage, /<span class="tile-status">Coming Soon<\/span>/);
  assert.doesNotMatch(homepage, /data-concept=/);
  assert.match(homepage, /Market Discovery is a pre-launch preview/);
  assert.match(stagedHomeConfig.readinessDescription, /illustrative.*not a live or verified market feed/i);
  assert.match(stagedHomeConfig.launchDescription, /ACROWN Launch Day/);
  assert.match(homepage, /2026-12-01-public-staging-v4/);
  assert.match(stagedHomeConfig.warningText, /Creating an AstroCrown account has no registration fee/i);
  assert.match(stagedHomeConfig.warningText, /does not enrol the user in Genesis/i);
  assert.match(stagedHomeConfig.warningText, /separate process available on the dedicated Genesis page/i);
  assert.doesNotMatch(stagedHomeConfig.warningText, /minimum qualifying USDT acquisition|multiplier rules|purchase allowance/i);
  assert.doesNotMatch(homepage, /TEST NETWORKS ONLY/);
  assert.doesNotMatch(homepage, /page-unavailable\.html/);

  assert.match(genesis, /astro-supporter-runtime/);
  assert.match(genesis, /astro-page-id" content="genesis-programme"/);
  assert.match(genesis, /astro-page-environment" content="STAGING"/);
  assert.match(genesis, /"environment":"STAGING"/);
  assert.match(genesis, /"noticeVersion":"genesis-programme-2026-12-01-v3"/);
  assert.match(genesis, /2026-12-01-public-staging-v4/);
  const stagedGenesisConfig = readPageStatusConfig(genesis);
  assert.match(stagedGenesisConfig.warningText, /Creating an AstroCrown account has no registration fee/i);
  assert.match(stagedGenesisConfig.warningText, /Account creation alone does not create a Genesis profile/i);
  assert.match(stagedGenesisConfig.warningText, /minimum qualifying USDT acquisition/i);
  assert.match(stagedGenesisConfig.warningText, /not a fee for (?:AstroCrown )?account registration or the badge/i);
  assert.match(stagedGenesisConfig.warningText, /shared programme-wide purchase allowance/i);
  assert.match(stagedGenesisConfig.walletInteraction, /Genesis Programme enrolment is separate from AstroCrown account registration/i);
  assert.match(stagedGenesisConfig.walletInteraction, /deliberately choose Enrol in the Genesis Programme/i);
  assert.match(stagedGenesisConfig.walletInteraction, /does not submit a qualifying payment or grant Genesis Member status/i);
  assert.match(genesis, /Separate AstroCrown account and Genesis enrolment/);
  assert.equal(stagedGenesisConfig.actionCapabilities.find((action) => action.id === "view-genesis-profile").state, "TEST_ONLY");
  assert.equal(stagedGenesisConfig.actionCapabilities.find((action) => action.id === "prove-wallet-control").state, "TEST_ONLY");
  assert.match(genesis, /"deploymentVersion":"STAGING_CANDIDATE:[A-Za-z0-9._-]+"/);
  assert.match(genesis, /data-page-status-dialog/);
  assert.match(genesis, /data-page-status-actions/);
  assert.match(genesis, /PAYMENT ACCEPTANCE DISABLED/);
  assert.match(genesis, /STAGING · PRE-LAUNCH · PAYMENT ACCEPTANCE DISABLED/);
  assert.match(genesis, /href="\.\.\/page-status-notice\.css"/);
  assert.match(genesis, /src="\.\.\/page-status-notice\.js"/);
  assert.doesNotMatch(genesis, /\.\.\/development\/page-status-notice/);
  assert.doesNotMatch(genesis, /Wallet connection is display-only/);
  assert.ok(stagedGenesisConfig.restrictedActions.some((action) => /Qualifying USDT payment acceptance is DISABLED/i.test(action)));

  assert.match(comingSoon, /astro-account-runtime/);
  assert.match(comingSoon, /astro-page-id" content="future-destination"/);
  assert.match(comingSoon, /astro-page-environment" content="STAGING"/);
  assert.match(comingSoon, /"environment":"STAGING"/);
  assert.match(comingSoon, /"noticeVersion":"future-destination-2026-12-01-v2"/);
  assert.match(comingSoon, /2026-12-01-public-staging-v4/);
  assert.match(comingSoon, /"deploymentVersion":"STAGING_CANDIDATE:[A-Za-z0-9._-]+"/);
  assert.match(comingSoon, /PRE-LAUNCH STATUS ONLY · SERVICE DEPENDENCY TO BE DETERMINED/);
  assert.match(comingSoon, /COMING SOON/);
  const stagedComingSoonConfig = readPageStatusConfig(comingSoon);
  assert.match(stagedComingSoonConfig.readinessLabel, /NOT YET IMPLEMENTED OR QUALIFIED/);
  assert.equal(stagedComingSoonConfig.actionCapabilities.find((action) => action.id === "future-service-actions").state, "NOT_YET_AVAILABLE");
  assert.match(comingSoon, /data-page-status-dialog/);
  assert.match(comingSoon, /data-page-status-actions/);
  assert.doesNotMatch(comingSoon, /page-unavailable\.html/);

  const tokenGenerator = await readPublic("token-generator/index.html");
  const tokenStudioSource = resolve(workerRoot, "../../token-generator");
  const tokenStudioPackage = JSON.parse(await readFile(resolve(tokenStudioSource, "package.json"), "utf8"));
  assert.equal(tokenStudioPackage.dependencies["@solana/kit"], "8.7.0");
  assert.equal(tokenStudioPackage.dependencies["@solana/kit-plugin-wallet"], undefined);
  assert.equal(tokenStudioPackage.dependencies["@solana/wallet-account-signer"], "8.7.0");
  assert.equal(tokenStudioPackage.dependencies["@wallet-standard/ui-registry"], "1.1.1");
  assert.equal(tokenStudioPackage.dependencies["@solana/kit-plugin-rpc"], "0.23.0");
  assert.equal(tokenStudioPackage.dependencies["@solana-program/system"], "0.16.0");
  assert.equal(tokenStudioPackage.dependencies["@solana-program/token"], "0.19.0");
  assert.equal(tokenStudioPackage.dependencies["@metaplex-foundation/mpl-token-metadata-kit"], "0.0.3");
  assert.equal(tokenStudioPackage.devDependencies.vite, "8.4.6");
  const tokenStudioPublishedFiles = (await readdir(resolve(publicRoot, "token-generator"))).sort();
  assert.deepEqual(tokenStudioPublishedFiles, ["assets", "index.html"], "only the bundled Token Studio page and static assets may be published");
  const tokenComposer = await readFile(resolve(tokenStudioSource, "composer.js"), "utf8");
  const tokenConfigModule = await readFile(resolve(tokenStudioSource, "solana-token-config.mjs"), "utf8");
  const chainCapabilities = await readFile(resolve(tokenStudioSource, "chain-capabilities.mjs"), "utf8");
  const pricingModule = await readFile(resolve(tokenStudioSource, "pricing.mjs"), "utf8");
  const solanaDevnetRpc = await readFile(resolve(tokenStudioSource, "solana-devnet-rpc.mjs"), "utf8");
  const solanaMainnetRpc = await readFile(resolve(tokenStudioSource, "solana-mainnet-rpc.mjs"), "utf8");
  const accountSessionDeadline = await readFile(resolve(tokenStudioSource, "account-session-deadline.mjs"), "utf8");
  const solanaDevnetWallet = await readFile(resolve(tokenStudioSource, "solana-devnet-wallet.mjs"), "utf8");
  const solanaDevnetTokenCreation = await readFile(resolve(tokenStudioSource, "solana-devnet-token-creation.mjs"), "utf8");
  const solanaDevnetAssetInspector = await readFile(resolve(tokenStudioSource, "solana-devnet-asset-inspector.mjs"), "utf8");
  const tokenAssetWorkspace = await readFile(resolve(tokenStudioSource, "asset-workspace.mjs"), "utf8");
  const solanaDevnetOwnerTokenBalance = await readFile(resolve(tokenStudioSource, "solana-devnet-owner-token-balance.mjs"), "utf8");
  const solanaDevnetTokenManagement = await readFile(resolve(tokenStudioSource, "solana-devnet-token-management.mjs"), "utf8");
  const solanaTokenState = await readFile(resolve(tokenStudioSource, "solana-token-state.mjs"), "utf8");
  const solanaWalletSession = await readFile(resolve(tokenStudioSource, "solana-wallet-session.mjs"), "utf8");
  const tokenStudioAssetNames = await readdir(resolve(publicRoot, "token-generator/assets"));
  const tokenStudioBundles = await Promise.all(tokenStudioAssetNames
    .filter((name) => name.endsWith(".js"))
    .map((name) => readFile(resolve(publicRoot, "token-generator/assets", name), "utf8")));
  const tokenStudioBundle = tokenStudioBundles.join("\n");
  assert.match(tokenGenerator, /astro-page-id" content="token-generator"/);
  assert.match(tokenGenerator, /astro-page-environment" content="STAGING"/);
  assert.match(tokenGenerator, /STAGING · SOLANA DEVNET TEST ISSUANCE · MAINNET READS PROVIDER-GATED · MAINNET\/TESTNET ISSUANCE LOCKED/);
  assert.match(tokenGenerator, /"environment":"STAGING"/);
  assert.match(tokenGenerator, /"noticeVersion":"token-generator-2026-12-29-v12"/);
  assert.match(tokenGenerator, /"deploymentVersion":"STAGING_CANDIDATE:[A-Za-z0-9._-]+"/);
  assert.match(tokenGenerator, /SIGNATURE AFTER FINAL REVIEW/);
  assert.match(tokenGenerator, /An existing Wallet Standard account is reused for DevNet preparation/i);
  assert.doesNotMatch(tokenGenerator, /enable-devnet-signing|devnet-signing-status|Enable DevNet transaction signing|separate transaction-signing setup step/i);
  assert.match(tokenGenerator, /name="operating-mode" value="mainnet" checked/);
  assert.match(tokenGenerator, /name="operating-mode" value="testnet"/);
  assert.match(tokenGenerator, /name="operating-mode" value="devnet"/);
  assert.match(tokenGenerator, /creator-declared reference price/i);
  assert.match(tokenGenerator, /id="project-workspace"/);
  assert.match(tokenGenerator, /id="save-project-button"/);
  assert.match(tokenGenerator, /Save project locally/);
  assert.match(tokenGenerator, /id="saved-projects"/);
  assert.match(tokenGenerator, /id="export-project-button"/);
  assert.match(tokenGenerator, /id="import-project-input"/);
  assert.match(tokenGenerator, /id="sync-account-projects-button"/);
  assert.match(tokenGenerator, /Sync with Account/);
  assert.match(tokenGenerator, /Local drafts remain available in this browser/i);
  assert.match(tokenGenerator, /id="account-project-sync-status"/);
  assert.match(tokenGenerator, /id="guided-flow"/);
  assert.match(tokenGenerator, /id="token-purpose"/);
  assert.match(tokenGenerator, /data-guided-step-panel="6"/);
  assert.match(tokenGenerator, /Open Wallet from the AstroCrown site header/);
  assert.match(tokenGenerator, /Advanced Tools/);
  assert.match(tokenGenerator, /price pending/i);
  const stagedTokenConfig = readPageStatusConfig(tokenGenerator);
  assert.equal(stagedTokenConfig.stagingNoticeVersion, "2026-12-01-public-staging-v4");
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "devnet-additional-mint").state, "TEST_ONLY");

  assert.ok(tokenGenerator.includes('<meta name="astro-staging-ack-version" content="2026-12-01-public-staging-v4">'));

  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "configure-token").state, "ENABLED");
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "operating-mode").state, "ENABLED");
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "declared-reference-price").state, "ENABLED");
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "feature-pricing-preview").state, "ENABLED");
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "mainnet-deployment").state, "NOT_YET_AVAILABLE");
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "mainnet-identity-check").state, "NOT_YET_AVAILABLE");
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "testnet-deployment").state, "NOT_YET_AVAILABLE");
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "devnet-token-creation").state, "ENABLED");
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "payments").state, "NOT_YET_AVAILABLE");
  assert.match(tokenGenerator, /Mainnet and Testnet (?:signing and )?issuance (?:remain|are) unavailable/i);
  assert.match(tokenGenerator, /Mainnet identity verification is read-only/i);
  assert.match(tokenGenerator, /no public RPC fallback/i);
  assert.match(tokenGenerator, /reuse of an existing live Wallet Standard account/i);
  assert.match(tokenGenerator, /transaction-signature prompt is requested only after final review and explicit Create confirmation/i);
  assert.match(tokenGenerator, /recipient address is public information only/i);
assert.doesNotMatch(tokenGenerator, /separate transaction-signing setup step|enable-devnet-signing|devnet-signing-status/i);
  assert.match(tokenComposer, /buildSolanaInstructionPlan/);
  assert.match(tokenComposer, /buildFeatureQuote/);
  assert.match(tokenComposer, /getNetworkId/);
  assert.match(tokenComposer, /verifySolanaDevnetEndpoint/);
  assert.match(tokenComposer, /verifySolanaMainnetEndpoint/);
  assert.match(tokenComposer, /readAccountWorkspaceId/);
  assert.match(solanaMainnetRpc, /SOLANA_MAINNET_RPC_PATH/);
  assert.match(solanaMainnetRpc, /getGenesisHash/);
  assert.match(solanaMainnetRpc, /credentials: "same-origin"/);
  assert.match(solanaMainnetRpc, /No public RPC fallback/);
  assert.match(tokenComposer, /readAccountSessionContextWithDeadline/);
  assert.match(accountSessionDeadline, /AbortController/);
  assert.match(accountSessionDeadline, /Account session verification timed out/);
  assert.match(solanaMainnetRpc, /readOnly: true/);
  assert.match(solanaMainnetRpc, /5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d/);
  assert.match(tokenComposer, /verifyDevnetButton\.addEventListener\("click", verifySelectedDevnet\)/);
  assert.match(tokenComposer, /currentMode\(\) !== "devnet"/);
  assert.match(tokenComposer, /localStorage/);
  assert.match(tokenComposer, /withExclusiveDevnetIssuanceLock/);
  assert.ok(tokenComposer.includes("executeSolanaDevnetAdditionalMint"));
  assert.ok(tokenComposer.includes("prepareSolanaDevnetAdditionalMint"));
  assert.ok(tokenComposer.includes("inspectSolanaDevnetAdditionalMintSubmission"));
  assert.ok(tokenComposer.includes("validateAdditionalMintRecoveryRecord"));
  assert.ok(solanaDevnetTokenManagement.includes("info?.mintAuthority ?? info?.authority"));
  assert.ok(solanaDevnetTokenManagement.includes("matchesFinalizedAdditionalMintInstruction"));

  assert.ok(tokenComposer.includes("PENDING_DEVNET_ADDITIONAL_MINT_KEY"));
  const additionalMintRecoverySave = solanaDevnetTokenManagement.indexOf("persisted = onSigned(record)");
  const additionalMintBroadcast = solanaDevnetTokenManagement.indexOf("sendTransaction(wire");
  const additionalMintAuthorization = solanaDevnetTokenManagement.indexOf("isAuthorized({ requireRecoveryRecord: true, record })");
  const additionalMintSigning = solanaDevnetTokenManagement.indexOf("signTransactionMessageWithSignersImpl(prepared.transactionMessage)");
  assert.ok(additionalMintRecoverySave >= 0 && additionalMintAuthorization > additionalMintRecoverySave
    && additionalMintBroadcast > additionalMintAuthorization && additionalMintSigning >= 0
    && additionalMintRecoverySave > additionalMintSigning,
    "additional mint recovery must be persisted and re-authorized after signing but before transaction submission");
  const additionalMintAuthorityCheck = solanaDevnetTokenManagement.indexOf("isLiveMintAuthority(mintNow?.data");
  assert.ok(additionalMintAuthorityCheck >= 0 && additionalMintAuthorityCheck < additionalMintSigning,
    "the live mint authority must be checked before any wallet signing request");
  const additionalMintRecipientQuoteCheck = solanaDevnetTokenManagement.indexOf("BigInt(liveRecipientAmount) !== prepared.currentRecipientBalance");
  assert.ok(additionalMintRecipientQuoteCheck >= 0 && additionalMintRecipientQuoteCheck < additionalMintSigning,
    "an existing recipient account's raw balance must still match the reviewed quote before signing");
  assert.ok(solanaDevnetTokenManagement.includes("ataNow.value.executable !== false"));
  assert.doesNotMatch(solanaDevnetTokenManagement, /status:\s*["']expired-unlanded["']/,
    "missing signature history after blockhash expiry must not unlock another additional mint");
  assert.doesNotMatch(tokenComposer, /The transaction blockhash expired and the signature was not found on-chain/,
    "the additional-mint recovery UI must not claim an absent RPC history proves non-landing");
  assert.ok(solanaDevnetTokenManagement.includes("submissionDisposition"));
  assert.ok(solanaDevnetTokenManagement.includes("onNotSubmitted"));
  assert.ok(tokenComposer.includes("onNotSubmitted: (record) => savePendingDevnetAdditionalMint(record)"));
  assert.ok(tokenComposer.includes('result.status === "not-submitted"'));
  assert.ok(tokenComposer.includes("Token Studio recorded that no RPC submission occurred"));
  assert.ok(tokenComposer.includes("releaseKnownNotSubmittedAdditionalMint"));
  assert.ok(tokenComposer.includes('validated.submissionDisposition === "not-submitted"'));
  const additionalMintKnownNotSubmitted = solanaDevnetTokenManagement.indexOf('submissionDisposition: "not-submitted"');
  assert.ok(additionalMintKnownNotSubmitted >= 0 && additionalMintKnownNotSubmitted < additionalMintBroadcast,
    "a known-not-submitted disposition must be persisted before the only additional-mint RPC broadcast call");
  assert.ok(tokenComposer.includes("renderDevnetIssuanceGate();") && tokenComposer.includes("renderAdditionalMintManagementGate();"));
  assert.doesNotMatch(solanaDevnetTokenManagement, /requestAirdrop/);
  assert.ok(tokenComposer.includes('for (const key of ["name","symbol","initialSupply","mintAuthorityPolicy","freezeAuthority","metadataUri"])'));
  assert.match(tokenComposer, /navigator\.locks\.request/);
  assert.match(tokenComposer, /window\.addEventListener\("storage"/);
  assert.match(tokenComposer, /localStorage\.setItem\(PENDING_DEVNET_ISSUANCE_KEY/);
  assert.doesNotMatch(tokenComposer, /sessionStorage/);
  assert.match(tokenComposer, /createSolanaWalletSessionRegistry/);
  assert.match(tokenComposer, /readAccountSessionContext/);
  assert.match(solanaWalletSession, /astrocrown\.wallet-session\.v3/);
  assert.match(solanaWalletSession, /createTransactionSignerFromWalletAccount/);
  assert.match(solanaWalletSession, /standard:connect/);
  assert.doesNotMatch(solanaWalletSession, /standard:disconnect.*disconnect\(/s);
  assert.match(stagedTokenConfig.availableActions.join(" "), /select an already-authorized live Solana DevNet Wallet Standard account/i);
  assert.match(tokenConfigModule, /MAX_U64/);
  assert.match(tokenConfigModule, /isValidSolanaPublicKey/);
  assert.match(tokenConfigModule, /BigInt/);
  assert.match(tokenConfigModule, /solana-mainnet-beta/);
  assert.match(tokenConfigModule, /executable\s*:\s*false/);
  assert.match(chainCapabilities, /mainnet/);
  assert.match(chainCapabilities, /ethereum/);
  assert.match(chainCapabilities, /tron/);
  assert.match(pricingModule, /BigInt/);
  assert.match(pricingModule, /token-continuity/);
  assert.match(pricingModule, /logo-hosting/);
  assert.match(pricingModule, /priceKind !== "fixed-service"/);
  assert.doesNotMatch(pricingModule, /id:"network-gas"|id:"shared-infrastructure"/);
  assert.match(tokenComposer, /VERIFIED_SERVICE_PRICE_BOOK/);
  assert.doesNotMatch(tokenComposer, /getProviderCostCatalogueSummary|providerCostDetail/);
  assert.match(tokenGenerator, /data-feature="logo-hosting"/);
  assert.match(tokenGenerator, /id="preferred-domain"/);
  assert.match(tokenGenerator, /does not reserve it/);
  assert.doesNotMatch(tokenGenerator, /id="provider-cost-catalogue"/);
  assert.match(solanaDevnetRpc, /getGenesisHash/);
  assert.match(solanaDevnetRpc, /EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG/);
  assert.match(solanaDevnetRpc, /readOnly:\s*true/);
  assert.match(tokenGenerator, /id="verify-devnet-button"[^>]+disabled/);
  assert.match(tokenGenerator, /id="verify-mainnet-button"/);
  assert.match(tokenGenerator, /id="mainnet-network-status"[^>]+aria-live="polite"/);
  assert.match(tokenGenerator, /id="devnet-network-status"[^>]+aria-live="polite"/);
  assert.match(tokenGenerator, /id="devnet-wallet-panel"/);
  assert.match(tokenGenerator, /id="devnet-wallet-list"/);
  assert.match(tokenGenerator, /id="devnet-wallet-disconnect"/);
  assert.match(tokenGenerator, /id="prepare-devnet-token"/);
  assert.match(tokenGenerator, /id="create-devnet-token"/);
  assert.match(tokenGenerator, /id="devnet-pending-recovery"/);
  assert.match(tokenGenerator, /id="reconcile-devnet-transaction"/);
  assert.match(tokenGenerator, /No network request runs automatically/);
  assert.match(stagedTokenConfig.availableActions.join(" "), /explicitly verify the identity.*one read-only request/i);
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "devnet-identity-check").state, "ENABLED");
  assert.match(stagedTokenConfig.readinessLabel, /SOLANA DEVNET TEST ISSUANCE/);
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "wallet-connection").state, "ENABLED");
  assert.equal(stagedTokenConfig.actionCapabilities.find((action) => action.id === "devnet-wallet-connection").state, "ENABLED");
  assert.match(stagedTokenConfig.availableActions.join(" "), /Select an already-authorized live Solana DevNet Wallet Standard account/i);
  assert.doesNotMatch(solanaDevnetRpc, /sendTransaction|sendRawTransaction|requestAirdrop|signTransaction/i);
  assert.ok(solanaDevnetTokenCreation.includes("getMetadataAccountDataSpace"));
  assert.ok(solanaDevnetTokenCreation.includes("getCreateV1InstructionAsync"));
  assert.ok(solanaDevnetTokenCreation.includes("getInitializeMint2Instruction"));
  assert.ok(solanaDevnetTokenCreation.includes("getMintToCheckedInstruction"));
  assert.ok(solanaDevnetTokenCreation.includes("getFeeForMessage"));
  assert.ok(solanaDevnetTokenCreation.includes("getCompiledTransactionMessageEncoder"));
  assert.ok(solanaDevnetTokenCreation.includes("getBalance"));
  const authorizationChecks = [...solanaDevnetTokenCreation.matchAll(/isAuthorized\(\{ requireRecoveryRecord: (false|true) \}\)/g)];
  const preBalanceAuthorization = authorizationChecks[0]?.index ?? -1;
  const postBalanceAuthorization = authorizationChecks[1]?.index ?? -1;
  const persistedRecoveryAuthorization = authorizationChecks[2]?.index ?? -1;
  const balanceCheck = solanaDevnetTokenCreation.indexOf('getBalance(prepared.walletAddress');
  const walletSignature = solanaDevnetTokenCreation.indexOf('signTransactionMessageWithSigners(prepared.transactionMessage)');
  const recoveryWrite = solanaDevnetTokenCreation.indexOf('recoverySaved = onSigned(');
  assert.equal(authorizationChecks.length, 3, "two pre-sign authorization checks and one persisted-recovery check must remain explicit");
  assert.ok(preBalanceAuthorization >= 0 && balanceCheck > preBalanceAuthorization
    && postBalanceAuthorization > balanceCheck && walletSignature > postBalanceAuthorization
    && recoveryWrite > walletSignature && persistedRecoveryAuthorization > recoveryWrite,
    "session authorization must be checked before and after the awaited balance RPC, with persisted recovery required only after signing");
  assert.match(solanaDevnetTokenCreation, /attachSolanaDevnetBlockhash/);
  assert.match(solanaDevnetTokenCreation, /getLatestBlockhash/);
  assert.ok(tokenComposer.includes("acknowledgeMintRevocation.checked"), "the final signing gate must preserve the mint-authority revocation acknowledgement");
  assert.ok(solanaDevnetTokenCreation.includes("INSUFFICIENT_DEVNET_BALANCE"));
  assert.ok(tokenGenerator.includes('id="asset-owner-address"'));
  assert.ok(tokenGenerator.includes('id="inspect-token-balance"'));
  assert.ok(tokenGenerator.includes('id="asset-balance-result"'));
  assert.ok(tokenGenerator.includes('id="asset-balance-accounts"'));
  assert.ok(tokenGenerator.includes('id="additional-mint-management"'));
  assert.ok(tokenGenerator.includes('id="additional-mint-eligibility"'));
  assert.ok(tokenGenerator.includes('id="additional-mint-amount"'));
  assert.ok(tokenGenerator.includes('id="additional-mint-recipient"'));
  assert.ok(tokenGenerator.includes('id="prepare-additional-mint"'));
  assert.ok(tokenGenerator.includes('id="additional-mint-review"'));
  assert.ok(tokenGenerator.includes('id="confirm-additional-mint"'));
  assert.ok(tokenGenerator.includes('id="additional-mint-recovery"'));
  assert.ok(tokenGenerator.includes('id="reconcile-additional-mint"'));
  assert.ok(tokenGenerator.includes('id="additional-mint-management"'));
  assert.ok(tokenGenerator.includes('id="additional-mint-amount"'));
  assert.ok(tokenGenerator.includes('id="additional-mint-recipient"'));
  assert.ok(tokenGenerator.includes('id="prepare-additional-mint"'));
  assert.ok(tokenGenerator.includes('id="confirm-additional-mint"'));
  assert.ok(tokenGenerator.includes('id="additional-mint-recovery"'));
  assert.ok(tokenGenerator.includes('id="reconcile-additional-mint"'));
  assert.ok(tokenGenerator.includes("no wallet connection, signature or transaction is requested."));
  assert.ok(tokenComposer.includes('import { inspectSolanaDevnetOwnerTokenBalance } from "./solana-devnet-owner-token-balance.mjs"'));
  assert.ok(tokenComposer.includes("assetBalanceInspectionSequence"));
  assert.ok(tokenComposer.includes("sequence !== assetBalanceInspectionSequence"));
  assert.ok(solanaDevnetOwnerTokenBalance.includes("getTokenAccountsByOwner"));
  assert.ok(solanaDevnetOwnerTokenBalance.includes('encoding: "jsonParsed"'));
  assert.ok(solanaDevnetOwnerTokenBalance.includes('commitment: READ_COMMITMENT'));
  assert.ok(solanaDevnetOwnerTokenBalance.includes("BigInt(tokenAmount.amount)"));
  assert.ok(solanaDevnetOwnerTokenBalance.includes("info.owner !== ownerAddress"));
  assert.ok(solanaDevnetOwnerTokenBalance.includes("info.mint !== mintAddress"));
  assert.ok(solanaDevnetOwnerTokenBalance.includes("MAX_TOKEN_ACCOUNTS = 1024"));
  assert.ok(solanaDevnetTokenManagement.includes("prepareSolanaDevnetAdditionalMint"));
  assert.ok(solanaDevnetTokenManagement.includes("executeSolanaDevnetAdditionalMint"));
  assert.ok(solanaDevnetTokenManagement.includes("inspectSolanaDevnetAdditionalMintSubmission"));
  assert.ok(solanaDevnetTokenManagement.includes("validateAdditionalMintRecoveryRecord"));
  assert.ok(solanaDevnetTokenManagement.includes("getMintToCheckedInstruction"));
  assert.ok(solanaDevnetTokenManagement.includes("getCreateAssociatedTokenIdempotentInstructionAsync"));
  assert.ok(solanaDevnetTokenManagement.includes("verifySolanaDevnetEndpoint"));
  assert.ok(solanaDevnetTokenManagement.includes("isLiveMintAuthority"));
  assert.ok(solanaDevnetTokenManagement.includes("INSUFFICIENT_DEVNET_BALANCE"));
  assert.doesNotMatch(solanaDevnetTokenManagement, /requestAirdrop/);
  assert.match(tokenComposer, /PENDING_DEVNET_ADDITIONAL_MINT_KEY/);
  assert.match(tokenComposer, /restorePendingDevnetAdditionalMint\(\)/);
  assert.match(tokenComposer, /additionalMintSubmissionLocked/);
  assert.match(tokenComposer, /withExclusiveDevnetIssuanceLock/);
  assert.ok(solanaDevnetOwnerTokenBalance.includes("mintInspection.programAddress !== TOKEN_PROGRAM_ADDRESS"));
  assert.ok(solanaDevnetOwnerTokenBalance.includes("mintInspection.initialized !== true"));
  assert.doesNotMatch(solanaDevnetOwnerTokenBalance, /mintInspection\.supplyBaseUnits/);
  assert.doesNotMatch(solanaDevnetOwnerTokenBalance, /standard:connect|signTransaction|sendTransaction|sendRawTransaction|requestAirdrop|signAndSend/);
  assert.ok(tokenGenerator.includes('id="token-assets-workspace"'));
  assert.ok(tokenGenerator.includes('id="asset-mint-address"'));
  assert.ok(tokenGenerator.includes('id="inspect-token-asset"'));
  assert.ok(tokenGenerator.includes('id="saved-token-assets"'));
  assert.ok(tokenGenerator.includes('id="export-token-assets"'));
  assert.ok(tokenGenerator.includes("Every inspection fetches fresh finalized chain state"));
  assert.ok(solanaDevnetAssetInspector.includes("verifySolanaDevnetEndpoint"));
  assert.ok(solanaDevnetAssetInspector.includes("SOLANA_DEVNET_GENESIS_HASH"));
  assert.ok(solanaDevnetAssetInspector.includes("commitment: READ_COMMITMENT"));
  assert.ok(solanaDevnetAssetInspector.includes("TOKEN_PROGRAM_ADDRESS"));
  assert.ok(solanaDevnetAssetInspector.includes("status: \"unsupported-program\""));
  assert.doesNotMatch(solanaDevnetAssetInspector, /sendTransaction|sendRawTransaction|requestAirdrop|signTransactionMessage|signAndSend/);
  assert.ok(tokenAssetWorkspace.includes("exportTokenStudioAssetLibrary"));
  assert.ok(tokenAssetWorkspace.includes("importTokenStudioAssetLibrary"));
  assert.ok(tokenAssetWorkspace.includes("MAX_ASSETS = 25"));
  assert.ok(solanaTokenState.includes("unwrapSolanaOption"));
  assert.ok(solanaDevnetTokenCreation.includes('import { createClient } from "@solana/kit"'));
  assert.ok(solanaDevnetTokenCreation.includes('import { solanaRpc } from "@solana/kit-plugin-rpc"'));
  assert.ok(tokenComposer.includes("saveTokenStudioAsset(window.localStorage"));
  assert.ok(tokenComposer.includes("assetInspectionSequence += 1"));
  const savedAssetLoaderStart = tokenComposer.indexOf("function loadSelectedTokenAsset()");
  const savedAssetLoaderEnd = tokenComposer.indexOf("function removeSelectedTokenAsset()", savedAssetLoaderStart);
  const savedAssetLoader = tokenComposer.slice(savedAssetLoaderStart, savedAssetLoaderEnd);
  assert.ok(savedAssetLoaderStart >= 0 && savedAssetLoaderEnd > savedAssetLoaderStart);
  assert.ok(savedAssetLoader.indexOf("assetInspectionSequence += 1") < savedAssetLoader.indexOf("assetMintAddressInput.value = asset.mintAddress"),
    "loading another saved mint must invalidate any in-flight inspection before changing the address");
  assert.ok(tokenGenerator.includes('id="review-wallet-balance"'));
  assert.ok(tokenGenerator.includes('id="use-custom-initial-recipient"'));
  assert.ok(tokenGenerator.includes('id="initial-recipient-address"'));
  assert.ok(tokenGenerator.includes('id="review-recipient"'));
  assert.ok(tokenGenerator.includes("Transaction signer · pays fees and rent"));
  assert.ok(tokenGenerator.includes("That recipient address is public information only"));
  assert.ok(tokenGenerator.includes('id="review-balance-status"'));
  assert.ok(tokenComposer.includes("preparedDevnetCreation.quote.sufficientFunds !== true"));
  assert.ok(solanaDevnetTokenCreation.includes("getMinimumBalance"));
  assert.ok(solanaDevnetTokenCreation.includes("lastValidBlockHeight"));
  assert.ok(solanaDevnetTokenCreation.includes("assertIsTransactionMessageWithinSizeLimit"));
  assert.ok(solanaDevnetTokenCreation.includes("onSigned"));
  assert.ok(solanaDevnetTokenCreation.includes("inspectSolanaDevnetSubmission"));
  assert.ok(solanaDevnetTokenCreation.includes("normalizeMetaplexPuffedString"));
  assert.ok(solanaDevnetTokenCreation.includes("metadataUpdateAuthority"));
  assert.ok(solanaDevnetTokenCreation.includes("metadataMutable"));
  assert.ok(solanaDevnetTokenCreation.includes("metadataMint"));
  assert.ok(tokenGenerator.includes('id="review-metadata-update-authority"'));
  assert.ok(tokenGenerator.includes('id="review-metadata-mutability"'));
  assert.match(tokenGenerator, /Metadata mutability/);
  assert.match(tokenGenerator, /Mutable · transaction signer can update name, symbol and URI/);
  assert.match(tokenConfigModule, /metadata remains mutable/i);
  assert.doesNotMatch(solanaDevnetTokenCreation, /walletSigner|createSolanaDevnetTransactionClient/);
  assert.doesNotMatch(solanaDevnetTokenCreation, /requestAirdrop|sendRawTransaction/);
  assert.ok(solanaDevnetWallet.includes('chain: "solana:devnet"'));
  assert.ok(solanaDevnetWallet.includes("rpcUrl: SOLANA_DEVNET_RPC_URL"));
  assert.doesNotMatch(solanaDevnetWallet, /autoConnect|storage:|walletSigner|standard:connect|standard:disconnect/i);
  assert.match(tokenComposer, /async function initializeSolanaWalletRegistry\(\)/);
  assert.match(tokenComposer, /async function connectDevnetWallet\(wallet\)/);
  assert.match(tokenComposer, /devnetWalletRegistry\.subscribe\(renderDevnetWalletState\)/);
  assert.match(tokenComposer, /await devnetWalletRegistry\.connect\(wallet\)/);
  assert.match(tokenComposer, /devnetWalletRegistry\?\.isSessionCurrent/);
  assert.doesNotMatch(tokenComposer, /createSolanaDevnetWalletClient|client\.wallet\.connect|client\.wallet\.disconnect/);
  assert.doesNotMatch(tokenComposer, /separately enable transaction signing|separate transaction-signing setup step|public-address-only connection/);
  assert.ok(!/client\.(?:sendTransaction|payer\s*=|identity\s*=)/.test(solanaDevnetWallet));
  assert.doesNotMatch(solanaDevnetWallet, /signMessage|signTransaction|sendTransaction|requestAirdrop/i);
  assert.ok(tokenStudioBundles.length > 0, "the published Token Studio must include a bundled JavaScript entrypoint");
  assert.ok(tokenGenerator.includes('type="module" crossorigin'));
  assert.ok(tokenGenerator.includes("/assets/") && tokenGenerator.includes(".js"), "Token Studio must load a local built JavaScript asset");
  assert.ok(!tokenGenerator.includes("composer.js") && !tokenGenerator.includes("solana-devnet-wallet.mjs"));
  assert.doesNotMatch(tokenStudioBundle, /https:\/\/(?:cdn\.|esm\.sh|unpkg\.com|cdn\.jsdelivr\.net)/i);
  assert.ok(tokenStudioBundle.includes("solana:devnet"));
  assert.ok(tokenStudioBundle.includes("Connect "));
  assert.ok(tokenStudioBundle.includes("The wallet signed the transaction"));
  assert.ok(tokenStudioBundle.includes("The network cannot yet prove whether this transaction landed"));
  assert.doesNotMatch(tokenStudioBundle, /sourceMappingURL=/);
  assert.doesNotMatch(pricingModule, /\bfetch\s*\(/);
  assert.match(tokenGenerator, /name="astro-account-runtime" content="worker-staging"/);
  assert.match(tokenGenerator, /class="site-header"/);
  assert.match(tokenGenerator, /id="header-mode"/);
  assert.match(tokenGenerator, /id="open-account-dialog"/);
  assert.match(tokenGenerator, /id="wallet-connect-trigger"/);
  assert.match(tokenGenerator, /id="account-dialog"/);
  assert.match(tokenGenerator, /id="account-dashboard-content"/);
  assert.match(tokenGenerator, /id="account-settings-content"/);
  assert.match(tokenGenerator, /id="account-session-countdown"/);
  assert.ok(tokenGenerator.includes("account-ui.js"));
  assert.ok(tokenGenerator.includes("admin-wallet-ui.js"));
  assert.ok(tokenGenerator.includes("page-status-notice.js"));
  assert.doesNotMatch(tokenGenerator, /name="astro-supporter-runtime"/);

  assert.match(noticeCss, /min-height:54px/);
  assert.match(noticeCss, /min-width:24px/);
  assert.match(noticeCss, /page-status-failsafe/);
  assert.match(noticeCss, /page-status-action-list/);
  assert.ok(noticeJs.includes("/api/staging/acknowledge"));
  assert.match(noticeJs, /page-status:/);
  assert.match(noticeJs, /future-destination:/);
  assert.match(noticeJs, /actionCapabilities/);
  assert.match(noticeJs, /Page status cannot be verified/);
});

test("staging publishes the explicit local wallet-logo allowlist only", async () => {
  const logoFiles = [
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
  ];
  for (const fileName of logoFiles) {
    const svg = await readPublic("account-continuity/prototype/wallet-logos/" + fileName);
    assert.match(svg, /^<svg\b/);
    assert.doesNotMatch(svg, /<script\b|<foreignObject\b|href=["']https?:/i);
  }
  const leatherLogo = await readFile(resolve(publicRoot, "account-continuity/prototype/wallet-logos/leather.png"));
  assert.deepEqual(
    [...leatherLogo.subarray(0, 8)],
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    "Leather logo must be published as a valid PNG asset",
  );
  const ui = await readPublic("account-continuity/prototype/account-ui.js");
  assert.match(ui, /WALLET_LOGO_ASSETS/);
  assert.match(ui, /wallet-logos\//);
  assert.match(ui, /entry\.info\.icon/);
  const accountOnlyFunction = (name, nextName) => {
    const start = ui.indexOf(`function ${name}() {`);
    const end = ui.indexOf(`function ${nextName}(`, start + 1);
    assert.ok(start >= 0 && end > start, `Could not isolate ${name} account UI function.`);
    return ui.slice(start, end);
  };
  for (const [name, nextName] of [
    ["renderDevelopmentNotice", "walletProviderMarkup"],
    ["renderSignIn", "walletFamilyLabel"],
    ["renderWalletOnly", "refreshBrowserRecognition"],
  ]) {
    assert.doesNotMatch(accountOnlyFunction(name, nextName), /Genesis|qualifying USDT|multiplier|purchase allowance/i);
  }
  assert.doesNotMatch(ui, /renderTabs|renderCreate|renderSuccess|data-account-mode|Already have an account\?/);
  const notice = await readPublic("account-continuity/prototype/wallet-logos/NOTICE.md");
  const electrumLicense = await readPublic("account-continuity/prototype/wallet-logos/Electrum-MIT.txt");
  const sparrowLicense = await readPublic("account-continuity/prototype/wallet-logos/Sparrow-APACHE-2.0.txt");
  assert.match(notice, /Electrum/);
  assert.match(notice, /Sparrow Wallet device pictograms/);
  assert.match(electrumLicense, /The MIT License/);
  assert.match(sparrowLicense, /Apache License/);
});

test("Genesis enrolment is a separate opt-in under the existing AstroCrown account", async () => {
  const html = await readPublic("supporters/index.html");
  assert.match(html, /STAGING · PRE-LAUNCH · PAYMENT ACCEPTANCE DISABLED/);
  const genesisConfig = readPageStatusConfig(html);
  assert.ok(genesisConfig.restrictedActions.some((action) => /Qualifying USDT payment acceptance is DISABLED/i.test(action)));
  assert.equal(genesisConfig.actionCapabilities.find((action) => action.id === "genesis-payment-acceptance").state, "DISABLED");
  assert.match(html, /Do not send USDT or other funds/i);
  assert.match(html, /Creating an AstroCrown account has no registration fee/i);
  assert.match(html, /does not create a Genesis profile, enrol the wallet in Genesis or confer Genesis Member status/i);
  assert.match(html, /explicitly select the Genesis enrolment action on this page/i);
  assert.match(html, /minimum qualifying USDT acquisition/i);
  assert.match(html, /not a fee for AstroCrown account registration or the badge/i);
  assert.match(html, /multiplier rules/i);
  assert.match(html, /shared,? programme-wide purchase-allowance pool/i);
  assert.match(html, /Separate AstroCrown account and Genesis enrolment/i);
  assert.match(html, /id="supporter-genesis-enrol"/);
  assert.match(html, /id="genesis-enrol-acknowledgement"/);
  const publishedSupporterJs = await readPublic("supporters/supporters.js");
  assert.match(publishedSupporterJs, /\/api\/genesis\/enrol\/challenge/);
  assert.match(publishedSupporterJs, /\/api\/genesis\/enrol\/verify/);
  assert.match(html, /Ethereum \(ERC-20\), TRON \(TRC-20\) and Solana \(SPL\)/i);
  assert.match(html, /30×.*USDT 10,000.*25×.*20×.*15×.*10×/s);
  assert.match(html, /USDT 1,000,000.*USDT-denominated/s);
  assert.match(html, /registered wallet owner.*network fee.*separately/s);
  assert.match(html, /full USDT principal.*ACS reserve destination.*V/s);
  assert.match(html, /id="participant-network-fee-policy"/);
  assert.doesNotMatch(html, /25 ACROWN per USD₮|USDT 150 transition threshold|USDT 250,000 target/);
  assert.match(html, /USDT purchase allowance within a programme-wide limit/);
  assert.match(html, /one shared,? programme-wide purchase-allowance pool/i);
  assert.match(html, /Total programme-wide USDT purchase allowance/i);
  assert.doesNotMatch(html, /programme-wide ACROWN cap/);
  assert.match(html, /Exactly 24 hours before the scheduled official ACROWN launch, Genesis activity pauses/);
  assert.match(html, /New Genesis primary-wallet registration remains permanently closed/);
  assert.match(html, /180 days of inactivity/);
  assert.doesNotMatch(html, /\b180 days\b(?! of inactivity)/i);
  assert.match(html, /How does the rolling 180 days of inactivity timer work/);
  assert.match(html, /shared programme-wide countdown starts at ACROWN launch/i);
  assert.match(html, /At official ACROWN launch, the Genesis Programme resumes for all identities registered before the cutoff/i);
  assert.match(html, /Members may continue purchasing remaining Genesis rights/i);
  assert.doesNotMatch(html, /After ACROWN launches and the qualified ACS floor-purchase facility is operational, only wallets registered/i);
  assert.match(html, /each completed, finalized purchase of remaining Genesis rights or ACROWN at the ACS floor price resets/i);
  assert.match(html, /id="genesis-public-purchase-inactivity-countdown"/i);
  assert.match(html, /id="genesis-purchase-inactivity-countdown"/i);
  assert.match(html, /only unused shared purchase allowance is subject to the inactivity period/i);
  assert.doesNotMatch(html, /qualified ACS floor-price token-purchase service has actually become available.*countdown/i);
  assert.match(html, /Any eligible identity registered before the permanent cutoff may purchase any amount up to the entire remaining pool/);
  assert.match(html, /there is no personal per-wallet purchase cap/);
  assert.match(html, /id="supporter-tron-wallet-connect"/);
  assert.match(html, /id="supporter-runtime-status"/);

  assert.match(html, /After you explicitly enrol in the Genesis Programme, your Genesis profile, display name, membership status and programme entitlements are associated with your existing AstroCrown account/i);
  assert.match(html, /Genesis enrolment does not create a second account or a separate login/i);
  assert.match(html, /When you choose Enrol in the Genesis Programme below, that same primary wallet is verified for the Genesis profile/i);
  assert.match(html, /You may optionally link additional network addresses/i);
  assert.match(html, /Each additional address must independently prove control/i);
  assert.match(html, /The linked address proves control of itself only and never becomes an account login or spending authorization/i);
  assert.match(html, /a payment must originate from a pre-verified address on its own network/i);
  assert.match(html, /exact asset, amount, network and destination/i);
  assert.match(html, /requires a separate confirmation in your wallet/i);
  assert.match(html, /No unlimited or automated spending permission is active/i);
  assert.match(html, /separate, explicit, narrowly capped, time-limited and revocable authorization/i);
  assert.match(html, /AstroCrown never receives private keys or recovery phrases/i);
  assert.match(html, /Never share your seed phrase or private key/i);

  assert.match(html, /id="supporter-account-login"/);
  assert.match(html, /Sign in to your AstroCrown account/);
  assert.match(html, /id="supporter-link-wallet"/);
  assert.match(html, /Verify and link additional address/);
  assert.match(html, /When does Genesis registration close\?/);
  assert.doesNotMatch(html, /Continue with this primary wallet|Legacy sign-in unavailable|Disconnect wallet session|Create Genesis account|<(?:button|a)\b[^>]*>\s*Genesis registration\s*<\/(?:button|a)>/i);
});

test("published Genesis script uses the existing AstroCrown session and explicit separate enrolment", async () => {
  const js = await readPublic("supporters/supporters.js");
  const html = await readPublic("supporters/index.html");
  assert.match(html, /I am choosing to enrol this existing AstroCrown account/i);
  assert.match(js, /eip6963:announceProvider/);
  assert.match(js, /TIP6963:announceProvider/);
  assert.match(js, /wallet-standard:app-ready/);
  assert.match(js, /discoverDirectEvmProviders/);
  assert.match(js, /discoverDirectTronProviders/);
  assert.match(js, /discoverDirectSolanaWallets/);
  assert.match(js, /eth_requestAccounts/);
  assert.match(js, /standard:connect/);
  assert.match(js, /personal_sign/);
  assert.match(js, /signMessageV2/);
  assert.match(js, /solana:signMessage/);
  assert.match(js, /supporterRuntimeMarkerPresent/);
  assert.match(js, /\/api\/genesis\/me/);
  assert.match(js, /\/api\/genesis\/wallet-link\/challenge/);
  assert.match(js, /\/api\/genesis\/wallet-link\/verify/);
  assert.match(js, /\/api\/genesis\/enrol\/challenge/);
  assert.match(js, /\/api\/genesis\/enrol\/verify/);
  assert.match(js, /Genesis enrolment is a separate, optional process/i);
  assert.doesNotMatch(js, /\/api\/genesis\/identity\/|\/api\/genesis\/logout/);
  assert.doesNotMatch(js, /\/api\/supporters\/registration\/|\/api\/supporters\/login\//);
  assert.match(js, /The network address has been independently verified and added to your primary wallet profile/i);
  assert.match(js, /qualifying payments remain closed/i);
  assert.match(js, /window\.setInterval\(tick, 1000\)/);
  assert.match(js, /Latest global timer reset/);
  assert.match(js, /window\.setInterval\(refreshProgrammeStatus, 30000\)/);
  for (const method of [
    "eth_sendTransaction",
    "eth_sendRawTransaction",
    "wallet_sendCalls",
    "eth_sign",
    "eth_signTypedData_v4",
  ]) assert.equal(js.includes('method: "' + method + '"'), false, method + " must not be used by the Genesis page");
  assert.equal(js.includes(".signTransaction("), false);
  assert.equal(js.includes(".signAndSendTransaction("), false);
});
