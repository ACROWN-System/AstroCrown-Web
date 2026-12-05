// Small CAIP identifier helpers shared by wallet authentication and identity APIs.
// CAIP-2 format validation does not grant authentication eligibility: the Worker
// still requires an explicitly qualified namespace + proof-method adapter.
const CAIP2_NAMESPACE = /^[a-z0-9-]{3,8}$/;
const CAIP2_REFERENCE = /^[A-Za-z0-9_-]{1,32}$/;
const CAIP10_ADDRESS = /^[A-Za-z0-9.%_-]{1,128}$/;

export function formatCaip2ChainId(namespace, reference) {
  if (typeof namespace !== "string" || !CAIP2_NAMESPACE.test(namespace) ||
      typeof reference !== "string" || !CAIP2_REFERENCE.test(reference)) {
    throw new TypeError("The blockchain identifier is not a valid CAIP-2 chain ID.");
  }
  return namespace + ":" + reference;
}

export function formatCaip10AccountId(namespace, reference, address) {
  const chainId = formatCaip2ChainId(namespace, reference);
  if (typeof address !== "string" || !CAIP10_ADDRESS.test(address)) {
    throw new TypeError("The wallet address cannot be represented as a valid CAIP-10 account address.");
  }
  return chainId + ":" + address;
}

export function parseCaip2ChainId(chainId) {
  if (typeof chainId !== "string") {
    throw new TypeError("The blockchain identifier must be a string.");
  }
  const separator = chainId.indexOf(":");
  if (separator <= 0 || separator !== chainId.lastIndexOf(":")) {
    throw new TypeError("The blockchain identifier is not a valid CAIP-2 chain ID.");
  }
  const namespace = chainId.slice(0, separator);
  const reference = chainId.slice(separator + 1);
  formatCaip2ChainId(namespace, reference);
  return { namespace, reference };
}
