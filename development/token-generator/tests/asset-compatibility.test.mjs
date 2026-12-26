import assert from "node:assert/strict";
import test from "node:test";
import {
  ASSET_COMPATIBILITY_SOURCES,
  getAssetFormatCompatibility,
  getMetaplexStandardForDecimals
} from "../asset-compatibility.mjs";

test("the current decimal profile matches the DevNet Metaplex adapter", () => {
  assert.equal(getMetaplexStandardForDecimals(0), "FungibleAsset");
  assert.equal(getMetaplexStandardForDecimals(1), "Fungible");
  assert.equal(getMetaplexStandardForDecimals(9), "Fungible");
  assert.equal(getMetaplexStandardForDecimals(-1), null);
  assert.equal(getMetaplexStandardForDecimals(10), null);
});

test("fractional Fungible tokens expose image formats but never offer animation_url", () => {
  const compatibility = getAssetFormatCompatibility({ decimals: 9 });
  assert.equal(compatibility.status, "documented");
  assert.equal(compatibility.standard, "Fungible");
  assert.equal(compatibility.phantomSurface, "Home");
  assert.deepEqual(compatibility.metadataFields, ["name", "symbol", "description", "image"]);
  assert.deepEqual(compatibility.logo.formats, ["PNG", "JPG", "GIF"]);
  assert.equal(compatibility.animation.available, false);
  assert.deepEqual(compatibility.animation.formats, []);
  assert.match(compatibility.animation.reason, /does not define animation_url/);
});

test("zero-decimal FungibleAsset exposes only the documented common animation formats", () => {
  const compatibility = getAssetFormatCompatibility({ decimals: 0 });
  assert.equal(compatibility.standard, "FungibleAsset");
  assert.equal(compatibility.phantomSurface, "Collectibles");
  assert.ok(compatibility.metadataFields.includes("animation_url"));
  assert.equal(compatibility.animation.available, true);
  assert.deepEqual(compatibility.animation.formats, ["MP4", "MOV"]);
  assert.equal(compatibility.walletVisibilityGuaranteed, false);
});

test("wallet evidence distinguishes documented Phantom support from partial Solflare evidence", () => {
  const compatibility = getAssetFormatCompatibility({ decimals: 0 });
  const phantom = compatibility.platforms.find((item) => item.id === "phantom");
  const solflare = compatibility.platforms.find((item) => item.id === "solflare");
  assert.equal(phantom.status, "documented");
  assert.equal(phantom.animationFieldSupported, true);
  assert.equal(phantom.runtimeTested, false);
  assert.equal(solflare.status, "partial");
  assert.match(solflare.caveat, /NFT-oriented/);
  assert.equal(compatibility.otherWallets, "unverified");
  assert.equal(compatibility.runtimeTested, false);
  assert.ok(ASSET_COMPATIBILITY_SOURCES.length >= 4);
  assert.ok(ASSET_COMPATIBILITY_SOURCES.every((source) => source.url.startsWith("https://")));
});

test("unqualified chains, programs, and invalid decimals fail closed", () => {
  assert.equal(getAssetFormatCompatibility({ chainId: "ethereum", decimals: 18 }).status, "unverified");
  assert.equal(getAssetFormatCompatibility({ tokenProgram: "token-2022", decimals: 9 }).logo.available, false);
  assert.equal(getAssetFormatCompatibility({ decimals: 99 }).animation.available, false);
  assert.equal(getAssetFormatCompatibility({ decimals: 99 }).logo.available, false);
});
