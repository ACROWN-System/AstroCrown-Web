/**
 * Crypto-pay-per-request supplier candidates for Token Studio image/video work.
 *
 * Internal qualification registry only: no endpoint is enabled, no wallet is
 * used, no price is hard-coded and no supplier is marked production-qualified.
 * Network names in this module are internal candidate labels, not CAIP-2 IDs.
 * The exact x402 challenge must be checked for each endpoint at request time.
 */
export const MEDIA_PROVIDER_REVIEWED_AT = "2026-12-26";

export const MEDIA_PROVIDER_CANDIDATES = Object.freeze([
  Object.freeze({
    id:"blockrun", displayName:"BlockRun", evaluationPriority:1,
    evaluationRole:"preferred-evaluation-candidate", qualificationStatus:"research-candidate",
    paymentProtocol:"x402-v2", paymentAsset:"USDC",
    candidatePaymentNetworks:Object.freeze(["solana-mainnet","base-mainnet"]),
    featureNetworks:Object.freeze({
      "logo-generation":Object.freeze(["solana-mainnet","base-mainnet"]),
      "animation-generation":Object.freeze(["base-mainnet"])
    }),
    exactEndpoint402CheckRequired:true,
    baseUrls:Object.freeze({solana:"https://sol.blockrun.ai/api/v1",base:"https://blockrun.ai/api/v1"}),
    features:Object.freeze(["logo-generation","animation-generation"]),
    capabilities:Object.freeze({
      imageGeneration:true,imageEditing:true,videoGeneration:true,
      imageOutput:Object.freeze(["provider-hosted-url"]),videoOutput:Object.freeze(["provider-hosted-url"]),
      imageFailureSettles:false,videoFailureSettles:false,failedOrStalledImageJobCharged:false,
      idempotentJobRecovery:true,dynamic402Pricing:true,resellOrEmbedDocumented:true,
      mediaSpecificAutomaticFailoverQualified:false
    }),
    qualificationGates:Object.freeze([
      "Confirm written commercial terms for AstroCrown white-label service and customer resale.",
      "Run the exact image, edit and video endpoint 402 challenge on the selected settlement network.",
      "Approve representative logo samples for transparency, dimensions, composition, legibility and wallet metadata compatibility.",
      "Qualify model identifiers and any provider-level fallback so model or quality changes are never silent.",
      "Verify job recovery, settlement receipt and no-charge failure behavior for every enabled media endpoint.",
      "Review data retention, upstream model terms, intellectual-property terms and content-policy handling.",
      "Measure current call prices from live 402 responses and assess the fixed AstroCrown service price against worst-case supported usage."
    ]),
    sourceUrls:Object.freeze([
      "https://blockrun.ai/platforms","https://blockrun.ai/docs/x402/endpoints",
      "https://blockrun.ai/docs/api-reference/image-generation",
      "https://blockrun.ai/docs/api-reference/video-generation","https://blockrun.ai/x402/solana"
    ]),
    internalNote:"The embedded-platform page explicitly describes white-label use and resale with a margin. Image endpoints are documented on the Base and Solana gateways. The reviewed direct video API reference currently documents Base USDC only, so video is limited to base-mainnet pending verification of a Solana 402 challenge. Image and video docs describe settle-on-success and idempotent job recovery; qualify each endpoint separately."
  }),
  Object.freeze({
    id:"agent402",displayName:"Agent402",evaluationPriority:2,
    evaluationRole:"alternative-evaluation-candidate",qualificationStatus:"research-candidate",
    paymentProtocol:"x402-or-mpp",paymentAsset:"USDC",
    candidatePaymentNetworks:Object.freeze([
      "base-mainnet","solana-mainnet","polygon-mainnet","arbitrum-one-mainnet",
      "monad-mainnet","celo-mainnet","arc-mainnet","ink-mainnet","stellar-mainnet","algorand-mainnet"
    ]),
    featureNetworks:Object.freeze({
      "logo-generation":Object.freeze([
        "base-mainnet","solana-mainnet","polygon-mainnet","arbitrum-one-mainnet",
        "monad-mainnet","celo-mainnet","arc-mainnet","ink-mainnet","stellar-mainnet","algorand-mainnet"
      ]),
      "animation-generation":Object.freeze([
        "base-mainnet","solana-mainnet","polygon-mainnet","arbitrum-one-mainnet",
        "monad-mainnet","celo-mainnet","arc-mainnet","ink-mainnet","stellar-mainnet","algorand-mainnet"
      ])
    }),
    exactEndpoint402CheckRequired:true,
    baseUrls:Object.freeze({default:"https://agent402.tools"}),
    features:Object.freeze(["logo-generation","animation-generation"]),
    capabilities:Object.freeze({
      imageGeneration:true,imageEditing:true,videoGeneration:true,
      imageOutput:Object.freeze(["base64-json"]),videoOutput:Object.freeze(["base64-json","async-job"]),
      failedHttpCallCharged:false,asyncJobFailureChargeBehavior:"not-verified",
      idempotentJobRecovery:false,dynamic402Pricing:true,resellOrEmbedDocumented:false,
      mediaSpecificAutomaticFailoverQualified:false
    }),
    qualificationGates:Object.freeze([
      "Confirm commercial white-label and resale permissions for AstroCrown.",
      "Check the exact 402 challenge for each selected endpoint and verify USDC on AstroCrown's chosen network.",
      "Qualify image/video sample quality and exact output schema against the same acceptance criteria as the preferred supplier.",
      "Verify async job idempotency, lost-response recovery and settlement/refund behavior under fault injection.",
      "Review privacy, upstream model terms, intellectual-property terms and content-policy handling.",
      "Measure live endpoint price, output limits, dimensions, video duration and concurrency before considering it a substitute."
    ]),
    sourceUrls:Object.freeze([
      "https://agent402.tools/pricing","https://agent402.tools/images-and-video",
      "https://agent402.tools/terms","https://agent402.tools/docs/Image-Gen"
    ]),
    internalNote:"The public catalogue advertises per-call USDC x402/MPP and image/edit/video endpoints, including free async polling. The exact network and asset must be confirmed from the 402 challenge for each resource. Public documentation does not yet establish AstroCrown resale rights or equivalent media quality."
  })
]);

export function getMediaProviderCandidates({featureId,networkId}={}) {
  return MEDIA_PROVIDER_CANDIDATES
    .filter((provider)=>(!featureId||provider.features.includes(featureId))
      &&(!networkId||(provider.featureNetworks?.[featureId]??provider.candidatePaymentNetworks).includes(networkId)))
    .sort((a,b)=>a.evaluationPriority-b.evaluationPriority);
}

/** Research candidates never become the default simply because they rank first. */
export function getQualifiedMediaProviders({featureId,networkId}={}) {
  return getMediaProviderCandidates({featureId,networkId})
    .filter((provider)=>provider.qualificationStatus==="qualified"
      &&provider.capabilities.resellOrEmbedDocumented===true);
}

export function selectQualifiedMediaProvider({featureId,networkId}={}) {
  return getQualifiedMediaProviders({featureId,networkId})[0]??null;
}
