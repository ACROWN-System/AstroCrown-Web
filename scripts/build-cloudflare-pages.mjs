#!/usr/bin/env node
/**
 * Build the deliberately narrow AstroCrown public preview for Cloudflare Pages.
 * This monorepo must never publish all of development/ or backup/.
 * Only the explicit allowlist below is copied into dist. No external package.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}
function write(relativePath, content) {
  const target = path.join(DIST, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, "utf8");
}
function copy(sourcePath, destinationPath = sourcePath) {
  const target = path.join(DIST, destinationPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(ROOT, sourcePath), target);
}
function replaceExactlyOnce(source, search, replacement, description) {
  const first = source.indexOf(search);
  if (first < 0 || source.indexOf(search, first + search.length) !== -1) {
    throw new Error("Expected exactly one match for " + description);
  }
  return source.slice(0, first) + replacement + source.slice(first + search.length);
}
function updatePageStatusConfig(source, updater, description) {
  const marker = '<script type="application/json" id="astro-page-status-config">';
  const start = source.indexOf(marker);
  const end = source.indexOf("</script>", start);
  if (start < 0 || end < 0) throw new Error("Missing page-status config in " + description);
  const raw = source.slice(start + marker.length, end);
  const config = JSON.parse(raw);
  updater(config);
  return source.slice(0, start + marker.length) + JSON.stringify(config) + source.slice(end);
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// Main homepage, deliberately published as a noindex visual-review preview.
let homepage = read("development/index.html");
if (!/<meta\s+name=["']robots["']/i.test(homepage)) {
  const description = /(<meta\s+name=["']description["'][^>]*>\s*)/i;
  if (!description.test(homepage)) throw new Error("Homepage description meta tag not found.");
  homepage = homepage.replace(description, '$1  <meta name="robots" content="noindex, nofollow, noarchive">\n');
}
const footerMarker = '<a href="#explore">Explore ecosystem</a>';
homepage = replaceExactlyOnce(
  homepage,
  footerMarker,
  footerMarker +
    '\n          <a href="./supporters/">Genesis Programme</a>' +
    '\n          <a href="./privacy-transparency.html">Privacy &amp; Transparency Centre</a>',
  "homepage footer navigation"
);

// The static host has no staging Worker: keep the initial warning local-only.
homepage = homepage.replace(
  /var workerStagingMode = Boolean\([\s\S]*?\);\s*var acknowledgementPending = false;/,
  "var workerStagingMode = false;\n      var acknowledgementPending = false;"
);
const accountPreviewGuard = [
  '<style id="cloudflare-public-preview-guard">',
  '  .account-tabs [data-account-mode="create"],',
  '  .account-signin-recovery,',
  '  .account-signin-feedback { display: none !important; }',
  '</style>'
].join("\n");
homepage = replaceExactlyOnce(homepage, "</head>", accountPreviewGuard + "\n</head>", "homepage preview guard");
homepage = updatePageStatusConfig(homepage, (config) => {
  config.deploymentVersion = "CLOUDFLARE_PAGES_PUBLIC_PREVIEW";
  const accountEntry = config.actionCapabilities.find((action) => action.id === "wallet-account-entry");
  if (accountEntry) {
    accountEntry.state = "NOT_YET_AVAILABLE";
    accountEntry.detail = "This static Cloudflare Pages preview has no AstroCrown account Worker or authentication API. Wallet sign-in and account creation are not available here.";
  }
  config.availableActions = config.availableActions.filter((action) => !/wallet account sign-in|wallet sign-in|account creation/i.test(action));
  config.availableActions.push("Review this static preview and its local sample market interactions.");
  config.restrictedActions.push("Wallet sign-in and account creation are not available in this static preview because no account Worker is included.");
}, "static Market Discovery preview");
write("index.html", homepage);

// Copy only the three account assets referenced by the homepage. Force the
// account UI into its in-memory, unauthenticated, read-only hosted demo mode.
copy("development/account-continuity/prototype/account-prototype.css", "account-continuity/prototype/account-prototype.css");
let accountJs = read("development/account-continuity/prototype/account-ui.js");
accountJs = replaceExactlyOnce(
  accountJs,
  'var forceBrowserDemo = queryParams.get("account-preview-demo") === "1";',
  "var forceBrowserDemo = true;",
  "read-only hosted account preview enforcement"
);
accountJs = accountJs
  .replaceAll("./account-continuity/prototype/security-assurance.html", "./privacy-transparency.html#current-status")
  .replaceAll("./account-continuity/prototype/cases.html", "./privacy-transparency.html#reporting")
  .replaceAll("./account-continuity/prototype/terms-of-use.html", "./privacy-transparency.html")
  .replaceAll("./account-continuity/prototype/privacy-policy.html", "./privacy-transparency.html");
write("account-continuity/prototype/account-ui.js", accountJs);
copy("development/account-continuity/prototype/admin-wallet-ui.js", "account-continuity/prototype/admin-wallet-ui.js");

// Page-status resources are shared by Home, Genesis, and unfinished routes.
copy("development/page-status-notice.css", "page-status-notice.css");
copy("development/page-status-notice.js", "page-status-notice.js");
let comingSoonPage = read("development/coming-soon.html");
comingSoonPage = updatePageStatusConfig(comingSoonPage, (config) => {
  config.deploymentVersion = "CLOUDFLARE_PAGES_PUBLIC_PREVIEW";
}, "static Coming Soon page");
write("coming-soon.html", comingSoonPage);
const notFoundPage = replaceExactlyOnce(
  comingSoonPage,
  "<head>",
  '<head>\\n  <base href="/">',
  "static Pages Coming Soon 404 base URL"
);
write("404.html", notFoundPage);

// Self-contained education and Genesis Programme previews. The static Pages
// build deliberately has no Genesis Worker runtime marker or account API.
write("privacy-transparency.html", read("preview/privacy-transparency.html"));
let supporterPage = read("preview/supporters/index.html");
supporterPage = replaceExactlyOnce(
  supporterPage,
  "../../development/page-status-notice.css",
  "../page-status-notice.css",
  "Genesis page-status stylesheet path"
);
supporterPage = replaceExactlyOnce(
  supporterPage,
  "../../development/page-status-notice.js",
  "../page-status-notice.js",
  "Genesis page-status script path"
);
supporterPage = updatePageStatusConfig(supporterPage, (config) => {
  config.deploymentVersion = "CLOUDFLARE_PAGES_PUBLIC_PREVIEW";
  for (const id of ["view-genesis-profile", "prove-wallet-control"]) {
    const action = config.actionCapabilities.find((item) => item.id === id);
    if (action) {
      action.state = "NOT_YET_AVAILABLE";
      action.detail = "This static Cloudflare Pages preview has no account Worker or Genesis API. No account profile or wallet proof action is available here.";
    }
  }
  config.availableActions = config.availableActions.filter((action) =>
    !/Genesis profile|wallet ownership proof/i.test(action)
  );
  config.restrictedActions.push("Genesis account profile and wallet ownership proof are not available in this static preview because no account Worker or Genesis API is included.");
  config.walletInteraction = "This static Cloudflare Pages preview does not include the AstroCrown account Worker or Genesis API. No wallet connection, account sign-in, profile access, message signing, payment, transfer, token approval or gas request is available here.";
}, "static Genesis Programme preview");
write("supporters/index.html", supporterPage);
copy("preview/supporters/supporters.js", "supporters/supporters.js");
// Required local dependency of the Genesis browser module. It is an allowlisted
// provider adapter only; no network transfer or payment method is invoked here.
copy("preview/supporters/wallet-provider-adapters.mjs", "supporters/wallet-provider-adapters.mjs");
copy("preview/assets/genesis-member-dna.svg", "assets/genesis-member-dna.svg");

// Security/indexing controls for an unlaunched preview.
write("robots.txt", "User-agent: *\nDisallow: /\n");
write("_headers", [
  "/*",
  "  X-Content-Type-Options: nosniff",
  "  Referrer-Policy: strict-origin-when-cross-origin",
  "  X-Frame-Options: DENY",
  "  Permissions-Policy: camera=(), microphone=(), geolocation=()",
  "  X-Robots-Tag: noindex, nofollow, noarchive",
  ""
].join("\n"));
write("_redirects", "/supporters /supporters/ 301\n");

console.log("Cloudflare Pages public-preview build complete.");
console.log("Only the approved static publication allowlist is written to dist.");
console.log("No backend, Worker, D1 database, API, payment, or live account service is included.");
