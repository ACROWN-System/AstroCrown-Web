const BASIS_POINT_DENOMINATOR = 10_000n;
const MAX_SIMULATION_DECIMALS = 18;

function validateDecimals(decimals) {
  if (!Number.isSafeInteger(decimals) || decimals < 0 || decimals > MAX_SIMULATION_DECIMALS) {
    throw new RangeError("Simulation decimals must be an integer from 0 through 18.");
  }
}

function parseUnsignedInteger(value, label) {
  if (typeof value === "bigint") {
    if (value < 0n) throw new RangeError(label + " must not be negative.");
    return value;
  }
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) {
    throw new TypeError(label + " must be an unsigned integer base-unit string.");
  }
  return BigInt(value.trim());
}

function parseBasisPoints(value, label, maximum) {
  const text = typeof value === "number" ? String(value) : value;
  if (typeof text !== "string" || !/^\d+$/.test(text.trim())) {
    throw new TypeError(label + " must be a whole number of basis points.");
  }
  const parsed = Number(text.trim());
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximum) {
    throw new RangeError(label + " must be between 0 and " + maximum + " basis points.");
  }
  return BigInt(parsed);
}

function ceilDivide(numerator, denominator) {
  return (numerator + denominator - 1n) / denominator;
}

/**
 * Parse a human-readable token amount into exact integer base units.
 * Commas, signs, exponents and excess fractional precision are rejected.
 */
export function parseTokenUnits(value, decimals) {
  validateDecimals(decimals);
  if (typeof value !== "string") {
    throw new TypeError("Token amounts must be entered as decimal strings.");
  }
  const normalized = value.trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(normalized);
  if (!match) {
    throw new TypeError("Enter a non-negative decimal amount without commas or scientific notation.");
  }
  const whole = BigInt(match[1]);
  const fraction = match[2] ?? "";
  if (fraction.length > decimals) {
    throw new RangeError("The amount has more fractional digits than the selected token decimals.");
  }
  const scale = 10n ** BigInt(decimals);
  const fractionalUnits = fraction.length
    ? BigInt(fraction.padEnd(decimals, "0"))
    : 0n;
  return (whole * scale + fractionalUnits).toString();
}

/** Format integer base units without converting through floating-point numbers. */
export function formatTokenUnits(value, decimals) {
  validateDecimals(decimals);
  const units = parseUnsignedInteger(value, "Token amount");
  const scale = 10n ** BigInt(decimals);
  const whole = units / scale;
  if (decimals === 0) return whole.toString();
  const fraction = (units % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? whole.toString() + "." + fraction : whole.toString();
}

/** Format basis points as a percentage with exactly two fractional digits. */
export function formatBasisPoints(value) {
  const bps = parseBasisPoints(value, "Percentage", 10_000);
  const whole = bps / 100n;
  const fraction = (bps % 100n).toString().padStart(2, "0");
  return whole.toString() + "." + fraction + "%";
}

/**
 * Simulate an exact-input constant-product swap using only user-supplied
 * virtual reserves. No RPC, wallet, venue, price feed or transaction is used.
 *
 * reserveIn, reserveOut and amountIn are base-unit integer strings.
 * The input-side pool reserve receives the full input; the modeled fee stays
 * in that reserve. The curve price-impact figure excludes the pool fee.
 */
export function simulateConstantProductSwap({
  reserveIn,
  reserveOut,
  amountIn,
  feeBps = 25,
  slippageBps = 100
}) {
  const inputReserve = parseUnsignedInteger(reserveIn, "Input reserve");
  const outputReserve = parseUnsignedInteger(reserveOut, "Output reserve");
  const inputAmount = parseUnsignedInteger(amountIn, "Input amount");
  if (inputReserve === 0n || outputReserve === 0n) {
    throw new RangeError("Both virtual pool reserves must be greater than zero.");
  }
  if (inputAmount === 0n) {
    throw new RangeError("The simulated input amount must be greater than zero.");
  }

  const fee = parseBasisPoints(feeBps, "Pool fee", 9_999);
  const slippage = parseBasisPoints(slippageBps, "Slippage tolerance", 9_999);
  const netInput = inputAmount * (BASIS_POINT_DENOMINATOR - fee) / BASIS_POINT_DENOMINATOR;
  if (netInput === 0n) {
    throw new RangeError("The input amount is too small after pool-fee rounding.");
  }

  const outputAmount = outputReserve * netInput / (inputReserve + netInput);
  if (outputAmount === 0n) {
    throw new RangeError("The simulated output rounds to zero base units; increase the input or reserve precision.");
  }
  if (outputAmount >= outputReserve) {
    throw new RangeError("The simulated trade would exhaust the output reserve.");
  }

  const feeAmount = inputAmount - netInput;
  const priceImpactBps = ceilDivide(
    inputAmount * BASIS_POINT_DENOMINATOR,
    inputReserve + inputAmount
  );
  const minimumOutput = outputAmount
    * (BASIS_POINT_DENOMINATOR - slippage)
    / BASIS_POINT_DENOMINATOR;
  const inputReserveAfter = inputReserve + inputAmount;
  const outputReserveAfter = outputReserve - outputAmount;

  return Object.freeze({
    inputAmountUnits: inputAmount.toString(),
    inputAfterFeeUnits: netInput.toString(),
    poolFeeUnits: feeAmount.toString(),
    outputAmountUnits: outputAmount.toString(),
    minimumOutputUnits: minimumOutput.toString(),
    priceImpactBps: priceImpactBps.toString(),
    feeBps: fee.toString(),
    slippageBps: slippage.toString(),
    inputReserveBeforeUnits: inputReserve.toString(),
    outputReserveBeforeUnits: outputReserve.toString(),
    inputReserveAfterUnits: inputReserveAfter.toString(),
    outputReserveAfterUnits: outputReserveAfter.toString(),
    constantProductBefore: (inputReserve * outputReserve).toString(),
    constantProductAfter: (inputReserveAfter * outputReserveAfter).toString()
  });
}
