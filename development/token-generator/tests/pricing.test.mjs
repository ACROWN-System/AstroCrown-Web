import assert from "node:assert/strict";
import test from "node:test";
import { buildFeatureQuote, FEATURE_LINES, formatAssetAmount, parseAssetAmount } from "../pricing.mjs";

const baseBook = {
  "token-generation": { amount:"3.25", currency:"USDT", decimals:6, cadence:"once", priceKind:"fixed-service", source:"AstroCrown service price book", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" },
  "logo-hosting": { amount:"24", currency:"USDC", decimals:6, cadence:"annual", priceKind:"fixed-service", source:"AstroCrown service price book", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" }
};

test("parses and formats exact asset units without floating point", () => {
  assert.equal(parseAssetAmount("1.234567",6),"1234567");
  assert.equal(formatAssetAmount("1234567",6),"1.234567");
  assert.equal(parseAssetAmount("1",0),"1");
});

test("rejects scientific notation, separators and excess precision", () => {
  assert.throws(() => parseAssetAmount("1e6",6),/decimal amount/);
  assert.throws(() => parseAssetAmount("1,000",6),/decimal amount/);
  assert.throws(() => parseAssetAmount("1.0000001",6),/fractional digits/);
});

test("only AstroCrown fixed service prices are customer quote lines", () => {
  const quote = buildFeatureQuote({
    servicePriceBook:{
      ...baseBook,
      "network-gas": { amount:"0.0012", currency:"SOL", decimals:9, cadence:"once", priceKind:"fixed-service", source:"should not be used", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" },
      "shared-infrastructure": { amount:"4", currency:"USDT", decimals:6, cadence:"once", priceKind:"fixed-service", source:"should not be used", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" }
    }
  });
  assert.equal(quote.complete,true);
  assert.deepEqual(quote.rows.map((item) => item.id),FEATURE_LINES.map((item) => item.id));
  assert.equal(quote.rows.some((item) => item.id === "network-gas"),false);
  assert.equal(quote.rows.some((item) => item.id === "shared-infrastructure"),false);
  assert.deepEqual(quote.totals.map((item) => [item.cadence,item.currency,item.amount]),[
    ["once","USDT","3.25"]
  ]);
});

test("optional services are excluded unless explicitly selected", () => {
  const quote = buildFeatureQuote({ servicePriceBook:baseBook });
  assert.equal(quote.complete,true);
  assert.deepEqual(quote.totals.map((item) => [item.cadence,item.currency,item.amount]),[
    ["once","USDT","3.25"]
  ]);
  assert.equal(quote.rows.find((item) => item.id === "logo-generation").selected,false);
});

test("logo hosting is one annual AstroCrown service price with one domain included", () => {
  const quote = buildFeatureQuote({
    servicePriceBook:baseBook,
    optionalSelections:{ "logo-hosting":true }
  });
  assert.equal(quote.complete,true);
  assert.deepEqual(quote.totals.map((item) => [item.cadence,item.currency,item.amount]),[
    ["once","USDT","3.25"],
    ["annual","USDC","24"]
  ]);
  assert.equal(quote.rows.find((item) => item.id === "logo-hosting").priced,true);
});

test("selecting an optional image feature adds only its fixed AstroCrown service price", () => {
  const priceBook = {
    ...baseBook,
    "logo-generation": { amount:"2.5", currency:"USDT", decimals:6, cadence:"once", priceKind:"fixed-service", source:"AstroCrown service price book", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" }
  };
  const quote = buildFeatureQuote({ servicePriceBook:priceBook, optionalSelections:{ "logo-generation":true } });
  assert.equal(quote.complete,true);
  assert.equal(quote.totals.find((item) => item.currency === "USDT").amount,"5.75");
});

test("annual managed services remain separate from one-time charges", () => {
  const priceBook = {
    ...baseBook,
    "token-continuity": { amount:"8", currency:"USDT", decimals:6, cadence:"annual", priceKind:"fixed-service", source:"AstroCrown service price book", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" }
  };
  const quote = buildFeatureQuote({
    servicePriceBook:priceBook,
    optionalSelections:{ "logo-hosting":true, "token-continuity":true }
  });
  assert.deepEqual(quote.totals.map((item) => [item.cadence,item.currency,item.amount]),[
    ["once","USDT","3.25"],
    ["annual","USDC","24"],
    ["annual","USDT","8"]
  ]);
});

test("different currencies remain separate", () => {
  const quote = buildFeatureQuote({
    servicePriceBook:baseBook,
    optionalSelections:{ "logo-hosting":true }
  });
  assert.equal(quote.totals.length,2);
  assert.deepEqual(quote.totals.map((item) => item.currency),["USDT","USDC"]);
});

test("expired fixed service prices are unavailable and never contribute to totals", () => {
  const servicePriceBook = {
    ...baseBook,
    "token-generation": { ...baseBook["token-generation"], expiresAt:"2000-01-01T00:00:00Z" }
  };
  const quote = buildFeatureQuote({ servicePriceBook });
  assert.equal(quote.complete,false);
  assert.equal(quote.totals.length,0);
  assert.match(quote.missing.find((item) => item.id === "token-generation").reason,/review/i);
});

test("provider estimates and vendor rates cannot be used as customer service prices", () => {
  const quote = buildFeatureQuote({
    servicePriceBook:{
      "token-generation": { amount:"3.25", currency:"USDT", decimals:6, cadence:"once", quoteType:"estimate", source:"provider rate", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" }
    }
  });
  assert.equal(quote.complete,false);
  assert.match(quote.missing[0].reason,/fixed AstroCrown service price/);
});

test("service price provenance and expiry are mandatory", () => {
  const servicePriceBook = {
    ...baseBook,
    "token-generation": { ...baseBook["token-generation"], source:"", expiresAt:undefined }
  };
  const quote = buildFeatureQuote({ servicePriceBook });
  assert.equal(quote.complete,false);
  assert.match(quote.missing.find((item) => item.id === "token-generation").reason,/record/);
});

test("requires consistent precision for prices in one currency", () => {
  const servicePriceBook = {
    ...baseBook,
    "logo-generation": { amount:"2", currency:"USDT", decimals:8, cadence:"once", priceKind:"fixed-service", source:"AstroCrown service price book", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" }
  };
  assert.throws(() => buildFeatureQuote({ servicePriceBook, optionalSelections:{ "logo-generation":true } }),/inconsistent asset precision/);
});
