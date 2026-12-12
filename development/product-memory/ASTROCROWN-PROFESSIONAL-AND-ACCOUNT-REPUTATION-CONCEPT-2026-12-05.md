# AstroCrown Professional Workspace and Account Reputation

**Recorded:** 5 December 2026  
**Status:** Owner-directed product concepts / candidate capabilities; detailed requirements and implementation are deferred  
**Related capabilities:** CAP-0016, CAP-0017  
**Related roadmap work:** RM-0011, RM-0012

This note preserves the product direction discussed on 5 December 2026. It is not an implementation specification, an approved price list, a payment authorization or a change to the immediate homepage, wallet connection and account-creation priorities.

## 1. Product boundaries

AstroCrown Professional is a separate commercial service. It is not part of the Genesis Programme and must not reuse Genesis qualifying payments, multiplier rules, shared purchase allowance, Genesis Member qualification or Genesis purchase entitlements.

Professional subscriptions may have a limited relationship with the wider AstroCrown treasury and Anti-Crash System (ACS), but that does not make Professional a Genesis feature. Professional subscription payments, account entitlements, receipts, expense records and reserve allocations require their own accounting records and verification.

Ordinary AstroCrown account ownership and wallet authentication remain independent of Professional subscription status. Paying for Professional must not transfer account ownership, grant access to client accounts or bypass client authorization.

## 2. Professional workspace experience

The target user includes a broker, advisor or other professional who operates or assists multiple clients' accounts and needs to view different account workspaces side by side on one desktop screen.

The preferred experience is more user-friendly than asking the professional to manually manage unrelated browser windows. An AstroCrown app-like workspace or launchable application experience should be evaluated.

Patterns examined as references:

- cTrader documents multiple Windows application profiles, each with its own authorisation token, settings and trading account context.
- Interactive Brokers describes a central Advisor Portal for managing client relationships and account workflows.
- Interactive Brokers also documents separately configurable trading access for an individual client account.
- Microsoft Edge supports opening a website in a dedicated app window and creating desktop/taskbar shortcuts; Microsoft distinguishes a site installed as an app from a full PWA.

These references are saved in research records SRC-0005 through SRC-0008. They are product-pattern references, not endorsements or a decision to copy another provider's technical, custody or legal model.

### Required product behavior

- Separate desktop windows are the primary requirement for multi-client use. Tabs are useful but do not replace the ability to arrange independent clients side by side.
- Each window must maintain its own account/workspace identity and authenticated context.
- Opening, refreshing, signing in/out or switching the account in one window must not affect another.
- The workspace must show the exact client account, immutable owner wallet, any additional linked wallets, wallet-only connections and the wallet selected for the current operation.
- A professional may use their own AstroCrown identity and access client accounts only through permissions explicitly granted by each client. Those permissions must be scoped, visible, recorded, revocable and enforced server-side.
- A professional must never become the client's account owner or receive the client's primary-wallet secret.
- Wallet extension account/network changes must be detected. Operations fail closed on mismatch rather than silently substituting an address.

### Technology remains undecided

Compare an installable PWA, a browser site-as-app experience and a native desktop application. Evaluate actual wallet-extension compatibility, shared cookies, session isolation, app-instance separation, security, accessibility, maintainability and the $0 development/hosting constraint. Do not assume that opening a new browser window or using sessionStorage alone creates independent authenticated sessions.

## 3. Professional tiers and crypto-only pricing direction

The proposed commercial model has a usable free tier and paid Professional capacity.

- The free tier must offer enough real functionality for a professional to understand and test the service before deciding whether to pay. Exact workspace/window limits are not selected.
- Paid tiers may expand workspace capacity and professional productivity features. Exact tier names, features, prices and limits remain undecided.
- No bank account, credit/debit card or fiat payment processor should be required.
- ACROWN is the preferred, first-priority subscription currency. The required subscription amount is established in ACROWN first.
- USDT is an alternative payment currency with a higher alternative price under an approved pricing methodology. The customer-facing presentation may emphasize the genuine savings from using ACROWN, while detailed public disclosures explain the alternative-price calculation and relevant assumptions.
- The total amount payable in the selected currency must remain visible before confirmation. No undisclosed checkout charge or invented reference price is permitted.
- No subscription payment or payment route is activated by this concept note. The existing $0 development constraint remains in force.

No ACROWN amount, USDT amount, percentage adjustment, exchange reference, quote lifetime, allocation percentage or renewal rule is approved by this note.

## 4. Professional subscription revenue and ACS relationship

Professional subscription accounting is independent from Genesis.

The intended high-level objective is to use subscription receipts to support AstroCrown's operational and administrative requirements and to allow eligible retained value to strengthen ACS reserves and V.

Accounting must distinguish at least:
- gross Professional subscription receipts by asset/network and verified transaction;
- operational and administrative expenditure actually paid;
- value retained and allocated for possible ACS reserve use;
- actual transfers into the separately verified ACS reserve destination;
- the ACS eligibility, valuation and V accounting applied to each reserve asset.

Amounts already spent on operations must not also be represented as retained reserve value. Only value that satisfies the approved ACS reserve and valuation methodology may enter V. The accounting treatment of ACROWN received as subscription payment, the permitted treasury allocations and the reserve-eligibility rules require reconciliation with the current authoritative ACS governance and financial model before implementation.

Professional records must not be mixed with Genesis qualifying-payment or floor-price-purchase ledgers.

## 5. Professional badge

A Professional badge may be displayed with the subscriber's avatar and on their public AstroCrown profile. It should be visually distinct from the Genesis DNA badge and from any account reputation stars.

The badge should accurately describe its meaning: an AstroCrown Professional service status. It must not imply a financial licence, regulatory approval, formal professional qualification, investment performance or independent accreditation.

Unresolved design points include whether badge eligibility applies to the free tier, paid tiers only or a separately defined Professional status; visibility controls; expired/cancelled subscription behavior; and whether historic subscription status is shown privately.

## 6. Account reputation and star rating

AstroCrown may add a star-based reputation system associated with each individual AstroCrown account and displayed with its avatar or public profile.

The rating belongs to the account, not an inferred human identity. Multiple accounts maintain separate reputation histories. Human-operated, AI-operated and other authorized software accounts must be considered without assuming that all accounts represent a single human.

The evidence model has deliberately not been selected. Options to examine include ratings from other accounts after verified interactions, signals derived from verified account activity, or distinct signals shown separately. Do not combine these into a single score until the owner approves a reproducible methodology.

The future design must distinguish insufficient evidence from a low rating and address coordinated manipulation, fake interactions, retaliation, sybil abuse, dispute/appeal, moderation, privacy and correction. Wallet holdings, wealth, subscription spending, ACROWN balance, Genesis membership and financial performance must not automatically increase account reputation.

This concept is intentionally deferred for later refinement. No star calculation or rating UI is authorized.

## 7. Immediate development priority

The current wallet connection and account-creation implementation remains the active work. The new Professional and reputation concepts are preserved for later planning and must not divert resources from completing and qualifying the present wallet/account experience under the existing $0 constraints.

Before implementation of either future capability, follow the AstroCrown Development & Audit Convention: inspect existing code and requirements, record acceptance criteria, compare candidates, run proportionate verification, record evidence and findings, and keep unresolved criteria BLOCKED rather than assuming success.
