/**
 * Normalize Kit's tagged Option representation used by generated Solana
 * account decoders. Nullable legacy values are accepted for compatibility.
 */
export function unwrapSolanaOption(value, fieldName = "optional Solana account field") {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("The " + fieldName + " has an invalid Option representation.");
  }
  if (value.__option === "None") return null;
  if (value.__option === "Some" && typeof value.value === "string") return value.value;
  throw new TypeError("The " + fieldName + " has an invalid Option representation.");
}
