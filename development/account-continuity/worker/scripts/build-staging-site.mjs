import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const workerRoot = resolve(here, "..");
const repoRoot = resolve(workerRoot, "../../..");
const developmentRoot = join(repoRoot, "development");
const publicRoot = join(workerRoot, "public");

function replaceExactlyOnce(value, original, replacement, label) {
  const first = value.indexOf(original);
  if (first < 0 || value.indexOf(original, first + original.length) !== -1) {
    throw new Error("Expected exactly one source fragment for " + label + "; refusing to publish an unverified staging notice.");
  }
  return value.slice(0, first) + replacement + value.slice(first + original.length);
}

const allowlist = [
  "index.html",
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
    const noticeReplacements = [
      [
        '<div class="preview-ribbon"><span class="ribbon-dot" aria-hidden="true"></span>Visual review build&nbsp; / &nbsp;illustrative market values&nbsp; / &nbsp;no live services connected</div>',
        '<div class="preview-ribbon"><span class="ribbon-dot" aria-hidden="true"></span>LIVE PUBLIC TEST ENVIRONMENT&nbsp; / &nbsp;illustrative market values&nbsp; / &nbsp;limited test services</div>',
        "staging status ribbon",
      ],
      [
        '<p class="development-notice-kicker"><span class="development-notice-icon" aria-hidden="true">!</span> Important development notice</p>',
        '<p class="development-notice-kicker"><span class="development-notice-icon" aria-hidden="true">!</span> Important staging safety notice</p>',
        "notice heading",
      ],
      [
        '<h1 class="development-notice-title" id="development-notice-title">AstroCrown is under development</h1>',
        '<h1 class="development-notice-title" id="development-notice-title">AstroCrown is live for public testing</h1>',
        "notice title",
      ],
      [
        '<p class="development-notice-intro" id="development-notice-description">You are viewing an unfinished development preview, not a live or operational financial service. Features, account flows, market information and integrations may be incomplete, simulated, unavailable or changed without notice. This preview is provided for visual review only.</p>',
        '<p class="development-notice-intro" id="development-notice-description">You are entering the live, publicly accessible AstroCrown test environment. The website is online and intended for real-world interaction with the features explicitly enabled in this staging release. It is not the production commercial service. Features, data, balances, accounts and integrations may be incomplete, experimental, simulated, unavailable, interrupted or changed without notice. Test accounts and records are temporary and may be reset.</p>',
        "staging environment description",
      ],
      [
        "<strong>Do not use real assets or make transactions</strong>",
        "<strong>TEST NETWORKS ONLY — NEVER USE REAL ASSETS OR MAINNET FUNDS</strong>",
        "testnet warning heading",
      ],
      [
        "<p>Do not connect a wallet containing real assets, reveal a recovery phrase or private key, sign transaction requests, approve contracts, transfer or deposit funds, swap, stake, or otherwise use real digital assets with this development version. Any assets sent or approvals granted in connection with this preview could be permanently lost and may be impossible to recover.</p>",
        "<p>Only use a separate disposable wallet and valueless test tokens when a specific AstroCrown feature is clearly marked as enabled for an identified test network. Until a network and transaction feature are explicitly identified as enabled, do not assume that wallet connection or transaction functionality is available. Never connect a wallet holding real assets, switch to mainnet, sign mainnet transactions, approve mainnet contracts, transfer or deposit real funds, use a real payment method, or interact with assets of monetary value. Never reveal a seed phrase, private key, recovery phrase or production wallet secret. Testnet activity may be permanently visible on the relevant public testnet explorer.</p>",
        "testnet-only warning",
      ],
      [
        '<p class="development-notice-terms">You proceed at your own risk. To the fullest extent permitted by applicable law, AstroCrown and its contributors disclaim responsibility for loss or damage arising from the use of this development preview. Nothing in this notice excludes any right or liability that cannot lawfully be excluded.</p>',
        '<p class="development-notice-terms">Accounts created here are temporary staging test accounts, not permanent AstroCrown customer accounts. Wallet identities, sessions, profiles and test records may be reset or deleted at any time without notice. Use invented, non-identifying details and a disposable wallet that holds no valuable assets; never reuse a production wallet or production credentials. <strong>Default-to-public rule:</strong> unless a particular field or channel is clearly marked private and its privacy behavior is explicitly enabled, assume that anything you submit is openly available to anyone on the internet, including visitors without accounts—not merely other testers or operators. This includes public posts, comments, profiles, community contributions, chats, uploads, documents, polls and other public submissions. Anyone may read, copy, save, screenshot, index, quote or redistribute that content; removing it from AstroCrown cannot remove copies made elsewhere. Do not submit personal, identifying, sensitive, confidential or third-party information. Never publish account credentials, private keys, seed phrases, wallet recovery words or other security secrets. Hosting operators may separately process technical logs and provider-managed backups under their retention policies; those are additional processing surfaces, not the public feed. This environment may fail or change and provides no production availability, account-persistence or financial-service guarantee.</p>',
        "temporary-account and data-exposure warning",
      ],
      [
        "<span>I have read and understood this notice. I will not use this development preview with real assets, real-money wallets or transactions.</span>",
        "<span>I understand this is a live public test environment, that most submissions are openly available to anyone on the internet, and that test accounts and records may be reset or deleted. I will use invented details, never submit personal or sensitive information, and never reuse production credentials or real assets.</span>",
        "acknowledgement text",
      ],
      [
        ">Continue to development preview</button>",
        ">Continue to public test environment</button>",
        "continue button label",
      ],
    ];
    for (const [original, replacement, label] of noticeReplacements) {
      html = replaceExactlyOnce(html, original, replacement, label);
    }
    if (!html.includes('<meta name="astro-account-runtime"')) {
      html = html.replace(
        '<meta name="theme-color" content="#081426">',
        '<meta name="theme-color" content="#081426">\n  <meta name="astro-account-runtime" content="worker-staging">'
      );
    }
    html = replaceExactlyOnce(
      html,
      '          <a href="#explore">Explore ecosystem</a>',
      '          <a href="#explore">Explore ecosystem</a>' + String.fromCharCode(10) + '          <a href="./supporters/">Genesis Programme</a>',
      "Genesis Programme footer navigation",
    );
    if (!html.includes("astro-staging-banner")) {
      html = html.replace(
        /<body([^>]*)>/i,
        '<body$1>\n  <div class="astro-staging-banner" role="status" style="padding:7px 14px;text-align:center;background:#463715;color:#fff0b2;border-bottom:1px solid #9b7c28;font-size:11px;font-weight:700;letter-spacing:.08em">LIVE PUBLIC TEST ENVIRONMENT · TEMPORARY TEST ACCOUNTS · NOT THE PRODUCTION SERVICE</div>'
      );
    }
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
    await writeFile(destination, html, "utf8");
  } else {
    await cp(source, destination);
  }
}

console.log("Built the allowlisted AstroCrown staging website asset set.");
console.log("Excluded repository source, audit records, backups, credentials, and deployment files.");
