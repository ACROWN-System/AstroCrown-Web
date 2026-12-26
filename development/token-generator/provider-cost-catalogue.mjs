/**
 * Source-backed provider cost catalogue for AstroCrown Token Studio.
 *
 * This is a provider-cost model, not a customer price book. Published rates
 * are kept separate from live provider quotes, metered account usage,
 * one-time permanent storage and internal AstroCrown delivery costs.
 *
 * No payment, provider API call, account upgrade or transaction is performed
 * by this module. Unknown account usage and expired rates fail closed.
 */

const MILLION = 1_000_000n;

export const PROVIDER_COST_CATALOGUE_AS_OF = "2026-12-26";

export const PROVIDER_COST_SOURCES = Object.freeze([
  Object.freeze({
    id: "openai-image-pricing",
    provider: "OpenAI",
    title: "OpenAI API pricing — GPT Image 2.6",
    url: "https://developers.openai.com/api/docs/pricing",
    verifiedAt: "2026-12-26",
    reviewBy: "2027-01-02",
    scope: "Standard per-token rates for image input/output and text input."
  }),
  Object.freeze({
    id: "openai-image-generation-guide",
    provider: "OpenAI",
    title: "OpenAI image generation guide — usage and cost calculation",
    url: "https://developers.openai.com/api/docs/guides/image-generation",
    verifiedAt: "2026-12-26",
    reviewBy: "2027-01-02",
    scope: "Usage varies by model, size and quality; partial images add output tokens."
  }),
  Object.freeze({
    id: "replicate-minimax-h3-lite",
    provider: "Replicate",
    title: "MiniMax H3 Lite model page and pricing",
    url: "https://replicate.com/minimax/h3-lite",
    verifiedAt: "2026-12-26",
    reviewBy: "2026-12-31",
    scope: "Video output and reference-video input are billed per second; a 50% promotion expires December 31, 2026."
  }),
  Object.freeze({
    id: "ario-turbo-upload-pricing",
    provider: "ar.io / Turbo",
    title: "Turbo upload pricing and payment methods",
    url: "https://docs.ar.io/build/upload/turbo-credits",
    verifiedAt: "2026-12-26",
    reviewBy: "2027-01-02",
    scope: "Dynamic per-byte storage rate, per-item fee, variable top-up infrastructure fee, free allowance and crypto JIT payment support."
  }),
  Object.freeze({
    id: "ario-turbo-free-status",
    provider: "ar.io / Turbo",
    title: "TurboAuthenticatedClient — free status and upload APIs",
    url: "https://docs.ar.io/sdks/turbo-sdk/turboauthenticatedclient",
    verifiedAt: "2026-12-26",
    reviewBy: "2027-01-02",
    scope: "Wallet-side remaining free bytes are advisory; a separate deployment/network cap may apply and must be checked."
  }),
  Object.freeze({
    id: "arweave-live-price-api",
    provider: "Arweave",
    title: "Arweave HTTP API — live transaction pricing",
    url: "https://docs.arweave.org/developers/arweave-node-server/http-api",
    verifiedAt: "2026-12-26",
    reviewBy: "2027-01-02",
    scope: "Network fee is size-dependent and must be queried near upload time."
  }),
  Object.freeze({
    id: "cloudflare-r2-pricing",
    provider: "Cloudflare",
    title: "Cloudflare R2 pricing",
    url: "https://developers.cloudflare.com/r2/pricing/",
    verifiedAt: "2026-12-26",
    reviewBy: "2027-01-02",
    scope: "Standard storage, Class A/B operations, shared monthly free tier, billing-unit rounding and 2027 storage-price transition."
  }),
  Object.freeze({
    id: "cloudflare-workers-pricing",
    provider: "Cloudflare",
    title: "Cloudflare Workers pricing",
    url: "https://developers.cloudflare.com/workers/platform/pricing/",
    verifiedAt: "2026-12-26",
    reviewBy: "2027-01-02",
    scope: "Free plan limits and optional $5/month Paid minimum with included usage and metered overages."
  }),
  Object.freeze({
    id: "pinata-pricing",
    provider: "Pinata",
    title: "Pinata IPFS pricing",
    url: "https://pinata.cloud/pricing",
    verifiedAt: "2026-12-26",
    reviewBy: "2027-01-02",
    scope: "Alternative pinning and gateway benchmark; not a permanent-storage guarantee."
  })
]);

export const PROVIDER_COST_CATALOGUE = Object.freeze([
  Object.freeze({
    id: "openai-gpt-image-2-6",
    featureId: "logo-generation",
    provider: "OpenAI",
    service: "GPT Image 2.6 image generation",
    status: "published-metered-rate",
    costModel: "token-metered",
    currency: "USD",
    rates: Object.freeze({
      textInputUsdPerMillionTokens: "5",
      imageInputUsdPerMillionTokens: "8",
      imageOutputUsdPerMillionTokens: "30"
    }),
    pricingMode: "standard",
    exactCustomerQuote: false,
    sourceIds: Object.freeze(["openai-image-pricing", "openai-image-generation-guide"]),
    notes: "Not a flat price per image. Final provider cost depends on the measured input/output tokens, selected size/quality, reference images and any streamed partial images."
  }),
  Object.freeze({
    id: "replicate-minimax-h3-lite",
    featureId: "animation-generation",
    provider: "Replicate",
    service: "MiniMax H3 Lite video generation",
    status: "promotional-metered-rate",
    costModel: "per-second",
    currency: "USD",
    rates: Object.freeze({
      output480pUsdPerSecond: "0.0125",
      output768pUsdPerSecond: "0.02"
    }),
    promotionalDiscountPercent: 50,
    promotionalThrough: "2026-12-31",
    videoDurationSeconds: Object.freeze({ min: 4, max: 15 }),
    outputFormatObserved: "MP4",
    chargesReferenceVideoInputSeconds: true,
    exactCustomerQuote: false,
    sourceIds: Object.freeze(["replicate-minimax-h3-lite"]),
    notes: "The displayed per-second rates are promotional through December 31, 2026. Refresh the model price after that date. MOV conversion is not cost-qualified. No API integration is connected."
  }),
  Object.freeze({
    id: "ario-turbo-permanent-publication",
    featureId: "permanent-publication",
    provider: "ar.io / Turbo",
    service: "Arweave canonical data publication",
    status: "live-provider-quote-required",
    costModel: "live-per-upload-quote",
    currency: "provider-quoted",
    rates: Object.freeze({
      perItemFeeUsd: "0.00002",
      storageRate: "dynamic-per-byte",
      topUpInfrastructureFee: "dynamic-per-currency-and-quote"
    }),
    freeTier: Object.freeze({
      eligibleItemBytes: 107520,
      lifetimeAllowanceBytes: 10485760,
      scope: "per-wallet remaining bytes plus a separate deployment/network (IP-range) cap; both must be checked live"
    }),
    preferredPaymentCandidate: Object.freeze({
      token: "USDC",
      network: "Solana",
      method: "just-in-time",
      status: "documented-not-integrated"
    }),
    exactCustomerQuote: false,
    sourceIds: Object.freeze(["ario-turbo-upload-pricing", "ario-turbo-free-status", "arweave-live-price-api"]),
    notes: "Exact file bytes, per-item limit, wallet getFreeStatus(), deployment/network free-tier cap from /info, live storage rate, per-item fee, quote expiry and payment/top-up fee must be known before publication. Wallet free status is advisory; the upload service makes the authoritative decision. Turbo credits are non-refundable; no top-up or upload is initiated here."
  }),
  Object.freeze({
    id: "cloudflare-r2-standard-mirror",
    featureId: "token-continuity",
    provider: "Cloudflare",
    service: "R2 Standard managed mirror",
    status: "published-metered-rate-account-usage-required",
    costModel: "shared-account-monthly-metered",
    currency: "USD",
    rates: Object.freeze({
      standardStorageExistingBefore2027UsdPerGbMonth: "0.015",
      standardStorageNewFrom2027UsdPerGbMonth: "0.0185",
      standardClassAUsdPerMillion: "4.5",
      standardClassBUsdPerMillion: "0.36",
      egressUsdPerGb: "0"
    }),
    freeTier: Object.freeze({
      storageGbMonth: "10",
      classARequests: "1000000",
      classBRequests: "10000000",
      scope: "shared account, monthly, Standard storage only"
    }),
    exactCustomerQuote: false,
    sourceIds: Object.freeze(["cloudflare-r2-pricing"]),
    notes: "A managed mirror only, not the canonical permanent publication. Exact incremental cost requires account-wide usage, remaining free allowances and the R2 subscription start date. New subscriptions from January 1, 2027 use the $0.0185 rate from the start."
  }),
  Object.freeze({
    id: "cloudflare-workers-standard",
    featureId: "token-continuity",
    provider: "Cloudflare",
    service: "Workers Standard shared runtime",
    status: "published-rate-plan-selection-required",
    costModel: "shared-account-monthly-plan",
    currency: "USD",
    rates: Object.freeze({
      paidMinimumUsdPerMonth: "5",
      includedRequestsPerMonth: "10000000",
      additionalRequestsUsdPerMillion: "0.30",
      includedCpuMillisecondsPerMonth: "30000000",
      additionalCpuMillisecondsUsdPerMillion: "0.02"
    }),
    freeTier: Object.freeze({
      requestsPerDay: "100000",
      maximumCpuMillisecondsPerInvocation: "10"
    }),
    exactCustomerQuote: false,
    sourceIds: Object.freeze(["cloudflare-workers-pricing"]),
    notes: "Keep the existing Free plan while it meets requirements. The $5 Paid minimum is an account-level shared activation only when a real requirement needs it; do not charge it again to every customer."
  }),
  Object.freeze({
    id: "pinata-ipfs-pinning-benchmark",
    featureId: "token-continuity",
    provider: "Pinata",
    service: "IPFS pinning and gateway benchmark",
    status: "alternative-benchmark-only",
    costModel: "monthly-plan",
    currency: "USD",
    rates: Object.freeze({
      freeMonthly: "0",
      picnicMonthly: "20",
      picnicStorageGb: "1000",
      picnicBandwidthGb: "500",
      fiestaMonthly: "100",
      fiestaStorageGb: "5000",
      fiestaBandwidthGb: "2500"
    }),
    exactCustomerQuote: false,
    sourceIds: Object.freeze(["pinata-pricing"]),
    notes: "A pricing benchmark for pinning/gateway services, not a permanent-storage substitute. Not selected over the Cloudflare R2 mirror candidate."
  })
]);

export const INTERNAL_COST_REQUIREMENTS = Object.freeze([
  Object.freeze({
    id: "token-generation-service",
    featureId: "token-generation",
    status: "internal-cost-model-pending",
    requiredInputs: Object.freeze(["measured delivery effort", "support burden", "abuse-control cost", "service availability cost"]),
    note: "Do not invent an internal service fee. Costing needs measured operational data."
  }),
  Object.freeze({
    id: "shared-infrastructure",
    featureId: "internal-shared-capacity",
    status: "internal-operating-cost",
    requiredInputs: Object.freeze(["actual shared provider cost", "existing shared capacity", "fair internal allocation"]),
    note: "Shared infrastructure is an internal operating cost used to assess service sustainability. It is not a separate customer invoice line."
  }),
  Object.freeze({
    id: "external-registration",
    featureId: "external-registration",
    status: "provider-not-selected",
    requiredInputs: Object.freeze(["named registry", "current submission fee", "eligibility", "refund/rejection terms"]),
    note: "Never show a generic registration fee or imply approval."
  }),
  Object.freeze({
    id: "liquidity-integration",
    featureId: "liquidity-integration",
    status: "venue-not-selected",
    requiredInputs: Object.freeze(["named DEX/venue", "protocol fee", "network costs", "liquidity capital", "user authorization"]),
    note: "Liquidity capital is not an AstroCrown service fee and must be itemized separately."
  })
]);

function assertNonNegativeSafeInteger(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(label + " must be a non-negative safe integer.");
  }
  return BigInt(value);
}

function decimalToUnits(value, decimals = 8) {
  if (typeof value !== "string" || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value.trim())) {
    throw new TypeError("Decimal values must be unsigned decimal strings.");
  }
  const [whole, fraction = ""] = value.trim().split(".");
  if (fraction.length > decimals) throw new RangeError("Decimal value exceeds supported precision.");
  return BigInt(whole) * (10n ** BigInt(decimals))
    + BigInt((fraction || "0").padEnd(decimals, "0"));
}

function unitsToDecimal(units, decimals = 8) {
  const amount = typeof units === "bigint" ? units : BigInt(units);
  if (amount < 0n) throw new RangeError("Cost cannot be negative.");
  const scale = 10n ** BigInt(decimals);
  const whole = amount / scale;
  const fraction = (amount % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? whole.toString() + "." + fraction : whole.toString();
}

function ceilDiv(value, divisor) {
  if (value < 0n || divisor <= 0n) throw new RangeError("Invalid non-negative division.");
  return value === 0n ? 0n : (value + divisor - 1n) / divisor;
}

function integerValue(value, label) {
  if (typeof value === "string" && /^\d+$/.test(value)) return BigInt(value);
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return BigInt(value);
  throw new TypeError(label + " must be a non-negative integer.");
}

function addComponent(total, rows, label, units) {
  rows.push({ label, amountUsd: unitsToDecimal(units), amountUsdBaseUnits: units.toString() });
  return total + units;
}

function getSource(id) {
  const source = PROVIDER_COST_SOURCES.find((item) => item.id === id);
  if (!source) throw new Error("Unknown provider cost source: " + id);
  return source;
}

export function calculateOpenAiImageCost({
  textInputTokens = 0,
  imageInputTokens = 0,
  imageOutputTokens = 0,
  partialImageCount = 0
} = {}) {
  const textTokens = assertNonNegativeSafeInteger(textInputTokens, "Text input tokens");
  const inputImageTokens = assertNonNegativeSafeInteger(imageInputTokens, "Image input tokens");
  const partials = assertNonNegativeSafeInteger(partialImageCount, "Partial image count");
  const outputTokens = assertNonNegativeSafeInteger(imageOutputTokens, "Image output tokens") + partials * 100n;

  const rates = {
    text: decimalToUnits("5") * textTokens,
    imageInput: decimalToUnits("8") * inputImageTokens,
    imageOutput: decimalToUnits("30") * outputTokens
  };
  const rows = [];
  let total = 0n;
  total = addComponent(total, rows, "Text input", ceilDiv(rates.text, MILLION));
  total = addComponent(total, rows, "Image input", ceilDiv(rates.imageInput, MILLION));
  total = addComponent(total, rows, "Image output", ceilDiv(rates.imageOutput, MILLION));

  return {
    complete: true,
    providerId: "openai-gpt-image-2-6",
    quoteType: "metered-provider-cost",
    currency: "USD",
    amountUsd: unitsToDecimal(total),
    amountUsdBaseUnits: total.toString(),
    imageOutputTokens: outputTokens.toString(),
    components: rows,
    source: getSource("openai-image-pricing").url,
    note: "This is a provider-cost calculation from metered usage, not a flat per-image customer price. It excludes any separate mainline model/tool charges."
  };
}

export function calculateReplicateH3LiteCost({
  resolution,
  outputSeconds,
  referenceVideoSeconds = 0,
  asOf = new Date()
} = {}) {
  const output = Number(integerValue(outputSeconds, "Output seconds"));
  const reference = integerValue(referenceVideoSeconds, "Reference video seconds");
  if (!["480P", "768P"].includes(resolution)) throw new Error("Choose the documented 480P or 768P output resolution.");
  if (output < 4 || output > 15) throw new RangeError("MiniMax H3 Lite output duration must be from 4 to 15 seconds.");
  const date = asOf instanceof Date ? asOf : new Date(asOf);
  if (!Number.isFinite(date.getTime())) throw new TypeError("A valid quote date is required.");
  if (date.toISOString().slice(0, 10) > "2026-12-31") {
    return {
      complete: false,
      status: "requote-required",
      providerId: "replicate-minimax-h3-lite",
      amountUsd: null,
      reason: "The published 50% promotional rate ended on December 31, 2026. Refresh the provider price before quoting."
    };
  }
  const rate = resolution === "480P" ? decimalToUnits("0.0125") : decimalToUnits("0.02");
  const outputCost = rate * BigInt(output);
  const referenceCost = rate * reference;
  const total = outputCost + referenceCost;
  return {
    complete: true,
    providerId: "replicate-minimax-h3-lite",
    quoteType: "promotional-metered-provider-cost",
    currency: "USD",
    resolution,
    outputSeconds: output,
    referenceVideoSeconds: reference.toString(),
    amountUsd: unitsToDecimal(total),
    amountUsdBaseUnits: total.toString(),
    components: [
      { label: "Output video", seconds: String(output), amountUsd: unitsToDecimal(outputCost) },
      { label: "Reference video input", seconds: reference.toString(), amountUsd: unitsToDecimal(referenceCost) }
    ],
    promotionExpires: "2026-12-31",
    outputFormat: "MP4",
    source: getSource("replicate-minimax-h3-lite").url,
    note: "The published promotional price is 50% off list price through December 31, 2026. Requote after that date. The model returns MP4 in the reviewed examples; MOV conversion is not cost-qualified."
  };
}

function roundUpUnits(value, unit) {
  return ceilDiv(value, unit);
}

function incrementalBillableUnits(beforeValue, addedValue, unit, freeUnits) {
  const beforeRounded = roundUpUnits(beforeValue, unit);
  const afterRounded = roundUpUnits(beforeValue + addedValue, unit);
  const beforeBillable = beforeRounded > freeUnits ? beforeRounded - freeUnits : 0n;
  const afterBillable = afterRounded > freeUnits ? afterRounded - freeUnits : 0n;
  return afterBillable - beforeBillable;
}

function r2StorageRate(subscriptionStartedAt, usageDate) {
  if (typeof subscriptionStartedAt !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(subscriptionStartedAt)) return null;
  if (typeof usageDate !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(usageDate)) return null;
  const started = subscriptionStartedAt.slice(0, 10);
  const used = usageDate.slice(0, 10);
  if (used < started) return null;
  if (started < "2027-01-01" && used < "2027-03-15") return "0.015";
  return "0.0185";
}

export function calculateCloudflareR2StandardMonthlyCost({
  accountUsageBefore,
  orderUsage,
  subscriptionStartedAt,
  usageDate
} = {}) {
  if (!accountUsageBefore || !orderUsage) {
    return {
      complete: false,
      status: "account-usage-required",
      amountUsd: null,
      reason: "R2's monthly free allowances are shared at account level. Supply verified account usage before this order and the order's measured usage; missing usage cannot be treated as zero."
    };
  }
  const storageRate = r2StorageRate(subscriptionStartedAt, usageDate);
  if (!storageRate) {
    return {
      complete: false,
      status: "account-plan-required",
      amountUsd: null,
      reason: "The R2 subscription start date and usage date are required to select the correct Standard storage rate."
    };
  }

  const beforeStorage = decimalToUnits(String(accountUsageBefore.storageGbMonths), 6);
  const addedStorage = decimalToUnits(String(orderUsage.storageGbMonths), 6);
  const beforeA = integerValue(accountUsageBefore.classARequests, "Account Class A requests");
  const addedA = integerValue(orderUsage.classARequests, "Order Class A requests");
  const beforeB = integerValue(accountUsageBefore.classBRequests, "Account Class B requests");
  const addedB = integerValue(orderUsage.classBRequests, "Order Class B requests");

  const storageUnits = incrementalBillableUnits(beforeStorage, addedStorage, 1_000_000n, 10n);
  const classAUnits = incrementalBillableUnits(beforeA, addedA, MILLION, 1n);
  const classBUnits = incrementalBillableUnits(beforeB, addedB, MILLION, 10n);

  const storageCost = decimalToUnits(storageRate) * storageUnits;
  const classACost = decimalToUnits("4.5") * classAUnits;
  const classBCost = decimalToUnits("0.36") * classBUnits;
  const total = storageCost + classACost + classBCost;

  return {
    complete: true,
    providerId: "cloudflare-r2-standard-mirror",
    quoteType: "incremental-account-marginal-cost",
    currency: "USD",
    amountUsd: unitsToDecimal(total),
    amountUsdBaseUnits: total.toString(),
    billedUnits: {
      storageGbMonth: storageUnits.toString(),
      classAOperationsMillion: classAUnits.toString(),
      classBOperationsMillion: classBUnits.toString()
    },
    components: [
      { label: "Standard storage", amountUsd: unitsToDecimal(storageCost) },
      { label: "Class A operations", amountUsd: unitsToDecimal(classACost) },
      { label: "Class B operations", amountUsd: unitsToDecimal(classBCost) }
    ],
    storageRateUsdPerGbMonth: storageRate,
    freeTierAppliedAtAccountLevel: true,
    source: getSource("cloudflare-r2-pricing").url,
    note: "Marginal account cost only. Egress is free. R2 is a managed mirror, not canonical permanent publication."
  };
}

export function evaluateCloudflareWorkersFreeUsage({ dailyRequests, maximumCpuMillisecondsPerInvocation } = {}) {
  if (!Array.isArray(dailyRequests) || dailyRequests.length === 0) {
    return { complete: false, eligible: false, reason: "Daily account-level request counts are required." };
  }
  const counts = dailyRequests.map((value) => integerValue(value, "Daily request count"));
  const maximumDaily = counts.reduce((max, item) => item > max ? item : max, 0n);
  const cpu = integerValue(maximumCpuMillisecondsPerInvocation, "Maximum invocation CPU time");
  const eligible = maximumDaily <= 100_000n && cpu <= 10n;
  return {
    complete: true,
    eligible,
    maximumDailyRequests: maximumDaily.toString(),
    maximumCpuMillisecondsPerInvocation: cpu.toString(),
    reason: eligible
      ? "Measured usage fits the published Workers Free request and per-invocation CPU limits."
      : "Measured usage exceeds at least one Workers Free limit. Do not upgrade automatically; review the actual requirement and shared account impact.",
    source: getSource("cloudflare-workers-pricing").url
  };
}

export function calculateCloudflareWorkersStandardMonthlyCost({
  planActivated,
  monthlyRequests,
  monthlyCpuMilliseconds
} = {}) {
  if (planActivated !== true) {
    return {
      complete: false,
      status: "paid-plan-not-authorized",
      amountUsd: null,
      reason: "The Workers Paid plan is not confirmed as active. The catalogue does not authorize or trigger a plan upgrade."
    };
  }
  const requests = integerValue(monthlyRequests, "Monthly Worker requests");
  const cpu = integerValue(monthlyCpuMilliseconds, "Monthly Worker CPU milliseconds");
  const includedRequests = 10_000_000n;
  const includedCpu = 30_000_000n;
  const requestOverage = requests > includedRequests ? requests - includedRequests : 0n;
  const cpuOverage = cpu > includedCpu ? cpu - includedCpu : 0n;
  const base = decimalToUnits("5");
  const requestCost = ceilDiv(decimalToUnits("0.30") * requestOverage, MILLION);
  const cpuCost = ceilDiv(decimalToUnits("0.02") * cpuOverage, MILLION);
  const total = base + requestCost + cpuCost;
  return {
    complete: true,
    providerId: "cloudflare-workers-standard",
    currency: "USD",
    amountUsd: unitsToDecimal(total),
    amountUsdBaseUnits: total.toString(),
    components: [
      { label: "Paid account minimum", amountUsd: unitsToDecimal(base) },
      { label: "Request overage", amountUsd: unitsToDecimal(requestCost) },
      { label: "CPU overage", amountUsd: unitsToDecimal(cpuCost) }
    ],
    source: getSource("cloudflare-workers-pricing").url,
    note: "Shared account-level monthly cost. Allocate fairly across active continuity customers; do not charge the full minimum separately to every customer."
  };
}

export function allocateSharedMonthlyCost({ amountUsd, participants } = {}) {
  if (typeof amountUsd !== "string" || !Array.isArray(participants) || participants.length === 0) {
    throw new TypeError("A shared USD amount and at least one allocation participant are required.");
  }
  const total = decimalToUnits(amountUsd);
  const normalized = participants.map((participant) => {
    if (!participant || typeof participant.id !== "string" || !participant.id.trim()) {
      throw new TypeError("Each allocation participant needs a stable non-empty id.");
    }
    return { id: participant.id, weight: integerValue(participant.weight ?? 1, "Allocation weight") };
  });
  if (normalized.some((item) => item.weight === 0n)) throw new RangeError("Allocation weights must be positive.");
  if (new Set(normalized.map((item) => item.id)).size !== normalized.length) throw new Error("Allocation participant ids must be unique.");

  const totalWeight = normalized.reduce((sum, item) => sum + item.weight, 0n);
  const shares = normalized.map((item) => ({
    id: item.id,
    units: (total * item.weight) / totalWeight
  }));
  let remainder = total - shares.reduce((sum, item) => sum + item.units, 0n);
  const stableOrder = [...shares].sort((a, b) => a.id.localeCompare(b.id));
  for (let index = 0; remainder > 0n; index += 1, remainder -= 1n) {
    stableOrder[index % stableOrder.length].units += 1n;
  }

  return {
    currency: "USD",
    totalUsd: unitsToDecimal(total),
    shares: shares.map((item) => ({
      id: item.id,
      amountUsd: unitsToDecimal(item.units),
      amountUsdBaseUnits: item.units.toString()
    })),
    note: "This allocates only the supplied actual shared cost. Order-specific activation costs remain separate."
  };
}

export function validateArIoTurboUploadQuote(quote, {
  expectedBytes,
  paymentToken = "USDC",
  paymentNetwork = "solana",
  now = new Date()
} = {}) {
  const reasons = [];
  if (!quote || typeof quote !== "object" || Array.isArray(quote)) {
    return { complete: false, reasons: ["A live Turbo provider quote is required."] };
  }
  if (quote.providerId !== "ario-turbo") reasons.push("The quote provider is not the qualified ar.io Turbo source.");
  if (!Number.isSafeInteger(expectedBytes) || expectedBytes <= 0 || quote.bytes !== expectedBytes) {
    reasons.push("The quote must match the exact non-empty file byte length.");
  }
  if (quote.paymentToken !== paymentToken || quote.paymentNetwork !== paymentNetwork) {
    reasons.push("The payment token and network do not match the requested crypto payment route.");
  }
  if (typeof quote.amount !== "string" || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(quote.amount)) {
    reasons.push("The live quote amount is missing or invalid.");
  }
  if (!["USDC", "SOL", "ARIO", "AR", "ETH", "POL"].includes(quote.currency)) {
    reasons.push("The provider quote currency is missing or unsupported.");
  }
  if (quote.currency !== paymentToken) {
    reasons.push("The quote amount currency must match the explicitly selected payment token.");
  }
  for (const field of ["storage", "perItem", "infrastructure"]) {
    if (typeof quote.feeComponents?.[field] !== "string"
      || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(quote.feeComponents[field])) {
      reasons.push("The live quote is missing its " + field + " fee component.");
    }
  }
  const quotedAt = Date.parse(quote.quotedAt ?? "");
  const expiresAt = Date.parse(quote.expiresAt ?? "");
  if (!Number.isFinite(quotedAt)) reasons.push("The quote timestamp is missing.");
  if (!Number.isFinite(expiresAt)) reasons.push("The quote expiry is missing.");
  const current = now instanceof Date ? now.getTime() : new Date(now).getTime();
  if (!Number.isFinite(current)) reasons.push("The quote validation time is invalid.");
  if (Number.isFinite(quotedAt) && quotedAt > current + 60000) {
    reasons.push("The provider quote timestamp is in the future.");
  }
  if (Number.isFinite(quotedAt) && Number.isFinite(expiresAt) && expiresAt <= quotedAt) {
    reasons.push("The provider quote expiry must be later than its quote timestamp.");
  }
  if (Number.isFinite(expiresAt) && expiresAt <= current) {
    reasons.push("The live provider quote has expired.");
  }
  const allowance = quote.freeAllowance;
  const allowanceCheckedAt = Date.parse(allowance?.checkedAt ?? "");
  if (!allowance || typeof allowance !== "object" || Array.isArray(allowance)
    || !Number.isFinite(allowanceCheckedAt)) {
    reasons.push("The wallet and deployment/network free-upload allowances have not both been checked.");
  } else {
    const walletRemaining = allowance.walletRemainingBytes;
    const networkRemaining = allowance.networkRemainingBytes;
    const perItemLimit = allowance.perItemLimitBytes;
    const unlimitedOrEnough = (remaining) => remaining === null
      || (Number.isSafeInteger(remaining) && remaining >= expectedBytes);
    const validRemaining = (remaining) => remaining === null
      || (Number.isSafeInteger(remaining) && remaining >= 0);
    const canUseFreeAllowance = Number.isSafeInteger(perItemLimit) && perItemLimit > 0
      && expectedBytes <= perItemLimit
      && unlimitedOrEnough(walletRemaining)
      && unlimitedOrEnough(networkRemaining);
    const expectedFreeBytes = canUseFreeAllowance ? expectedBytes : 0;
    const appliedBytes = quote.freeAllowanceAppliedBytes;
    const billableBytes = quote.billableBytes;
    const allowanceIsFresh = Number.isFinite(quotedAt)
      && allowanceCheckedAt >= quotedAt - 60000
      && allowanceCheckedAt <= quotedAt + 60000
      && allowanceCheckedAt <= current + 60000;
    if (!allowanceIsFresh
      || !validRemaining(walletRemaining) || !validRemaining(networkRemaining)
      || !Number.isSafeInteger(perItemLimit) || perItemLimit <= 0
      || !Number.isSafeInteger(appliedBytes) || appliedBytes !== expectedFreeBytes
      || !Number.isSafeInteger(billableBytes) || billableBytes !== expectedBytes - expectedFreeBytes) {
      reasons.push("The live provider quote must reconcile a fresh allowance check, exact file bytes, per-item limit, wallet allowance, network allowance, free bytes and billable bytes.");
    }
  }
  if (typeof quote.providerQuoteId !== "string" || !quote.providerQuoteId.trim()) {
    reasons.push("The provider quote reference is missing.");
  }
  return {
    complete: reasons.length === 0,
    reasons,
    status: reasons.length === 0 ? "valid-live-provider-quote" : "requote-required",
    exactCustomerQuote: false,
    note: "A valid provider quote only establishes storage-provider cost. The AstroCrown service cost, shared-cost allocation, markup and final crypto conversion remain separate."
  };
}

/**
 * Internal viability check for an AstroCrown fixed service price.
 *
 * This function never calculates or changes the customer price. It checks
 * whether an already-approved fixed price can cover delivery using the most
 * expensive qualified, compatible supplier that accepts cryptocurrency,
 * plus measured internal delivery and allocated shared operating costs.
 * All inputs must already be normalized to USD using trusted accounting data.
 * Supplier costs and this result are internal and must not be rendered as
 * customer-facing line items.
 */
export function assessFixedServicePriceCoverage({
  fixedServicePriceUsd,
  qualifiedProviders = [],
  internalDeliveryCostUsd,
  allocatedSharedCostUsd = "0"
} = {}) {
  for (const [label, value] of [
    ["Fixed AstroCrown service price", fixedServicePriceUsd],
    ["Internal delivery cost", internalDeliveryCostUsd],
    ["Allocated shared operating cost", allocatedSharedCostUsd]
  ]) {
    if (typeof value !== "string") {
      return { complete:false, status:"cost-data-pending", reason:label + " is missing." };
    }
  }
  if (!Array.isArray(qualifiedProviders)) {
    return { complete:false, status:"provider-list-invalid", reason:"A qualified supplier list is required." };
  }

  const eligible = qualifiedProviders.filter((provider) => provider
    && provider.qualified === true
    && provider.compatible === true
    && provider.acceptsCrypto === true);
  if (eligible.length === 0) {
    return {
      complete:false,
      status:"no-qualified-crypto-provider",
      reason:"No compatible, qualified supplier with cryptocurrency payment has been confirmed."
    };
  }

  const candidates = [];
  try {
    for (const provider of eligible) {
      if (typeof provider.id !== "string" || !provider.id.trim()
        || typeof provider.serviceCostUsd !== "string") {
        return {
          complete:false,
          status:"provider-cost-pending",
          reason:"Every qualified crypto-accepting supplier needs an identified, current service cost."
        };
      }
      candidates.push({ id:provider.id, cost:decimalToUnits(provider.serviceCostUsd) });
    }
    if (new Set(candidates.map((provider) => provider.id)).size !== candidates.length) {
      return { complete:false, status:"provider-list-invalid", reason:"Qualified supplier identifiers must be unique." };
    }
    const fixedPrice = decimalToUnits(fixedServicePriceUsd);
    const internalCost = decimalToUnits(internalDeliveryCostUsd);
    const sharedCost = decimalToUnits(allocatedSharedCostUsd);
    const mostExpensive = candidates.reduce((highest, candidate) =>
      candidate.cost > highest.cost ? candidate : highest);
    const totalCost = mostExpensive.cost + internalCost + sharedCost;
    const difference = fixedPrice - totalCost;
    const covers = difference >= 0n;
    return {
      complete:true,
      status:covers ? "covers-qualified-worst-case" : "fixed-price-shortfall",
      currency:"USD",
      fixedServicePriceUsd:unitsToDecimal(fixedPrice),
      worstCaseProviderId:mostExpensive.id,
      worstCaseProviderCostUsd:unitsToDecimal(mostExpensive.cost),
      qualifiedCryptoProviderCount:candidates.length,
      internalDeliveryCostUsd:unitsToDecimal(internalCost),
      allocatedSharedCostUsd:unitsToDecimal(sharedCost),
      totalWorstCaseFulfillmentCostUsd:unitsToDecimal(totalCost),
      coversWorstCaseCosts:covers,
      headroomUsd:covers ? unitsToDecimal(difference) : null,
      shortfallUsd:covers ? null : unitsToDecimal(-difference),
      note:"Internal viability assessment only. The fixed AstroCrown service price is unchanged; supplier costs are not passed through as customer line items."
    };
  } catch (error) {
    return {
      complete:false,
      status:"invalid-cost-data",
      reason:error instanceof Error ? error.message : "Supplier or service-cost data is invalid."
    };
  }
}

function isValidCatalogueDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function getProviderSourceReviewState(featureId, catalogueDay) {
  const sourceIds = [...new Set(PROVIDER_COST_CATALOGUE
    .filter((provider) => provider.featureId === featureId)
    .flatMap((provider) => provider.sourceIds ?? []))];
  if (sourceIds.length === 0) return { status: "not-applicable", details: [] };

  const details = [];
  for (const sourceId of sourceIds) {
    const source = PROVIDER_COST_SOURCES.find((item) => item.id === sourceId);
    if (!source) {
      details.push(sourceId + ": source record is missing");
      continue;
    }
    if (!isValidCatalogueDate(source.verifiedAt)
      || !isValidCatalogueDate(source.reviewBy)
      || source.reviewBy < source.verifiedAt) {
      details.push(source.title + ": verification/review date is missing or invalid");
      continue;
    }
    if (source.verifiedAt > catalogueDay) {
      details.push(source.title + ": verification date is later than the catalogue date");
      continue;
    }
    if (catalogueDay > source.reviewBy) {
      details.push(source.title + ": review-by date " + source.reviewBy + " has passed");
    }
  }
  return {
    status: details.length ? "review-required" : "current",
    details
  };
}

export function getProviderCostReadiness({ asOf = new Date() } = {}) {
  const date = asOf instanceof Date ? asOf : new Date(asOf);
  if (!Number.isFinite(date.getTime())) throw new TypeError("A valid catalogue date is required.");
  const day = date.toISOString().slice(0, 10);
  const videoPromotionActive = day <= "2026-12-31";
  const readiness = [
    {
      featureId: "logo-generation",
      providerCandidate: "OpenAI GPT Image 2.6",
      providerRateStatus: "published-metered-rate",
      customerQuoteStatus: "pending",
      reason: "Exact generation usage and a crypto-compatible provider integration are still required. AstroCrown sets a separate fixed customer service price; supplier cost is used only for internal worst-case viability."
    },
    {
      featureId: "animation-generation",
      providerCandidate: "Replicate MiniMax H3 Lite",
      providerRateStatus: videoPromotionActive ? "temporary-promotion" : "refresh-required",
      customerQuoteStatus: "pending",
      reason: videoPromotionActive
        ? "A 50% promotional rate is published only through December 31, 2026; revalidate before any order."
        : "The published promotion has expired. Obtain a new provider quote; do not reuse the promotional rate."
    },
    {
      featureId: "permanent-publication",
      providerCandidate: "ar.io Turbo / Arweave",
      providerRateStatus: "live-provider-quote-required",
      customerQuoteStatus: "pending",
      reason: "Exact file size, free allowance, live byte rate, per-item fee and payment/top-up fee must be checked for each publication."
    },
    {
      featureId: "token-continuity",
      providerCandidate: "Cloudflare R2 + Workers",
      providerRateStatus: "published-rate-account-usage-required",
      customerQuoteStatus: "pending",
      reason: "R2 usage is shared account-wide; exact incremental cost requires account usage, free-tier remainder and account plan start date. Workers Paid is not automatically required."
    },
    {
      featureId: "logo-hosting",
      providerCandidate: "Cloudflare R2 plus a crypto-accepting domain registrar (qualification pending)",
      providerRateStatus: "crypto-provider-and-registrar-qualification-required",
      customerQuoteStatus: "pending",
      reason: "A compatible hosting provider and registrar must accept cryptocurrency and support the required automated operations. Domain availability, registration and renewal paths are not integrated."
    },
    {
      featureId: "token-generation",
      providerCandidate: null,
      providerRateStatus: "fixed-service-price-not-configured",
      customerQuoteStatus: "pending",
      reason: "AstroCrown's fixed customer service price must be approved separately. Internal costing checks the highest-cost qualified crypto-accepting supplier plus delivery and shared operating costs; it does not calculate a provider pass-through price."
    },
    {
      featureId: "external-registration",
      providerCandidate: null,
      providerRateStatus: "provider-not-selected",
      customerQuoteStatus: "unavailable",
      reason: "No specific directory/registry and current submission fee have been qualified."
    },
    {
      featureId: "liquidity-integration",
      providerCandidate: null,
      providerRateStatus: "venue-not-selected",
      customerQuoteStatus: "unavailable",
      reason: "No DEX/venue has been qualified; liquidity capital and protocol/network costs remain separate."
    }
  ];

  return readiness.map((row) => {
    const sourceReview = getProviderSourceReviewState(row.featureId, day);
    if (sourceReview.status !== "review-required") {
      return { ...row, sourceReviewStatus: sourceReview.status, sourceReviewDetails: [] };
    }
    const details = sourceReview.details.join("; ");
    return {
      ...row,
      providerRateStatus: row.providerRateStatus === "refresh-required"
        ? row.providerRateStatus
        : "source-review-required",
      sourceReviewStatus: "review-required",
      sourceReviewDetails: sourceReview.details,
      reason: "Supporting source review is required before relying on published rates: "
        + details + ". " + row.reason
    };
  });
}

export function getProviderCostCatalogueSummary({ asOf = new Date() } = {}) {
  return {
    asOf: asOf instanceof Date ? asOf.toISOString() : new Date(asOf).toISOString(),
    sources: PROVIDER_COST_SOURCES,
    providers: PROVIDER_COST_CATALOGUE,
    internalRequirements: INTERNAL_COST_REQUIREMENTS,
    readiness: getProviderCostReadiness({ asOf }),
    customerPriceBookConfigured: false,
    checkoutAvailable: false,
    paymentsAvailable: false,
    fxSourceConfigured: false,
    note: "Provider rates and supplier choices are internal delivery-cost evidence only. AstroCrown independently sets fixed customer service prices and checks them against the most expensive qualified compatible crypto-accepting supplier plus internal delivery and shared operating costs. Supplier costs are never customer line items. The fixed service price book remains unconfigured; checkout and payments are unavailable."
  };
}
