import assert from "node:assert/strict";
import test from "node:test";
import {
  PROVIDER_COST_CATALOGUE,
  PROVIDER_COST_SOURCES,
  allocateSharedMonthlyCost,
  calculateCloudflareR2StandardMonthlyCost,
  calculateCloudflareWorkersStandardMonthlyCost,
  assessFixedServicePriceCoverage,
  calculateOpenAiImageCost,
  calculateReplicateH3LiteCost,
  evaluateCloudflareWorkersFreeUsage,
  getProviderCostCatalogueSummary,
  getProviderCostReadiness,
  validateArIoTurboUploadQuote
} from "../provider-cost-catalogue.mjs";

test("provider catalogue is source-backed and distinguishes cost models", () => {
  assert.ok(PROVIDER_COST_SOURCES.length >= 7);
  assert.ok(PROVIDER_COST_SOURCES.every((source) =>
    source.url.startsWith("https://") && source.verifiedAt === "2026-12-26"
  ));
  assert.equal(PROVIDER_COST_CATALOGUE.find((item) => item.id === "openai-gpt-image-2-6").costModel, "token-metered");
  assert.equal(PROVIDER_COST_CATALOGUE.find((item) => item.id === "replicate-minimax-h3-lite").costModel, "per-second");
  assert.equal(PROVIDER_COST_CATALOGUE.find((item) => item.id === "ario-turbo-permanent-publication").costModel, "live-per-upload-quote");
  assert.equal(PROVIDER_COST_CATALOGUE.find((item) => item.id === "cloudflare-r2-standard-mirror").costModel, "shared-account-monthly-metered");
});

test("OpenAI image provider cost uses exact token-metered rates", () => {
  const quote = calculateOpenAiImageCost({
    textInputTokens: 1000,
    imageInputTokens: 2500,
    imageOutputTokens: 824
  });
  assert.equal(quote.complete, true);
  assert.equal(quote.amountUsd, "0.04972");
  assert.equal(quote.components[0].amountUsd, "0.005");
  assert.equal(quote.components[1].amountUsd, "0.02");
  assert.equal(quote.components[2].amountUsd, "0.02472");
  assert.equal(quote.quoteType, "metered-provider-cost");
  assert.equal(quote.currency, "USD");
});

test("OpenAI streamed partial images add 100 output tokens each", () => {
  const quote = calculateOpenAiImageCost({ partialImageCount: 2 });
  assert.equal(quote.imageOutputTokens, "200");
  assert.equal(quote.amountUsd, "0.006");
});

test("OpenAI image cost rejects invalid usage counts", () => {
  assert.throws(() => calculateOpenAiImageCost({ imageOutputTokens: -1 }), /non-negative safe integer/);
  assert.throws(() => calculateOpenAiImageCost({ textInputTokens: 1.5 }), /non-negative safe integer/);
});

test("MiniMax H3 Lite promotional video cost includes output and reference video seconds", () => {
  const quote = calculateReplicateH3LiteCost({
    resolution: "480P",
    outputSeconds: 5,
    referenceVideoSeconds: 3,
    asOf: "2026-12-26T12:00:00Z"
  });
  assert.equal(quote.complete, true);
  assert.equal(quote.amountUsd, "0.1");
  assert.equal(quote.components[0].amountUsd, "0.0625");
  assert.equal(quote.components[1].amountUsd, "0.0375");
  assert.equal(quote.promotionExpires, "2026-12-31");
  assert.equal(quote.outputFormat, "MP4");
});

test("MiniMax H3 Lite promotional rate fails closed after expiry", () => {
  const quote = calculateReplicateH3LiteCost({
    resolution: "768P",
    outputSeconds: 5,
    asOf: "2027-01-01T00:00:00Z"
  });
  assert.equal(quote.complete, false);
  assert.equal(quote.status, "requote-required");
  assert.equal(quote.amountUsd, null);
});

test("MiniMax H3 Lite validates its documented duration and resolution", () => {
  assert.throws(() => calculateReplicateH3LiteCost({ resolution: "1080P", outputSeconds: 5 }), /480P or 768P/);
  assert.throws(() => calculateReplicateH3LiteCost({ resolution: "480P", outputSeconds: 3 }), /4 to 15 seconds/);
});

test("R2 marginal monthly cost applies account-wide free allowances and billing rounding", () => {
  const quote = calculateCloudflareR2StandardMonthlyCost({
    accountUsageBefore: {
      storageGbMonths: "9.6",
      classARequests: "500000",
      classBRequests: "9500000"
    },
    orderUsage: {
      storageGbMonths: "0.8",
      classARequests: "600000",
      classBRequests: "600000"
    },
    subscriptionStartedAt: "2027-01-02",
    usageDate: "2027-01-10"
  });
  assert.equal(quote.complete, true);
  assert.equal(quote.storageRateUsdPerGbMonth, "0.0185");
  assert.equal(quote.billedUnits.storageGbMonth, "1");
  assert.equal(quote.billedUnits.classAOperationsMillion, "1");
  assert.equal(quote.billedUnits.classBOperationsMillion, "1");
  assert.equal(quote.amountUsd, "4.8785");
});

test("R2 incremental calculation requires known account usage and account plan", () => {
  const missingUsage = calculateCloudflareR2StandardMonthlyCost({
    orderUsage: { storageGbMonths: "1", classARequests: "1", classBRequests: "1" },
    subscriptionStartedAt: "2027-01-02",
    usageDate: "2027-01-10"
  });
  assert.equal(missingUsage.complete, false);
  assert.equal(missingUsage.amountUsd, null);

  const missingPlan = calculateCloudflareR2StandardMonthlyCost({
    accountUsageBefore: { storageGbMonths: "0", classARequests: "0", classBRequests: "0" },
    orderUsage: { storageGbMonths: "1", classARequests: "1", classBRequests: "1" },
    usageDate: "2027-01-10"
  });
  assert.equal(missingPlan.complete, false);
  assert.equal(missingPlan.status, "account-plan-required");
});

test("verified R2 usage inside the shared Standard free tier has legitimate zero marginal cost", () => {
  const quote = calculateCloudflareR2StandardMonthlyCost({
    accountUsageBefore: { storageGbMonths: "0", classARequests: "0", classBRequests: "0" },
    orderUsage: { storageGbMonths: "1", classARequests: "100", classBRequests: "1000" },
    subscriptionStartedAt: "2027-01-02",
    usageDate: "2027-01-10"
  });
  assert.equal(quote.complete, true);
  assert.equal(quote.amountUsd, "0");
  assert.deepEqual(quote.billedUnits, {
    storageGbMonth: "0",
    classAOperationsMillion: "0",
    classBOperationsMillion: "0"
  });
});

test("R2 storage rate respects the documented existing/new subscription transition", () => {
  const priorSubscription = {
    accountUsageBefore: { storageGbMonths: "0", classARequests: "0", classBRequests: "0" },
    orderUsage: { storageGbMonths: "1", classARequests: "0", classBRequests: "0" },
    subscriptionStartedAt: "2026-12-30"
  };
  assert.equal(calculateCloudflareR2StandardMonthlyCost({
    ...priorSubscription, usageDate: "2027-02-01"
  }).storageRateUsdPerGbMonth, "0.015");
  assert.equal(calculateCloudflareR2StandardMonthlyCost({
    ...priorSubscription, usageDate: "2027-03-15"
  }).storageRateUsdPerGbMonth, "0.0185");
});

test("Workers Free qualification requires account-level daily requests and invocation CPU", () => {
  const within = evaluateCloudflareWorkersFreeUsage({
    dailyRequests: ["100000", "85000"],
    maximumCpuMillisecondsPerInvocation: 10
  });
  assert.equal(within.eligible, true);
  const over = evaluateCloudflareWorkersFreeUsage({
    dailyRequests: ["100001"],
    maximumCpuMillisecondsPerInvocation: 10
  });
  assert.equal(over.eligible, false);
  assert.equal(evaluateCloudflareWorkersFreeUsage({ dailyRequests: [] }).complete, false);
});

test("Workers Paid monthly calculator separates account minimum and actual overages", () => {
  const quote = calculateCloudflareWorkersStandardMonthlyCost({
    planActivated: true,
    monthlyRequests: "15000000",
    monthlyCpuMilliseconds: "105000000"
  });
  assert.equal(quote.amountUsd, "8");
  assert.deepEqual(quote.components.map((item) => item.amountUsd), ["5", "1.5", "1.5"]);
});

test("Workers Paid cost does not trigger or assume a plan activation", () => {
  const quote = calculateCloudflareWorkersStandardMonthlyCost({
    planActivated: false,
    monthlyRequests: "10000000",
    monthlyCpuMilliseconds: "30000000"
  });
  assert.equal(quote.complete, false);
  assert.equal(quote.amountUsd, null);
});

test("shared recurring costs are allocated exactly with deterministic remainder", () => {
  const allocation = allocateSharedMonthlyCost({
    amountUsd: "10",
    participants: [{ id: "c" }, { id: "a" }, { id: "b" }]
  });
  assert.equal(allocation.totalUsd, "10");
  const byId = Object.fromEntries(allocation.shares.map((share) => [share.id, share.amountUsd]));
  assert.equal(byId.a, "3.33333334");
  assert.equal(byId.b, "3.33333333");
  assert.equal(byId.c, "3.33333333");
  assert.equal(allocation.shares.reduce((sum, share) => sum + BigInt(share.amountUsdBaseUnits), 0n), 1_000_000_000n);
});

test("Turbo permanent publication requires an exact live quote and current free allowance", () => {
  const quote = validateArIoTurboUploadQuote({
    providerId: "ario-turbo",
    bytes: 500000,
    paymentToken: "USDC",
    paymentNetwork: "solana",
    amount: "0.025",
    currency: "USDC",
    feeComponents: { storage: "0.02", perItem: "0.00002", infrastructure: "0.00498" },
    quotedAt: "2026-12-26T10:00:00Z",
    expiresAt: "2026-12-26T10:05:00Z",
    freeAllowance: { checkedAt: "2026-12-26T10:00:00Z", walletRemainingBytes: 1000, networkRemainingBytes: 2000000, perItemLimitBytes: 107520 },
    freeAllowanceAppliedBytes: 0,
    billableBytes: 500000,
    providerQuoteId: "turbo-quote-123"
  }, {
    expectedBytes: 500000,
    now: "2026-12-26T10:01:00Z"
  });
  assert.equal(quote.complete, true);
  assert.equal(quote.status, "valid-live-provider-quote");
  assert.equal(quote.exactCustomerQuote, false);
});

test("Turbo free tier requires the per-item limit and both wallet and network allowances", () => {
  const quote = {
    providerId: "ario-turbo",
    bytes: 100000,
    paymentToken: "USDC",
    paymentNetwork: "solana",
    amount: "0",
    currency: "USDC",
    feeComponents: { storage: "0", perItem: "0", infrastructure: "0" },
    quotedAt: "2026-12-26T10:00:00Z",
    expiresAt: "2026-12-26T10:05:00Z",
    freeAllowance: {
      checkedAt: "2026-12-26T10:00:00Z",
      walletRemainingBytes: 500000,
      networkRemainingBytes: 250000,
      perItemLimitBytes: 107520
    },
    freeAllowanceAppliedBytes: 100000,
    billableBytes: 0,
    providerQuoteId: "turbo-free-quote"
  };
  assert.equal(validateArIoTurboUploadQuote(quote, {
    expectedBytes: 100000, now: "2026-12-26T10:01:00Z"
  }).complete, true);

  const exhaustedNetwork = {
    ...quote,
    freeAllowance: { ...quote.freeAllowance, networkRemainingBytes: 0 },
    freeAllowanceAppliedBytes: 0,
    billableBytes: 100000
  };
  assert.equal(validateArIoTurboUploadQuote(exhaustedNetwork, {
    expectedBytes: 100000, now: "2026-12-26T10:01:00Z"
  }).complete, true);

  const missingNetworkAllowance = {
    ...quote,
    freeAllowance: { ...quote.freeAllowance, networkRemainingBytes: undefined }
  };
  assert.equal(validateArIoTurboUploadQuote(missingNetworkAllowance, {
    expectedBytes: 100000, now: "2026-12-26T10:01:00Z"
  }).complete, false);
});

test("Turbo quote rejects changed bytes, unsupported payment routes and expired quotes", () => {
  const base = {
    providerId: "ario-turbo",
    bytes: 500000,
    paymentToken: "USDC",
    paymentNetwork: "solana",
    amount: "0.025",
    currency: "USDC",
    feeComponents: { storage: "0.02", perItem: "0.00002", infrastructure: "0.00498" },
    quotedAt: "2026-12-26T10:00:00Z",
    expiresAt: "2026-12-26T10:05:00Z",
    freeAllowance: { checkedAt: "2026-12-26T10:00:00Z", walletRemainingBytes: 1000, networkRemainingBytes: 2000000, perItemLimitBytes: 107520 },
    freeAllowanceAppliedBytes: 0,
    billableBytes: 500000,
    providerQuoteId: "turbo-quote-123"
  };
  assert.equal(validateArIoTurboUploadQuote(base, {
    expectedBytes: 500001, now: "2026-12-26T10:01:00Z"
  }).complete, false);
  assert.equal(validateArIoTurboUploadQuote(base, {
    expectedBytes: 500000, paymentToken: "USDT", now: "2026-12-26T10:01:00Z"
  }).complete, false);
  assert.equal(validateArIoTurboUploadQuote(base, {
    expectedBytes: 500000, now: "2026-12-26T10:06:00Z"
  }).complete, false);
});


test("Turbo quote rejects currency mismatch, missing byte reconciliation and future quote time", () => {
  const base = {
    providerId: "ario-turbo",
    bytes: 500000,
    paymentToken: "USDC",
    paymentNetwork: "solana",
    amount: "0.025",
    currency: "USDC",
    feeComponents: { storage: "0.02", perItem: "0.00002", infrastructure: "0.00498" },
    quotedAt: "2026-12-26T10:00:00Z",
    expiresAt: "2026-12-26T10:05:00Z",
    freeAllowance: { checkedAt: "2026-12-26T10:00:00Z", walletRemainingBytes: 1000, networkRemainingBytes: 2000000, perItemLimitBytes: 107520 },
    freeAllowanceAppliedBytes: 0,
    billableBytes: 500000,
    providerQuoteId: "turbo-quote-123"
  };
  assert.equal(validateArIoTurboUploadQuote({
    ...base,
    currency: "SOL"
  }, { expectedBytes: 500000, now: "2026-12-26T10:01:00Z" }).complete, false);
  assert.equal(validateArIoTurboUploadQuote({
    ...base,
    billableBytes: 498999
  }, { expectedBytes: 500000, now: "2026-12-26T10:01:00Z" }).complete, false);
  assert.equal(validateArIoTurboUploadQuote({
    ...base,
    quotedAt: "2026-12-26T10:02:30Z"
  }, { expectedBytes: 500000, now: "2026-12-26T10:01:00Z" }).complete, false);
});

test("fixed AstroCrown price covers the most expensive qualified crypto-accepting supplier without changing the price", () => {
  const assessment = assessFixedServicePriceCoverage({
    fixedServicePriceUsd: "20",
    qualifiedProviders: [
      { id:"primary", qualified:true, compatible:true, acceptsCrypto:true, serviceCostUsd:"8" },
      { id:"backup", qualified:true, compatible:true, acceptsCrypto:true, serviceCostUsd:"12" },
      { id:"non-crypto", qualified:true, compatible:true, acceptsCrypto:false, serviceCostUsd:"30" },
      { id:"unqualified", qualified:false, compatible:true, acceptsCrypto:true, serviceCostUsd:"50" }
    ],
    internalDeliveryCostUsd: "4",
    allocatedSharedCostUsd: "2"
  });
  assert.equal(assessment.complete, true);
  assert.equal(assessment.status, "covers-qualified-worst-case");
  assert.equal(assessment.worstCaseProviderId, "backup");
  assert.equal(assessment.worstCaseProviderCostUsd, "12");
  assert.equal(assessment.qualifiedCryptoProviderCount, 2);
  assert.equal(assessment.totalWorstCaseFulfillmentCostUsd, "18");
  assert.equal(assessment.coversWorstCaseCosts, true);
  assert.equal(assessment.headroomUsd, "2");
  assert.equal(assessment.fixedServicePriceUsd, "20", "internal costing must not derive or change the customer price");
});

test("fixed AstroCrown price reports a shortfall without inventing a surcharge", () => {
  const assessment = assessFixedServicePriceCoverage({
    fixedServicePriceUsd: "17",
    qualifiedProviders: [
      { id:"primary", qualified:true, compatible:true, acceptsCrypto:true, serviceCostUsd:"8" },
      { id:"backup", qualified:true, compatible:true, acceptsCrypto:true, serviceCostUsd:"12" }
    ],
    internalDeliveryCostUsd: "4",
    allocatedSharedCostUsd: "2"
  });
  assert.equal(assessment.complete, true);
  assert.equal(assessment.coversWorstCaseCosts, false);
  assert.equal(assessment.shortfallUsd, "1");
  assert.equal(assessment.headroomUsd, null);
  assert.equal(assessment.fixedServicePriceUsd, "17");
});

test("fixed-price viability is blocked until a compatible qualified crypto supplier is available", () => {
  const assessment = assessFixedServicePriceCoverage({
    fixedServicePriceUsd: "20",
    qualifiedProviders: [
      { id:"card-only", qualified:true, compatible:true, acceptsCrypto:false, serviceCostUsd:"8" }
    ],
    internalDeliveryCostUsd: "4",
    allocatedSharedCostUsd: "2"
  });
  assert.equal(assessment.complete, false);
  assert.equal(assessment.status, "no-qualified-crypto-provider");
});

test("catalogue readiness expires promotions and enforces source review-by dates", () => {
  const beforeReview = getProviderCostReadiness({ asOf: "2026-12-30T23:59:59Z" });
  const onReviewDeadline = getProviderCostReadiness({ asOf: "2027-01-02T23:59:59Z" });
  const afterReview = getProviderCostReadiness({ asOf: "2027-01-03T00:00:00Z" });
  const beforeLogo = beforeReview.find((item) => item.featureId === "logo-generation");
  const dueLogo = onReviewDeadline.find((item) => item.featureId === "logo-generation");
  const staleLogo = afterReview.find((item) => item.featureId === "logo-generation");
  const expiredAnimation = afterReview.find((item) => item.featureId === "animation-generation");
  const stalePublication = afterReview.find((item) => item.featureId === "permanent-publication");
  const staleContinuity = afterReview.find((item) => item.featureId === "token-continuity");

  assert.equal(beforeLogo.sourceReviewStatus, "current");
  assert.equal(beforeLogo.providerRateStatus, "published-metered-rate");
  assert.equal(dueLogo.sourceReviewStatus, "current", "The inclusive review-by date remains valid for that UTC day.");
  assert.equal(staleLogo.sourceReviewStatus, "review-required");
  assert.equal(staleLogo.providerRateStatus, "source-review-required");
  assert.match(staleLogo.reason, /review-by date 2027-01-02 has passed/);
  assert.equal(expiredAnimation.sourceReviewStatus, "review-required");
  assert.equal(expiredAnimation.providerRateStatus, "refresh-required", "An expired promotion retains its more specific status.");
  assert.equal(stalePublication.providerRateStatus, "source-review-required");
  assert.equal(staleContinuity.providerRateStatus, "source-review-required");
  assert.equal(afterReview.find((item) => item.featureId === "token-generation").sourceReviewStatus, "not-applicable");

  const summary = getProviderCostCatalogueSummary({ asOf: "2026-12-26T12:00:00Z" });
  assert.equal(summary.customerPriceBookConfigured, false);
  assert.equal(summary.checkoutAvailable, false);
  assert.equal(summary.paymentsAvailable, false);
  assert.equal(summary.fxSourceConfigured, false);
});
