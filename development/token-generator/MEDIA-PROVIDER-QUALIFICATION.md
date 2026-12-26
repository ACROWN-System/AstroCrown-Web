# Token Studio crypto-pay-per-call media supplier qualification

**Reviewed:** 2026-12-26  
**Scope:** custom logo generation, logo editing and animated token identity.  
**State:** research candidates only. No provider is production-qualified or enabled.

## Commercial contract

AstroCrown sells one fixed-price service to the customer. After the customer's payment is confirmed, NOVA fulfils that service and pays the selected supplier. Supplier charges, provider identities and alternative suppliers are internal fulfillment details, not customer invoice lines.

For each order NOVA purchases one supplier operation. It tries the preferred qualified supplier first. It may try the next qualified supplier only after the first outcome is known to have failed. If the first request or payment result is ambiguous, NOVA reconciles the original job/settlement before any fallback attempt. No dual purchase or simultaneous duplicate generation.

A provider is not a valid fallback merely because it accepts USDC or offers an image/video endpoint. It must pass the same service-specific output, quality, licensing, commercial-use, privacy, payment settlement, job recovery, data handling, availability and price-ceiling gates.

## Preferred evaluation candidate: BlockRun

Official references:
- [For Platforms — embedded AI services and resale](https://blockrun.ai/platforms)
- [x402 endpoint catalogue and live discovery](https://blockrun.ai/docs/x402/endpoints)
- [Image Generation API — payment and job recovery](https://blockrun.ai/docs/api-reference/image-generation)
- [Video Generation API — payment and job recovery](https://blockrun.ai/docs/api-reference/video-generation)
- [Solana x402 gateway](https://blockrun.ai/x402/solana)

The platform page explicitly describes embedding the service under AstroCrown's own product experience and reselling calls with a margin. The default model-gateway path supports per-request USDC settlement and no per-provider signup or subscription. The current gateway documentation identifies:
- `https://sol.blockrun.ai/api/v1` — Solana mainnet USDC SPL.
- `https://blockrun.ai/api/v1` — Base mainnet USDC.

The endpoint catalogue lists image generation, image editing/inpainting and video generation. It states that exact pricing and supported payment details are delivered in the live HTTP 402 response and recommends reading the current response rather than hard-coding prices. The exact 402 challenge must still be checked for every endpoint before use.

**Image operations:** The image reference documents a hybrid sync/async flow. Payment authorization is verified before generation, but settlement occurs only after successful generation and output storage. Upstream failure or a stalled job is marked not charged; repeated polls are idempotent; a lost response can be recovered by polling the original job. Images are mirrored to durable storage before the result is released. These behaviors make it a particularly strong evaluation candidate for logo generation.

**Video operations:** The reviewed direct video API describes async submit-and-poll, settlement only on the first completed poll, no charge when an upstream job fails/times out or is never polled, idempotent repolls and durable output mirroring. However, that direct video API reference currently documents USDC on Base. Do not assume the Solana video gateway is available simply because the general endpoint catalogue lists common routes across gateways. Verify the exact video endpoint's live 402 challenge on Solana before any Solana-settled video integration. Until then, treat Base as the documented network for BlockRun video.

The platform page advertises automatic failover across upstream providers, but paid model fallback can be opt-in and behavior varies by request type. AstroCrown must lock model/quality expectations and must not accept a silent fallback to a materially different model. Provider-internal failover does not replace AstroCrown's independent supplier fallback.

**Candidate status:** preferred evaluation candidate, not production-qualified. No paid sample has been run. Commercial embedding is advertised, but written terms, data handling, upstream model licensing, image output quality and endpoint-specific recovery still require review.

## Alternative evaluation candidate: Agent402

Official references:
- [Pricing and supported crypto rails](https://agent402.tools/pricing)
- [Images and video endpoints](https://agent402.tools/images-and-video)
- [Image generation gateway](https://agent402.tools/docs/Image-Gen)
- [Terms of Service](https://agent402.tools/terms)

Agent402 advertises per-call settlement with USDC over x402/MPP, a multi-chain payment rail, image generation/editing and short video generation. Its public image/video page says generated files are returned in the response as base64, video jobs can be polled without a second charge, and x402 calls ending in HTTP 400 or above are not charged. It lists lower- and higher-fidelity image routes and short video routes with specific duration/resolution limits.

The general pricing page lists multiple supported networks, including Solana and Base, but this does not prove that every image/video route accepts every listed network. Each endpoint's own 402 challenge must identify the actual accepted network, asset, amount, recipient and expiry. The documented public video presets are materially narrower than BlockRun's current model list; do not substitute one for the other unless the service's promised output scope allows it.

The reviewed public documentation does not establish AstroCrown's white-label/resale rights, matching logo quality, idempotent async recovery or all necessary media-specific payment edge cases. The terms also disclaim a general availability or error-free-output guarantee and make upstream model policies applicable.

**Candidate status:** alternative evaluation candidate, not production-qualified. A second-provider failover is not enabled until commercial rights, endpoint challenge, result quality, payment recovery and service equivalence are independently verified.

## Not selected as an automatic fallback

### Metaplex x402

Metaplex documents USDC payment on Solana, but its image payment settles before model execution and an image-generation failure after payment is still charged with no refund. That makes it a poor automatic fallback for AstroCrown's fixed-price service unless different commercial protection is established. It is not included in the current candidate registry.

### Suede AI x402

Suede advertises direct USDC pay-per-call on Base and image/video generation, but the reviewed image interface has narrower output controls. The documentation reviewed for the async video route does not clearly establish the required charge/recovery behavior for every final failed job state. It is not included in the current candidate registry pending clarification and sample testing.

## Qualification checklist before production

1. **Business permission:** written permission or terms clearly supporting AstroCrown's embedded/white-label sale of the service, without misrepresenting the underlying provider.
2. **Exact payment challenge:** endpoint URL, HTTPS origin, method, amount, currency, chain, asset contract/mint, pay-to recipient, scheme, nonce, expiry and maximum accepted amount must be verified against an allowlist.
3. **Customer-first flow:** an AstroCrown customer order must be paid and confirmed before NOVA initiates any provider payment. The provider wallet signer remains server-side and isolated; no secret or payment key is exposed in the browser.
4. **Spend bounds:** the live provider 402 price must fit the internal per-operation limit and the already-approved fixed AstroCrown service price. A price above the limit fails closed; NOVA does not ask the provider to charge extra or make an unapproved second payment.
5. **Idempotency and recovery:** persist an order id, provider job id, payment challenge/receipt reference, request fingerprint and status. On timeout or lost response, query/reconcile the original request before any repeat or supplier fallback. Never create a second paid generation while the first may still be running or settled.
6. **Equivalent backup:** the alternative provider must meet the same minimum resolution, dimensions, transparency/background, file type, prompt/reference behavior, video duration, audio behavior and quality acceptance for that specific service tier.
7. **Rights and provenance:** review model/provider terms, commercial use, output restrictions, intellectual-property claims, content safety and any required attribution.
8. **Privacy and retention:** review prompt, reference-image, generated-output, payment and job metadata retention; do not send unnecessary customer data.
9. **Quality qualification:** run an approved sample suite and blind review covering logos at wallet-icon sizes, legibility, transparent PNG, vector/rasters, color/contrast, distortion, typography and output integrity. Video has a separate motion, consistency, size and format suite.
10. **Receipt reconciliation:** verify successful output, content digest, MIME type, dimensions/duration, on-chain payment receipt, provider result and AstroCrown order status.
11. **Fixed-price coverage:** calculate internal worst-case costs across all qualified compatible crypto suppliers and delivery costs. This does not expose vendor cost or alter the customer-facing price automatically.
12. **Monitoring and removal:** continuously track status, failure rate, settlement behavior, latency and price changes. Suspend an unsafe provider; do not silently lower quality or change models.

## Implementation boundary

The registry in `media-provider-qualification.mjs` records research candidates and applies a fail-closed production selector. Its current output is deliberately empty because neither provider has passed all gates. It does not fetch provider APIs, read wallet secrets, sign payments, generate images, submit videos, charge money, upload files or change the customer price book.

The first integration should be a server-side x402 adapter with injected signer/payment client and mocked transport tests. It must be implemented only after the order-payment boundary exists and the provider/network/asset choices are approved. No private key belongs in browser code. No real paid sample is part of this research-only change.
