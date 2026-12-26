import assert from "node:assert/strict";
import test from "node:test";
import {
  MEDIA_PROVIDER_CANDIDATES,MEDIA_PROVIDER_REVIEWED_AT,
  getMediaProviderCandidates,getQualifiedMediaProviders,selectQualifiedMediaProvider
} from "../media-provider-qualification.mjs";

test("media suppliers are candidates, not silently enabled providers",()=>{
  assert.equal(MEDIA_PROVIDER_REVIEWED_AT,"2026-12-26");
  assert.deepEqual(MEDIA_PROVIDER_CANDIDATES.map((p)=>[p.id,p.evaluationRole,p.qualificationStatus]),[
    ["blockrun","preferred-evaluation-candidate","research-candidate"],
    ["agent402","alternative-evaluation-candidate","research-candidate"]
  ]);
  assert.equal(getQualifiedMediaProviders({featureId:"logo-generation"}).length,0);
  assert.equal(selectQualifiedMediaProvider({featureId:"logo-generation"}),null);
});

test("preferred and alternative candidates offer crypto-pay-per-call media paths",()=>{
  const candidates=getMediaProviderCandidates({featureId:"logo-generation"});
  assert.equal(candidates.length,2);
  assert.equal(candidates[0].paymentProtocol,"x402-v2");
  assert.equal(candidates[0].paymentAsset,"USDC");
  assert.equal(candidates[0].featureNetworks["logo-generation"].includes("solana-mainnet"),true);
  assert.equal(candidates[0].exactEndpoint402CheckRequired,true);
  assert.equal(candidates[0].capabilities.dynamic402Pricing,true);
  assert.equal(candidates[1].paymentProtocol,"x402-or-mpp");
  assert.equal(candidates[1].paymentAsset,"USDC");
  assert.equal(candidates[1].exactEndpoint402CheckRequired,true);
});

test("candidate filters preserve service-specific capability boundaries",()=>{
  assert.deepEqual(getMediaProviderCandidates({featureId:"animation-generation"}).map((p)=>p.id),["blockrun","agent402"]);
  assert.deepEqual(getMediaProviderCandidates({featureId:"logo-hosting"}),[]);
  assert.deepEqual(getMediaProviderCandidates({featureId:"logo-generation",networkId:"solana-mainnet"}).map((p)=>p.id),["blockrun","agent402"]);
});

test("Agent402 async failure and recovery guarantees remain unqualified",()=>{
  const alternative=MEDIA_PROVIDER_CANDIDATES.find((provider)=>provider.id==="agent402");
  assert.equal(alternative.capabilities.failedHttpCallCharged,false);
  assert.equal(alternative.capabilities.asyncJobFailureChargeBehavior,"not-verified");
  assert.equal(alternative.capabilities.idempotentJobRecovery,false);
  assert.equal(alternative.capabilities.resellOrEmbedDocumented,false);
});

test("BlockRun video remains Base-only until a Solana video challenge is verified",()=>{
  assert.deepEqual(
    getMediaProviderCandidates({featureId:"animation-generation",networkId:"solana-mainnet"}).map((p)=>p.id),
    ["agent402"]
  );
  assert.deepEqual(
    getMediaProviderCandidates({featureId:"animation-generation",networkId:"base-mainnet"}).map((p)=>p.id),
    ["blockrun","agent402"]
  );
});

test("only explicitly qualified suppliers with documented embedding permission can be selected",()=>{
  const candidate=MEDIA_PROVIDER_CANDIDATES[0];
  assert.equal(candidate.qualificationStatus,"research-candidate");
  assert.equal(candidate.capabilities.resellOrEmbedDocumented,true);
  assert.equal(selectQualifiedMediaProvider({featureId:"logo-generation"}),null);
});

test("provider definitions do not hard-code prices or payment credentials",()=>{
  const serialized=JSON.stringify(MEDIA_PROVIDER_CANDIDATES);
  assert.doesNotMatch(serialized,/"(price|amount|privateKey|secret|apiKey|walletSeed)"\s*:/i);
  assert.match(serialized,/dynamic402Pricing/);
  assert.match(serialized,/exactEndpoint402CheckRequired/);
});
