/**
 * Documentation-backed media compatibility for the current Solana token path.
 *
 * This registry filters choices; it does not generate, upload, host, or publish
 * media. Evidence is limited to official protocol and wallet documentation.
 * No wallet UI test or guaranteed wallet visibility is implied.
 */

export const ASSET_COMPATIBILITY_SOURCES = Object.freeze([
  Object.freeze({
    id: "metaplex-token-standard",
    title: "Metaplex Token Standard",
    url: "https://www.metaplex.com/docs/smart-contracts/token-metadata/token-standard",
    scope: "Defines the Fungible and FungibleAsset metadata fields."
  }),
  Object.freeze({
    id: "phantom-fungible-display",
    title: "Phantom — Fungibles",
    url: "https://docs.phantom.com/best-practices/tokens/home-tab-fungibles",
    scope: "Documents the image field used for Fungible token display."
  }),
  Object.freeze({
    id: "phantom-collectible-media",
    title: "Phantom — NFTs and semi-fungibles",
    url: "https://docs.phantom.com/best-practices/tokens/collectibles-nfts-and-semi-fungibles",
    scope: "Documents FungibleAsset placement and animation_url media selection."
  }),
  Object.freeze({
    id: "phantom-supported-media",
    title: "Phantom — Supported media types",
    url: "https://docs.phantom.com/best-practices/tokens/supported-media-types",
    scope: "Documents image, video, and 3D media formats."
  }),
  Object.freeze({
    id: "solflare-uri-schema",
    title: "Solflare — URI JSON Schema",
    url: "https://docs.solflare.com/solflare/technical/our-nft-standard/uri-json-schema",
    scope: "Documents SPL-token metadata URI fields and image/animation file types; wallet examples are NFT-oriented."
  })
]);

const IMAGE_FORMATS = Object.freeze(["PNG", "JPG", "GIF"]);
const ANIMATION_FORMATS = Object.freeze(["MP4", "MOV"]);

const PROFILES = Object.freeze({
  Fungible: Object.freeze({
    fields: Object.freeze(["name", "symbol", "description", "image"]),
    phantomSurface: "Home",
    animationAvailable: false
  }),
  FungibleAsset: Object.freeze({
    fields: Object.freeze(["name", "description", "image", "animation_url", "external_url", "attributes", "properties.files"]),
    phantomSurface: "Collectibles",
    animationAvailable: true
  })
});

function unknownCompatibility(reason) {
  return {
    status: "unverified",
    chainId: null,
    tokenProgram: null,
    metadataProgram: null,
    decimals: null,
    standard: null,
    phantomSurface: null,
    metadataFields: [],
    logo: { available: false, field: "image", formats: [] },
    animation: { available: false, field: "animation_url", formats: [], reason },
    platforms: [],
    otherWallets: "unverified",
    walletVisibilityGuaranteed: false,
    runtimeTested: false,
    reason,
    sources: ASSET_COMPATIBILITY_SOURCES
  };
}

/**
 * The current creation adapter explicitly chooses FungibleAsset at zero
 * decimals and Fungible at one or more decimals.
 */
export function getMetaplexStandardForDecimals(decimals) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 9) return null;
  return decimals === 0 ? "FungibleAsset" : "Fungible";
}

export function getAssetFormatCompatibility({
  chainId = "solana",
  tokenProgram = "classic-spl",
  metadataProgram = "metaplex-token-metadata",
  decimals
} = {}) {
  const standard = getMetaplexStandardForDecimals(decimals);
  if (chainId !== "solana" || tokenProgram !== "classic-spl" || metadataProgram !== "metaplex-token-metadata") {
    return unknownCompatibility("No evidence-backed media profile is registered for this chain, token program, or metadata program.");
  }
  if (!standard) {
    return unknownCompatibility("Enter a valid integer decimals value from 0 to 9 before checking media compatibility.");
  }

  const profile = PROFILES[standard];
  const animationAvailable = profile.animationAvailable;
  return {
    status: "documented",
    chainId,
    tokenProgram,
    metadataProgram,
    decimals,
    standard,
    phantomSurface: profile.phantomSurface,
    metadataFields: [...profile.fields],
    logo: {
      available: profile.fields.includes("image"),
      field: "image",
      formats: [...IMAGE_FORMATS],
      note: "PNG, JPG, and GIF are listed by the platform documentation used in this conservative cross-wallet format set. GIF playback is not guaranteed."
    },
    animation: {
      available: animationAvailable,
      field: "animation_url",
      formats: animationAvailable ? [...ANIMATION_FORMATS] : [],
      reason: animationAvailable
        ? null
        : "The Metaplex Fungible JSON profile does not define animation_url. Changing the file extension cannot add that missing metadata field."
    },
    platforms: [
      {
        id: "phantom",
        name: "Phantom",
        evidenceLevel: "official-documentation",
        status: "documented",
        tokenSurface: profile.phantomSurface,
        logoFormats: [...IMAGE_FORMATS],
        animationFormats: animationAvailable ? [...ANIMATION_FORMATS] : [],
        animationFieldSupported: animationAvailable,
        runtimeTested: false,
        caveat: "Phantom documents the relevant metadata fields and media behavior. Its trust and safety systems can still hide a token or show a warning; documentation does not guarantee visibility or verification."
      },
      {
        id: "solflare",
        name: "Solflare",
        evidenceLevel: "official-documentation",
        status: "partial",
        tokenSurface: "SPL metadata URI behavior documented; this token profile's exact fungible display surface is not verified",
        logoFormats: [...IMAGE_FORMATS],
        animationFormats: animationAvailable ? [...ANIMATION_FORMATS] : [],
        animationFieldSupported: animationAvailable,
        runtimeTested: false,
        caveat: "Solflare documents SPL-token URI metadata and these media fields/formats, but its wallet display guide is NFT-oriented. Exact display of this Fungible/FungibleAsset token profile is not confirmed."
      }
    ],
    otherWallets: "unverified",
    walletVisibilityGuaranteed: false,
    runtimeTested: false,
    reason: standard === "FungibleAsset"
      ? "Zero decimals makes units indivisible. Phantom documents this metadata standard in the Collectibles surface; do not change decimals solely to enable animation."
      : "This is the ordinary Fungible metadata profile. Animation is not offered because animation_url is not part of its documented JSON schema.",
    sources: ASSET_COMPATIBILITY_SOURCES
  };
}
