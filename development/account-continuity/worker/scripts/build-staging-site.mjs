import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const workerRoot = resolve(here, "..");
const repoRoot = resolve(workerRoot, "../../..");
const developmentRoot = join(repoRoot, "development");
const publicRoot = join(workerRoot, "public");
const stagingBuildId = (process.env.GITHUB_SHA || "LOCAL_BUILD").replace(/[^A-Za-z0-9._-]/g, "").slice(0, 64);
const stagingBuildVersion = "STAGING_CANDIDATE:" + stagingBuildId;

function replaceExactlyOnce(value, original, replacement, label) {
  const first = value.indexOf(original);
  if (first < 0 || value.indexOf(original, first + original.length) !== -1) {
    throw new Error("Expected exactly one source fragment for " + label + "; refusing to publish an unverified staging notice.");
  }
  return value.slice(0, first) + replacement + value.slice(first + original.length);
}
function updatePageStatusConfig(html, updater, label) {
  const marker = '<script type="application/json" id="astro-page-status-config">';
  const start = html.indexOf(marker);
  const end = html.indexOf("</script>", start);
  if (start < 0 || end < 0) throw new Error("Missing page-status configuration for " + label + ".");
  const config = JSON.parse(html.slice(start + marker.length, end));
  updater(config);
  return html.slice(0, start + marker.length) + JSON.stringify(config) + html.slice(end);
}

const allowlist = [
  "index.html",
  "page-status-notice.css",
  "page-status-notice.js",
  "coming-soon.html",
  "account-continuity/prototype/account-prototype.css",
  "account-continuity/prototype/account-ui.js",
  "account-continuity/prototype/admin-wallet-ui.js",
  "account-continuity/prototype/security-assurance.html",
  "account-continuity/prototype/terms-of-use.html",
  "account-continuity/prototype/privacy-policy.html",
  "account-continuity/prototype/wallet-connection-terms.html",
  "development-workspace/index.html",
  "development-workspace/workspace.css",
  "development-workspace/workspace.js",

];

await rm(publicRoot, { recursive: true, force: true });
await mkdir(publicRoot, { recursive: true });

for (const relativePath of allowlist) {
  const source = join(developmentRoot, relativePath);
  const destination = join(publicRoot, relativePath);
  await mkdir(dirname(destination), { recursive: true });

  if (relativePath === "index.html") {
    let html = await readFile(source, "utf8");
    const sourceRibbon = '<div class="preview-ribbon"><span class="ribbon-dot" aria-hidden="true"></span><span data-page-environment>DEVELOPMENT PREVIEW · PRE-LAUNCH · ILLUSTRATIVE MARKET DATA</span></div>';
    const stagingRibbon = '<div class="preview-ribbon"><span class="ribbon-dot" aria-hidden="true"></span><span data-page-environment>STAGING · PRE-LAUNCH · ILLUSTRATIVE MARKET DATA</span></div>';
    html = replaceExactlyOnce(html, sourceRibbon, stagingRibbon, "staging environment ribbon");
    if (!html.includes('<meta name="astro-account-runtime"')) {
      html = html.replace(
        '<meta name="theme-color" content="#081426">',
        '<meta name="theme-color" content="#081426">\n  <meta name="astro-account-runtime" content="worker-staging">'
      );
    }
    html = replaceExactlyOnce(html,
      '<meta name="astro-page-environment" content="DEVELOPMENT">',
      '<meta name="astro-page-environment" content="STAGING">',
      "Market Discovery hosting environment");
    html = replaceExactlyOnce(html, '"environment":"DEVELOPMENT"', '"environment":"STAGING"', "Market Discovery status config environment");
    html = updatePageStatusConfig(html, (config) => {
      const action = config.actionCapabilities.find((item) => item.id === "wallet-account-entry");
      if (action) {
        action.state = "ENABLED";
        action.detail = "Creates and accesses a permanent wallet-owned AstroCrown account in the isolated staging account service. Genesis mainnet payment acceptance is not open yet, and production data promotion remains a separate release gate.";
      }
      config.availableActions.push("Create or sign in to a permanent wallet-owned AstroCrown account on the staging service.");
      config.restrictedActions = config.restrictedActions.filter((item) =>
        !item.includes("not available on this development preview")
      );
    }, "staging Market Discovery page");

    html = replaceExactlyOnce(html,
      '"deploymentVersion":"DEVELOPMENT_SOURCE · NOT A RELEASE BUILD"',
      '"deploymentVersion":"' + stagingBuildVersion + '"',
      "Market Discovery candidate build version");
    html = replaceExactlyOnce(html,
      'content="market-discovery-2026-12-01-v1"',
      'content="market-discovery-2026-12-01-v4"',
      "Market Discovery notice version");
    html = replaceExactlyOnce(html,
      '"noticeVersion":"market-discovery-2026-12-01-v1"',
      '"noticeVersion":"market-discovery-2026-12-01-v4"',
      "Market Discovery status config notice version");
    html = replaceExactlyOnce(
      html,
      '          <a href="#explore">Explore ecosystem</a>',
      '          <a href="#explore">Explore ecosystem</a>' + String.fromCharCode(10) + '          <a href="./supporters/">Genesis Programme</a>',
      "Genesis Programme footer navigation",
    );
    await writeFile(destination, html, "utf8");
  } else if (relativePath === "coming-soon.html") {
    let html = await readFile(source, "utf8");
    if (!html.includes('name="astro-account-runtime"')) {
      html = html.replace(
        '<meta name="theme-color" content="#081426">',
        '<meta name="theme-color" content="#081426">\n  <meta name="astro-account-runtime" content="worker-staging">'
      );
    }
    html = replaceExactlyOnce(html,
      '<meta name="astro-page-environment" content="DEVELOPMENT">',
      '<meta name="astro-page-environment" content="STAGING">',
      "Coming Soon hosting environment");
    html = replaceExactlyOnce(html, '"environment":"DEVELOPMENT"', '"environment":"STAGING"', "Coming Soon status config environment");
    html = replaceExactlyOnce(html,
      '"deploymentVersion":"DEVELOPMENT_SOURCE · NOT A RELEASE BUILD"',
      '"deploymentVersion":"' + stagingBuildVersion + '"',
      "Coming Soon candidate build version");
    html = replaceExactlyOnce(html,
      'content="future-destination-2026-12-01-v1"',
      'content="future-destination-2026-12-01-v2"',
      "Coming Soon notice version");
    html = replaceExactlyOnce(html,
      '"noticeVersion":"future-destination-2026-12-01-v1"',
      '"noticeVersion":"future-destination-2026-12-01-v2"',
      "Coming Soon status config notice version");
    await writeFile(destination, html, "utf8");
  } else {
    await cp(source, destination);
  }
}

const tokenStudioDist = join(developmentRoot, "token-generator/dist");
const tokenStudioPublic = join(publicRoot, "token-generator");
await cp(tokenStudioDist, tokenStudioPublic, { recursive: true });

const tokenStudioHtmlSource = join(tokenStudioDist, "index.html");
let tokenStudioHtml = await readFile(tokenStudioHtmlSource, "utf8");
const tokenStudioSourceRibbon = '<div class="ribbon"><span class="dot" aria-hidden="true"></span><span data-page-environment>DEVELOPMENT PREVIEW · SOLANA DEVNET TEST ISSUANCE · MAINNET READS PROVIDER-GATED · MAINNET ISSUANCE LOCKED</span></div>';
const tokenStudioStagingRibbon = '<div class="ribbon"><span class="dot" aria-hidden="true"></span><span data-page-environment>STAGING · SOLANA DEVNET TEST ISSUANCE · MAINNET READS PROVIDER-GATED · MAINNET ISSUANCE LOCKED</span></div>';
tokenStudioHtml = replaceExactlyOnce(tokenStudioHtml, tokenStudioSourceRibbon, tokenStudioStagingRibbon, "Token Studio staging ribbon");
if (!tokenStudioHtml.includes('<meta name="astro-account-runtime"')) {
  tokenStudioHtml = replaceExactlyOnce(
    tokenStudioHtml,
    '<meta name="theme-color" content="#081426">',
    '<meta name="theme-color" content="#081426">' + String.fromCharCode(10) + '  <meta name="astro-account-runtime" content="worker-staging">',
    "Token Studio Account runtime marker"
  );
}
tokenStudioHtml = replaceExactlyOnce(tokenStudioHtml,
  '<meta name="astro-page-environment" content="DEVELOPMENT">',
  '<meta name="astro-page-environment" content="STAGING">',
  "Token Studio hosting environment");
tokenStudioHtml = replaceExactlyOnce(tokenStudioHtml,
  'content="token-generator-2026-12-29-v11"',
  'content="token-generator-2026-12-29-v12"',
  "Token Studio notice version");
tokenStudioHtml = updatePageStatusConfig(tokenStudioHtml, (config) => {
  config.environment = "STAGING";
  config.noticeVersion = "token-generator-2026-12-29-v12";
  config.deploymentVersion = stagingBuildVersion;
  config.readinessLabel = "STAGING · SOLANA DEVNET TEST ISSUANCE · MAINNET READS PROVIDER-GATED · MAINNET/TESTNET ISSUANCE LOCKED";
  config.restrictedActions.push("Staging publication does not enable Solana Testnet or Mainnet signing or issuance, payments, permanent metadata hosting, external registration or liquidity. Solana DevNet issuance is limited to the gated Classic SPL + Metaplex flow described in the page.");
}, "Token Studio staging status");
await writeFile(join(tokenStudioPublic, "index.html"), tokenStudioHtml, "utf8");

const walletLogoFiles = [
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
  "leather.png",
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

for (const fileName of walletLogoFiles) {
  const relativePath = "account-continuity/prototype/wallet-logos/" + fileName;
  const source = join(developmentRoot, relativePath);
  const destination = join(publicRoot, relativePath);
  await mkdir(dirname(destination), { recursive: true });
  await cp(source, destination);
}

const walletLogoNoticeFiles = [
  "NOTICE.md",
  "Electrum-MIT.txt",
  "Sparrow-APACHE-2.0.txt",
];
for (const fileName of walletLogoNoticeFiles) {
  const relativePath = "account-continuity/prototype/wallet-logos/" + fileName;
  const source = join(developmentRoot, relativePath);
  const destination = join(publicRoot, relativePath);
  await mkdir(dirname(destination), { recursive: true });
  await cp(source, destination);
}

// The Genesis Programme preview is a deliberate, narrowly scoped static
// addition to the same site. Do not copy the preview directory wholesale.
const genesisProgrammeFiles = [
  ["preview/supporters/index.html", "supporters/index.html"],
  ["preview/supporters/supporters.js", "supporters/supporters.js"],
  ["preview/supporters/wallet-provider-adapters.mjs", "supporters/wallet-provider-adapters.mjs"],
  ["preview/assets/genesis-member-dna.svg", "assets/genesis-member-dna.svg"],
];
for (const [sourcePath, destinationPath] of genesisProgrammeFiles) {
  const source = join(repoRoot, sourcePath);
  const destination = join(publicRoot, destinationPath);
  await mkdir(dirname(destination), { recursive: true });
  if (destinationPath === "supporters/index.html") {
    let html = await readFile(source, "utf8");
    if (!html.includes('name="astro-supporter-runtime"')) {
      html = html.replace(
        /<head([^>]*)>/i,
        '<head$1>\n  <meta name="astro-supporter-runtime" content="worker-staging">'
      );
    }
    const sourceGenesisRibbon = '<span data-page-environment data-development-label="DEVELOPMENT PREVIEW · PRE-LAUNCH · PAYMENT ACCEPTANCE DISABLED" data-staging-label="STAGING · PRE-LAUNCH · PAYMENT ACCEPTANCE DISABLED">DEVELOPMENT PREVIEW · PRE-LAUNCH · PAYMENT ACCEPTANCE DISABLED</span>';
    const stagingGenesisRibbon = '<span data-page-environment data-development-label="DEVELOPMENT PREVIEW · PRE-LAUNCH · PAYMENT ACCEPTANCE DISABLED" data-staging-label="STAGING · PRE-LAUNCH · PAYMENT ACCEPTANCE DISABLED">STAGING · PRE-LAUNCH · PAYMENT ACCEPTANCE DISABLED</span>';
    html = replaceExactlyOnce(html, sourceGenesisRibbon, stagingGenesisRibbon, "Genesis staging environment ribbon");
    html = replaceExactlyOnce(html, "../../development/page-status-notice.css", "../page-status-notice.css", "Genesis shared stylesheet path");
    html = replaceExactlyOnce(html, "../../development/page-status-notice.js", "../page-status-notice.js", "Genesis shared script path");
    html = replaceExactlyOnce(html,
      '<meta name="astro-page-environment" content="DEVELOPMENT">',
      '<meta name="astro-page-environment" content="STAGING">',
      "Genesis hosting environment");
    html = replaceExactlyOnce(html, '"environment":"DEVELOPMENT"', '"environment":"STAGING"', "Genesis status config environment");
    html = updatePageStatusConfig(html, (config) => {
      for (const id of ["view-genesis-profile", "prove-wallet-control"]) {
        const action = config.actionCapabilities.find((item) => item.id === id);
        if (action) {
          action.state = "TEST_ONLY";
          action.detail = id === "view-genesis-profile"
            ? "Read-only Genesis profile status under the existing AstroCrown account. The profile is available only after the owner explicitly enrols; viewing or checking status never creates it."
            : "Fresh off-chain message signature only when the account owner explicitly enrols in Genesis or performs a separately requested wallet-control proof. No payment, transaction, transfer, token approval, spending permission or gas.";
        }
      }
      config.availableActions.push(
        "Review Genesis Programme information and current payment-acceptance status.",
        "An authenticated AstroCrown account owner may explicitly enrol in Genesis by proving the same immutable primary wallet with an off-chain message signature."
      );
      config.restrictedActions = config.restrictedActions.filter((item) =>
        !item.includes("not available in this development preview")
      );
      config.walletInteraction = "Genesis Programme enrolment is separate from AstroCrown account registration. An existing AstroCrown account owner must deliberately choose Enrol in the Genesis Programme on this page, acknowledge the separate process and prove control of the same immutable primary wallet with a fresh, domain-bound off-chain message signature. The staging server creates or attaches the Genesis profile only after it verifies that signature. Enrolment creates the programme profile only; it does not submit a qualifying payment or grant Genesis Member status. Member status requires a separate minimum qualifying USDT acquisition to be independently verified and finalized. The qualifying principal is not a fee for AstroCrown account registration or the badge; it receives the published multiplier treatment and adds USDT-denominated capacity to the shared programme-wide purchase allowance for later, separate ACROWN purchases at the approved ACS pure floor. Public wallet addresses and explorer history remain visible on their networks.";
    }, "staging Genesis Programme page");

    html = replaceExactlyOnce(html,
      '"deploymentVersion":"DEVELOPMENT_SOURCE · NOT A RELEASE BUILD"',
      '"deploymentVersion":"' + stagingBuildVersion + '"',
      "Genesis candidate build version");
    html = replaceExactlyOnce(html,
      'content="genesis-programme-2026-12-01-v1"',
      'content="genesis-programme-2026-12-01-v3"',
      "Genesis notice version");
    html = replaceExactlyOnce(html,
      '"noticeVersion":"genesis-programme-2026-12-01-v1"',
      '"noticeVersion":"genesis-programme-2026-12-01-v3"',
      "Genesis status config notice version");
    await writeFile(destination, html, "utf8");
  } else {
    await cp(source, destination);
  }
}

console.log("Built the allowlisted AstroCrown staging website asset set.");
console.log("Excluded repository source, audit records, backups, credentials, and deployment files.");
