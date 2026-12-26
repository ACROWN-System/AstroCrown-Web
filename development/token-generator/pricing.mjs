/**
 * Exact calculator for AstroCrown's fixed customer-facing service prices.
 *
 * This is deliberately separate from the internal provider-cost catalogue.
 * Supplier costs, procurement choices and fallback costs never become
 * customer-facing line items. Network rent and gas are paid by the user's
 * wallet and are shown only in the chain-specific transaction review.
 */
export const FEATURE_LINES = Object.freeze([
  { id:"token-generation", label:"Token Studio service", group:"required", cadence:"once", description:"AstroCrown's fixed price for the selected token-generation service." },
  { id:"logo-generation", label:"Custom token logo", group:"optional", cadence:"once", description:"Custom compatible logo creation and preparation." },
  { id:"animation-generation", label:"Animated token identity", group:"optional", cadence:"once", description:"Optional compatible animation creation and preparation." },
  { id:"logo-hosting", label:"Logo hosting and custom domain", group:"optional", cadence:"annual", description:"Managed logo hosting with one eligible standard domain registration included in the AstroCrown service price. Registration term and renewal terms are disclosed before purchase." },
  { id:"permanent-publication", label:"Permanent metadata and artwork publication", group:"optional", cadence:"once", description:"One-time canonical publication; the canonical files do not depend on subscription renewal." },
  { id:"external-registration", label:"External directory or registry submission", group:"optional", cadence:"once", description:"A separately selected submission service; submission is not approval or guaranteed display." },
  { id:"liquidity-integration", label:"Liquidity or exchange integration", group:"optional", cadence:"once", description:"Separate from declaring a reference price; liquidity capital and network/protocol costs are not AstroCrown service fees." },
  { id:"token-continuity", label:"Token Continuity managed service", group:"optional", cadence:"annual", description:"Annual managed mirrors, metadata monitoring, directory maintenance and support. The token and canonical publication remain independent if renewal lapses." }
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
  if (!/^(?:0|[1-9]\\d*)(?:\\.\\d+)?$/.test(text)) {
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

function validServicePriceEntry(entry, feature) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    return { ok:false, reason:"No approved AstroCrown service price is configured." };
  }
  if (entry.priceKind !== "fixed-service") {
    return { ok:false, reason:"Only an approved fixed AstroCrown service price can be shown to customers." };
  }
  if (entry.cadence !== feature.cadence) {
    return { ok:false, reason:"The service-price cadence does not match this feature." };
  }
  if (typeof entry.currency !== "string" || !/^[A-Z0-9]{2,16}$/.test(entry.currency)) {
    return { ok:false, reason:"The service-price currency is missing or invalid." };
  }
  if (typeof entry.source !== "string" || !entry.source.trim()) {
    return { ok:false, reason:"The AstroCrown service-price record is missing." };
  }
  if (typeof entry.quotedAt !== "string" || !Number.isFinite(Date.parse(entry.quotedAt))) {
    return { ok:false, reason:"The service-price effective date is missing or invalid." };
  }
  if (typeof entry.expiresAt !== "string" || !Number.isFinite(Date.parse(entry.expiresAt))) {
    return { ok:false, reason:"The service-price review/expiry date is missing or invalid." };
  }
  if (Date.parse(entry.expiresAt) <= Date.now()) {
    return { ok:false, reason:"The AstroCrown service price requires review before it can be offered." };
  }
  if (Date.parse(entry.quotedAt) > Date.now() + 60000) {
    return { ok:false, reason:"The service-price effective date is in the future." };
  }
  try {
    const units = parseAssetAmount(entry.amount, entry.decimals);
    return { ok:true, units, amount:formatAssetAmount(units, entry.decimals) };
  } catch (error) {
    return { ok:false, reason:error.message };
  }
}

/**
 * servicePriceBook contains AstroCrown-approved customer service prices only.
 * It must never be populated from provider rates or network gas estimates.
 * Optional services are included only after explicit customer selection.
 */
export function buildFeatureQuote({
  optionalSelections = {},
  servicePriceBook = {}
} = {}) {
  const rows = [];
  const missing = [];
  const totals = new Map();

  for (const feature of FEATURE_LINES) {
    const selected = feature.group === "required"
      || (feature.group === "optional" && optionalSelections[feature.id] === true);
    const entry = servicePriceBook[feature.id];
    const price = validServicePriceEntry(entry, feature);
    const row = {
      id:feature.id,
      label:feature.label,
      group:feature.group,
      cadence:feature.cadence,
      selected,
      priced:price.ok,
      status:price.ok ? "fixed-service-price" : "unpriced",
      amount:price.ok ? price.amount : null,
      currency:price.ok ? entry.currency : null,
      decimals:price.ok ? entry.decimals : null,
      source:price.ok ? entry.source : null,
      quotedAt:price.ok ? entry.quotedAt : null,
      expiresAt:price.ok ? entry.expiresAt : null,
      reason:price.ok ? null : price.reason
    };
    rows.push(row);

    if (selected && !price.ok) {
      missing.push({ id:feature.id, label:feature.label, reason:price.reason });
      continue;
    }
    if (selected && price.ok) {
      const key = feature.cadence + "|" + entry.currency;
      const existing = totals.get(key);
      if (existing && existing.decimals !== entry.decimals) {
        throw new Error("Quotes for " + entry.currency + " use inconsistent asset precision.");
      }
      const units = BigInt(price.units);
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
