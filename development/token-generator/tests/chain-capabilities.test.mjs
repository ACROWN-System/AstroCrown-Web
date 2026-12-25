import assert from "node:assert/strict";
import test from "node:test";
import { CHAIN_ADAPTERS, getCandidateChains, getChainAdapter, getNetworkId, getSelectableChains, OPERATING_MODES } from "../chain-capabilities.mjs";

test("Mainnet is the primary first-listed operating mode", () => {
  assert.equal(OPERATING_MODES[0].id,"mainnet");
  assert.deepEqual(OPERATING_MODES.map((item) => item.id),["mainnet","testnet","devnet"]);
});

test("only the implemented Solana configuration preview is selectable", () => {
  assert.deepEqual(getSelectableChains().map((item) => item.id),["solana"]);
  assert.ok(getCandidateChains().some((item) => item.id === "ethereum"));
  assert.ok(getCandidateChains().some((item) => item.id === "tron"));
});

test("Solana network IDs change with mode without creating a connection", () => {
  assert.equal(getNetworkId("solana","mainnet"),"solana-mainnet-beta");
  assert.equal(getNetworkId("solana","testnet"),"solana-testnet");
  assert.equal(getNetworkId("solana","devnet"),"solana-devnet");
});

test("unqualified chains and invalid modes cannot resolve to an active network", () => {
  assert.equal(getNetworkId("ethereum","mainnet"),null);
  assert.equal(getNetworkId("tron","testnet"),null);
  assert.equal(getNetworkId("bitcoin","devnet"),null);
  assert.equal(getNetworkId("solana","production"),null);
  assert.equal(getChainAdapter("unknown"),null);
  assert.ok(CHAIN_ADAPTERS.every((item) => item.id && item.status));
});
