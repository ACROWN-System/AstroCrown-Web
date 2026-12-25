import assert from "node:assert/strict";
import test from "node:test";
import { buildFeatureQuote, formatAssetAmount, parseAssetAmount } from "../pricing.mjs";

const baseBook = {
  "token-generation": { amount:"3.25", currency:"USDT", decimals:6, cadence:"once", quoteType:"fixed", source:"test fixture", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" },
  "network-gas": { amount:"0.0012", currency:"SOL", decimals:9, cadence:"once", quoteType:"estimate", source:"test fixture", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" }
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

test("required prices must be present; missing amounts are never treated as zero", () => {
  const quote = buildFeatureQuote({ priceBook:{} });
  assert.equal(quote.complete,false);
  assert.deepEqual(quote.missing.map((item) => item.id),["token-generation","network-gas"]);
  assert.equal(quote.totals.length,0);
});

test("optional services are excluded unless explicitly selected", () => {
  const quote = buildFeatureQuote({ priceBook:baseBook });
  assert.equal(quote.complete,true);
  assert.deepEqual(quote.totals.map((item) => [item.cadence,item.currency,item.amount]),[
    ["once","USDT","3.25"],
    ["once","SOL","0.0012"]
  ]);
  assert.equal(quote.rows.find((item) => item.id === "logo-generation").selected,false);
});

test("selecting an optional feature adds its exact incremental price", () => {
  const priceBook = {
    ...baseBook,
    "logo-generation": { amount:"2.5", currency:"USDT", decimals:6, cadence:"once", quoteType:"fixed", source:"test fixture", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" }
  };
  const quote = buildFeatureQuote({ priceBook, optionalSelections:{ "logo-generation":true } });
  assert.equal(quote.complete,true);
  assert.equal(quote.totals.find((item) => item.currency === "USDT").amount,"5.75");
});

test("annual managed service is separated from one-time charges", () => {
  const priceBook = {
    ...baseBook,
    "token-continuity": { amount:"8", currency:"USDT", decimals:6, cadence:"annual", quoteType:"estimate", source:"test fixture", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" }
  };
  const quote = buildFeatureQuote({ priceBook, optionalSelections:{ "token-continuity":true } });
  assert.deepEqual(quote.totals.map((item) => [item.cadence,item.currency,item.amount]),[
    ["once","USDT","3.25"],
    ["once","SOL","0.0012"],
    ["annual","USDT","8"]
  ]);
});

test("trusted mandatory infrastructure items are added even without user selection", () => {
  const priceBook = {
    ...baseBook,
    "shared-infrastructure": { amount:"4", currency:"USDT", decimals:6, cadence:"once", quoteType:"fixed", source:"test fixture", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" }
  };
  const quote = buildFeatureQuote({ priceBook, mandatoryFeatures:["shared-infrastructure"] });
  assert.equal(quote.rows.find((item) => item.id === "shared-infrastructure").selected,true);
  assert.equal(quote.totals.find((item) => item.currency === "USDT").amount,"7.25");
});

test("does not combine different currencies into a fictitious grand total", () => {
  const quote = buildFeatureQuote({ priceBook:baseBook });
  assert.equal(quote.totals.length,2);
  assert.equal(quote.totals.some((item) => item.currency === "USDT+SOL"),false);
});

test("expired quotes are unavailable and never contribute to totals", () => {
  const priceBook = {
    ...baseBook,
    "token-generation": { ...baseBook["token-generation"], expiresAt:"2000-01-01T00:00:00Z" }
  };
  const quote = buildFeatureQuote({ priceBook });
  assert.equal(quote.complete,false);
  assert.equal(quote.totals.some((item) => item.currency === "USDT"),false);
  assert.match(quote.missing.find((item) => item.id === "token-generation").reason,/expired/i);
});

test("quote provenance and expiry are mandatory", () => {
  const priceBook = {
    ...baseBook,
    "token-generation": { ...baseBook["token-generation"], source:"", expiresAt:undefined }
  };
  const quote = buildFeatureQuote({ priceBook });
  assert.equal(quote.complete,false);
  assert.match(quote.missing.find((item) => item.id === "token-generation").reason,/source/i);
});

test("requires consistent precision for quotes in one currency", () => {
  const priceBook = {
    ...baseBook,
    "logo-generation": { amount:"2", currency:"USDT", decimals:8, cadence:"once", quoteType:"fixed", source:"test fixture", quotedAt:"2026-12-25T00:00:00Z", expiresAt:"2099-12-31T00:00:00Z" }
  };
  assert.throws(() => buildFeatureQuote({ priceBook, optionalSelections:{ "logo-generation":true } }),/inconsistent asset precision/);
});
