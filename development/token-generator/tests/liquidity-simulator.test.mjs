import assert from "node:assert/strict";
import test from "node:test";
import {
  formatBasisPoints,
  formatTokenUnits,
  parseTokenUnits,
  simulateConstantProductSwap
} from "../liquidity-simulator.mjs";

test("converts human token amounts to and from exact base units", () => {
  assert.equal(parseTokenUnits("123.450006", 6), "123450006");
  assert.equal(parseTokenUnits("0.00000001", 8), "1");
  assert.equal(formatTokenUnits("123450006", 6), "123.450006");
  assert.equal(formatTokenUnits("4000000000000000000", 18), "4");
  assert.equal(formatBasisPoints(25), "0.25%");
  assert.equal(formatBasisPoints("100"), "1.00%");
});

test("rejects malformed, negative, scientific and over-precision amounts", () => {
  for (const value of ["", "-1", "+1", "1e6", "1,000", ".5", "1."]) {
    assert.throws(() => parseTokenUnits(value, 6));
  }
  assert.throws(() => parseTokenUnits("1.0000001", 6), /fractional digits/);
  assert.throws(() => parseTokenUnits("1", 19), /0 through 18/);
});

test("simulates an exact-input constant-product swap with fee and slippage separated", () => {
  const quote = simulateConstantProductSwap({
    reserveIn: "100000",
    reserveOut: "200000",
    amountIn: "1000",
    feeBps: 25,
    slippageBps: 100
  });
  assert.equal(quote.inputAfterFeeUnits, "997");
  assert.equal(quote.poolFeeUnits, "3");
  assert.equal(quote.outputAmountUnits, "1974");
  assert.equal(quote.minimumOutputUnits, "1954");
  assert.equal(quote.priceImpactBps, "100");
  assert.equal(quote.inputReserveAfterUnits, "101000");
  assert.equal(quote.outputReserveAfterUnits, "198026");
  assert.equal(quote.constantProductBefore, "20000000000");
  assert.equal(quote.constantProductAfter, "20000626000");
});

test("pool fee remains in the input-side reserve while the output is rounded down", () => {
  const zeroFee = simulateConstantProductSwap({
    reserveIn: "100000",
    reserveOut: "200000",
    amountIn: "1000",
    feeBps: 0,
    slippageBps: 0
  });
  assert.equal(zeroFee.poolFeeUnits, "0");
  assert.equal(zeroFee.inputReserveAfterUnits, "101000");
  assert.equal(zeroFee.outputAmountUnits, "1980");
  assert.equal(zeroFee.minimumOutputUnits, "1980");
  assert.ok(BigInt(zeroFee.constantProductAfter) >= BigInt(zeroFee.constantProductBefore));
});

test("rejects zero reserves, zero inputs and amounts that disappear through fee rounding", () => {
  assert.throws(() => simulateConstantProductSwap({
    reserveIn: "0", reserveOut: "10", amountIn: "1"
  }), /reserves must be greater than zero/);
  assert.throws(() => simulateConstantProductSwap({
    reserveIn: "10", reserveOut: "0", amountIn: "1"
  }), /reserves must be greater than zero/);
  assert.throws(() => simulateConstantProductSwap({
    reserveIn: "10", reserveOut: "10", amountIn: "0"
  }), /input amount must be greater than zero/);
  assert.throws(() => simulateConstantProductSwap({
    reserveIn: "10", reserveOut: "10", amountIn: "1", feeBps: 1
  }), /too small after pool-fee rounding/);
});

test("rejects invalid fee and slippage values rather than clamping them", () => {
  for (const feeBps of [-1, 10_000, 1.5, "250x"]) {
    assert.throws(() => simulateConstantProductSwap({
      reserveIn: "100000", reserveOut: "200000", amountIn: "1000", feeBps
    }));
  }
  for (const slippageBps of [-1, 10_000, 1.5, "25bps"]) {
    assert.throws(() => simulateConstantProductSwap({
      reserveIn: "100000", reserveOut: "200000", amountIn: "1000", slippageBps
    }));
  }
});

test("uses exact BigInt math with reserves larger than JavaScript safe integers", () => {
  const quote = simulateConstantProductSwap({
    reserveIn: "900719925474099312345",
    reserveOut: "1801439850948198624690",
    amountIn: "9007199254740993",
    feeBps: 25,
    slippageBps: 50
  });
  assert.equal(typeof quote.outputAmountUnits, "string");
  assert.equal(BigInt(quote.outputAmountUnits) > 0n, true);
  assert.equal(BigInt(quote.inputReserveAfterUnits), 900728932673354053338n);
});
