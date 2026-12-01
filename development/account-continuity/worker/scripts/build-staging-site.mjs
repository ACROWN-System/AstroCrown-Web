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
            ? "Controlled staging profile preview under the existing AstroCrown account. There is no separate Genesis account."
            : "Off-chain message signature only when requested by the staging account service. No transaction, transfer, approval, spending permission or gas.";
        }
      }
      config.availableActions.push(
        "Where staging account functions are available, view the Genesis profile under the existing AstroCrown account.",
        "Prove wallet control with an off-chain message signature only when the staging service requests it."
      );
      config.restrictedActions = config.restrictedActions.filter((item) =>
        !item.includes("not available in this development preview")
      );
      config.walletInteraction = "Creating an AstroCrown account has no registration fee. Where the staging account service explicitly requests wallet ownership proof, the request is a no-cost off-chain message signature; it does not submit a blockchain transaction, transfer assets, create a token allowance, authorize spending or require gas. This proof establishes identity only and does not qualify the wallet as a Genesis Member. Genesis Member status requires a separate minimum qualifying USDT acquisition to be independently verified and finalized. That qualifying acquisition is not a registration or badge fee; it receives the published multiplier treatment and adds USDT-denominated capacity to the shared programme-wide purchase allowance for later, separate ACROWN purchases at the approved ACS pure floor. Public wallet addresses and explorer history remain visible on their networks.";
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
