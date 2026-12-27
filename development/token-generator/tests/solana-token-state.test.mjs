import assert from "node:assert/strict";
import test from "node:test";
import { unwrapSolanaOption } from "../solana-token-state.mjs";

test("unwraps tagged Some and None values from Kit account decoders", () => {
  assert.equal(unwrapSolanaOption({ __option: "Some", value: "11111111111111111111111111111111" }), "11111111111111111111111111111111");
  assert.equal(unwrapSolanaOption({ __option: "None" }), null);
  assert.equal(unwrapSolanaOption(null), null);
  assert.equal(unwrapSolanaOption("11111111111111111111111111111111"), "11111111111111111111111111111111");
});

test("rejects malformed tagged optional authority values", () => {
  assert.throws(() => unwrapSolanaOption({ __option: "Some", value: null }), /invalid Option representation/);
  assert.throws(() => unwrapSolanaOption({ __option: "Unknown", value: "address" }), /invalid Option representation/);
  assert.throws(() => unwrapSolanaOption(42), /invalid Option representation/);
});
