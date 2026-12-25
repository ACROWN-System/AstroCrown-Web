/**
 * Exact, provider-neutral feature quote calculation for NOVA Token Composer.
 * No price is embedded here. A trusted quote service must provide amounts,
 * currency precision, quote type, provenance and expiry for each priced item.
 * Missing prices are explicit; they are never silently treated as zero.
 */
export const FEATURE_LINES = Object.freeze([
  { id:"token-generation", label:"Token generation service", group:"required", cadence:"once", description:"Configuration validation and generation service." },
  { id:"network-gas", label:"Blockchain network fee", group:"required", cadence:"once", description:"Network-native gas or protocol fee, quoted for the selected network." },
  { id:"shared-infrastructure", label:"Shared production infrastructure contribution", group:"conditional", cadence:"once", description:"Shown only when this order must fund new shared production activation; it is not the full domain or hosting cost charged again to every customer." },
  { id:"logo-generation", label:"Custom token logo", group:"optional", cadence:"once", description:"Paid generation or production of a compatible token identity image." },
  { id:"animation-generation", label:"Animated token identity", group:"optional", cadence:"once", description:"Optional animation generation and format preparation." },
  { id:"permanent-publication", label:"Permanent metadata and artwork publication", group:"optional", cadence:"once", description:"One-time canonical publication cost; canonical files do not depend on subscription renewal." },
  { id:"external-registration", label:"External directory or registry submission", group:"optional", cadence:"once", description:"Only applicable, known third-party charges; review or approval is never guaranteed." },
  { id:"liquidity-integration", label:"Liquidity or exchange integration", group:"optional", cadence:"once", description:"Separate from declaring a reference price; liquidity capital and external protocol fees must be disclosed independently." },
  { id:"token-continuity", label:"Token Continuity managed service", group:"optional", cadence:"annual", description:"Annual mirrors, metadata monitoring, directory maintenance and support. The token and canonical permanent files remain independent if renewal lapses." }
]);

const FEATURE_BY_ID = new Map(FEATURE_LINES.map((item) => [item.id, item]));

function assertDecimals(decimals) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new RangeError("Asset precision must be an integer from 0 to 18.");
  }
}

export function parseAssetAmount(value, decimals) {
  assertDecimals(decimals);
  if (typeof value !== "string") throw new TypeError("Asset amounts must be decimal strings.");
  const text = value.trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text)) {
    throw new Error("Use a non-negative decimal amount without separators or scientific notation.");
  }
  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > decimals) {
    throw new RangeError("Amount has more fractional digits than the selected asset supports.");
  }
  const scale = 10n ** BigInt(decimals);
  const fractionalUnits = fraction ? BigInt(fraction.padEnd(decimals, "0")) : 0n;
  return (BigInt(whole) * scale + fractionalUnits).toString();
}

export function formatAssetAmount(units, decimals) {
  assertDecimals(decimals);
  const amount = typeof units === "bigint" ? units : BigInt(units);
  if (amount < 0n) throw new RangeError("Asset amount cannot be negative.");
  if (decimals === 0) return amount.toString();
  const scale = 10n ** BigInt(decimals);
  const whole = amount / scale;
  const fraction = (amount % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? whole.toString() + "." + fraction : whole.toString();
}

function validQuoteEntry(entry, feature) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    return { ok:false, reason:"No verified provider quote is configured." };
  }
  if (entry.cadence !== feature.cadence) return { ok:false, reason:"The quote cadence does not match this feature." };
  if (typeof entry.currency !== "string" || !/^[A-Z0-9]{2,16}$/.test(entry.currency)) {
    return { ok:false, reason:"The quote currency is missing or invalid." };
  }
  if (!["fixed", "estimate"].includes(entry.quoteType)) return { ok:false, reason:"The quote must be labelled fixed or estimate." };
  if (typeof entry.source !== "string" || !entry.source.trim()) return { ok:false, reason:"The quote source is not recorded." };
  if (typeof entry.quotedAt !== "string" || !Number.isFinite(Date.parse(entry.quotedAt))) return { ok:false, reason:"The quote timestamp is missing or invalid." };
  if (typeof entry.expiresAt !== "string" || !Number.isFinite(Date.parse(entry.expiresAt))) return { ok:false, reason:"The quote expiry is missing or invalid." };
  if (Date.parse(entry.expiresAt) <= Date.now()) return { ok:false, reason:"The provider quote has expired and must be refreshed." };
  if (Date.parse(entry.quotedAt) > Date.now() + 60000) return { ok:false, reason:"The quote timestamp is in the future." };
  try {
    const units = parseAssetAmount(entry.amount, entry.decimals);
    return { ok:true, units, amount:formatAssetAmount(units, entry.decimals) };
  } catch (error) {
    return { ok:false, reason:error.message };
  }
}

/**
 * optionalSelections contains explicit user choices.
 * mandatoryFeatures is set only by trusted order/pricing logic, for example
 * a one-time infrastructure bootstrap that is genuinely required.
 * Totals remain separated by currency and cadence; no FX conversion is inferred.
 */
export function buildFeatureQuote({
  optionalSelections = {},
  mandatoryFeatures = [],
  priceBook = {}
} = {}) {
  const mandatory = new Set(mandatoryFeatures);
  for (const id of mandatory) {
    if (!FEATURE_BY_ID.has(id)) throw new Error("Unknown mandatory feature: " + id);
  }

  const rows = [];
  const missing = [];
  const totals = new Map();

  for (const feature of FEATURE_LINES) {
    const selected = feature.group === "required"
      || mandatory.has(feature.id)
      || (feature.group === "optional" && optionalSelections[feature.id] === true);
    const entry = priceBook[feature.id];
    const quote = validQuoteEntry(entry, feature);
    const row = {
      id:feature.id, label:feature.label, group:feature.group, cadence:feature.cadence,
      selected, priced:quote.ok, status:quote.ok ? entry.quoteType : "unpriced",
      amount:quote.ok ? quote.amount : null,
      currency:quote.ok ? entry.currency : null,
      decimals:quote.ok ? entry.decimals : null,
      source:quote.ok ? entry.source : null,
      quotedAt:quote.ok ? entry.quotedAt : null,
      expiresAt:quote.ok ? (entry.expiresAt ?? null) : null,
      reason:quote.ok ? null : quote.reason
    };
    rows.push(row);

    if (selected && !quote.ok) {
      missing.push({ id:feature.id, label:feature.label, reason:quote.reason });
      continue;
    }
    if (selected && quote.ok) {
      const key = feature.cadence + "|" + entry.currency;
      const existing = totals.get(key);
      if (existing && existing.decimals !== entry.decimals) {
        throw new Error("Quotes for " + entry.currency + " use inconsistent asset precision.");
      }
      const units = BigInt(quote.units);
      if (existing) existing.units += units;
      else totals.set(key, { cadence:feature.cadence, currency:entry.currency, decimals:entry.decimals, units });
    }
  }

  return {
    complete:missing.length === 0,
    rows,
    missing,
    totals:[...totals.values()].map((item) => ({
      cadence:item.cadence,
      currency:item.currency,
      decimals:item.decimals,
      amount:formatAssetAmount(item.units, item.decimals),
      baseUnits:item.units.toString()
    }))
  };
}
