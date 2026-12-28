import assert from "node:assert/strict";
import test from "node:test";
import { CHAIN_ADAPTERS, getCandidateChains, getChainAdapter, getNetworkCapability, getNetworkId, getSelectableChains, OPERATING_MODES } from "../chain-capabilities.mjs";

test("Mainnet is the primary first-listed operating mode", () => {
  assert.equal(OPERATING_MODES[0].id,"mainnet");
  assert.deepEqual(OPERATING_MODES.map((item) => item.id),["mainnet","testnet","devnet"]);
});

test("only Solana is selectable and its partial support is accurately identified", () => {
  assert.deepEqual(getSelectableChains().map((item) => item.id),["solana"]);
  assert.equal(getChainAdapter("solana").status,"partial");
  assert.equal(getChainAdapter("solana").statusLabel,"PARTIAL · DEVNET TEST ISSUANCE");
  assert.ok(getCandidateChains().some((item) => item.id === "ethereum"));
  assert.ok(getCandidateChains().some((item) => item.id === "tron"));
});

test("Solana network IDs change with mode without creating a connection", () => {
  assert.equal(getNetworkId("solana","mainnet"),"solana-mainnet-beta");
  assert.equal(getNetworkId("solana","testnet"),"solana-testnet");
  assert.equal(getNetworkId("solana","devnet"),"solana-devnet");
});

test("Solana capabilities are explicit and distinct for each operating mode", () => {
  assert.equal(getNetworkCapability("solana","mainnet"),"read-only-gateway-pending-provider");
  assert.equal(getNetworkCapability("solana","testnet"),"configuration-only");
  assert.equal(getNetworkCapability("solana","devnet"),"gated-classic-spl-issuance-and-additional-mint");
});

test("unqualified chains and invalid modes cannot resolve to an active network", () => {
  assert.equal(getNetworkId("ethereum","mainnet"),null);
  assert.equal(getNetworkId("tron","testnet"),null);
  assert.equal(getNetworkId("bitcoin","devnet"),null);
  assert.equal(getNetworkId("solana","production"),null);
  assert.equal(getNetworkCapability("ethereum","mainnet"),null);
  assert.equal(getNetworkCapability("solana","production"),null);
  assert.equal(getChainAdapter("unknown"),null);
  assert.ok(CHAIN_ADAPTERS.every((item) => item.id && item.status));
});
