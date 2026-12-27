import assert from "node:assert/strict";
import test from "node:test";
import { MAX_U64, buildSolanaInstructionPlan, isValidSolanaPublicKey, parseInitialSupply, validateTokenConfiguration } from "../solana-token-config.mjs";

const validConfig = (overrides = {}) => ({
  name:"Example Token",
  symbol:"EXAMPLE",
  decimals:6,
  initialSupply:"1000000",
  mintAuthorityPolicy:"retain",
  freezeAuthority:"none",
  metadataUri:"",
  ...overrides
});

test("validates optional initial-recipient Solana addresses as canonical 32-byte Base58 keys", () => {
  const validAddress = "11111111111111111111111111111111";
  assert.equal(isValidSolanaPublicKey(validAddress), true);
  assert.equal(isValidSolanaPublicKey("0".repeat(32)), false);
  assert.equal(isValidSolanaPublicKey("1111111111111111111111111111111"), false);
  assert.equal(isValidSolanaPublicKey("1".repeat(45)), false);
  assert.equal(validateTokenConfiguration(validConfig()).config.initialRecipientAddress, "");
  assert.equal(validateTokenConfiguration(validConfig({ initialRecipientAddress: validAddress })).config.initialRecipientAddress, validAddress);
  assert.equal(validateTokenConfiguration(validConfig({ initialRecipientAddress: "not-a-solana-key" })).ok, false);
  assert.equal(validateTokenConfiguration(validConfig({ initialRecipientAddress: "   " })).ok, false);
});

test("defaults the Solana configuration preview to Mainnet and supports explicit test modes", () => {
  assert.equal(validateTokenConfiguration(validConfig()).config.network,"solana-mainnet-beta");
  assert.equal(validateTokenConfiguration(validConfig({network:"solana-testnet"})).config.network,"solana-testnet");
  assert.equal(validateTokenConfiguration(validConfig({network:"solana-devnet"})).config.network,"solana-devnet");
  assert.equal(buildSolanaInstructionPlan(validConfig({network:"solana-devnet"})).network,"solana-devnet");
  assert.equal(validateTokenConfiguration(validConfig({network:"ethereum-mainnet"})).ok,false);
});
test("parses exact decimal amounts into base units without floating-point arithmetic", () => {
  assert.equal(parseInitialSupply("1,234,567.123456",6).baseUnits,"1234567123456");
});
test("accepts u64 maximum and rejects the next base unit", () => {
  assert.equal(parseInitialSupply(MAX_U64.toString(),0).baseUnits,MAX_U64.toString());
  assert.throws(() => parseInitialSupply((MAX_U64+1n).toString(),0),/u64 maximum/);
});
test("rejects fractional precision greater than selected decimals", () => {
  assert.throws(() => parseInitialSupply("1.0001",3),/only 3 decimals/);
});
test("rejects malformed thousands separators and scientific notation", () => {
  assert.throws(() => parseInitialSupply("12,34,567",0),/Thousands separators/);
  assert.throws(() => parseInitialSupply("1e6",0),/Thousands separators/);
});
test("4 quadrillion whole tokens fit with three decimals but not four", () => {
  assert.equal(parseInitialSupply("4000000000000000",3).baseUnits,"4000000000000000000");
  assert.throws(() => parseInitialSupply("4000000000000000",4),/u64 maximum/);
});
test("rejects invalid symbol, decimals and unsupported authority policy", () => {
  const result = validateTokenConfiguration(validConfig({symbol:"A CROWN",decimals:10,mintAuthorityPolicy:"admin"}));
  assert.equal(result.ok,false);
  assert.match(result.errors.join(" "),/Symbol/);
  assert.match(result.errors.join(" "),/Decimals/);
  assert.match(result.errors.join(" "),/mint-authority/);
});
test("always discloses mutable Metaplex metadata and retained transaction-signer update authority", () => {
  const result = validateTokenConfiguration(validConfig());
  assert.equal(result.ok, true);
  assert.match(result.warnings.join(" "), /metadata remains mutable/);
  assert.match(result.warnings.join(" "), /transaction signer retains metadata update authority/);
  assert.match(result.warnings.join(" "), /change the token name, symbol and URI/);
});

test("reports retained mint and freeze authority as explicit warnings", () => {
  const result = validateTokenConfiguration(validConfig({freezeAuthority:"creator"}));
  assert.equal(result.ok,true);
  assert.match(result.warnings.join(" "),/additional supply/);
  assert.match(result.warnings.join(" "),/freeze authority/);
});
test("builds a non-executable plan and revokes mint authority only after initial mint", () => {
  const plan = buildSolanaInstructionPlan(validConfig({mintAuthorityPolicy:"revoke-after-initial-mint"}));
  assert.equal(plan.ok,true);
  assert.equal(plan.executable,false);
  assert.deepEqual(plan.steps.map(step=>step.id),["create-mint","derive-recipient-account","mint-initial-supply","revoke-mint-authority"]);
  assert.match(plan.note,/human-readable plan only/);
  assert.match(plan.note,/Solana DevNet adapter builds a fresh transaction/);
});
test("instruction plan names a separate initial recipient without treating it as a signer", () => {
  const recipient = "11111111111111111111111111111111";
  const plan = buildSolanaInstructionPlan(validConfig({ initialRecipientAddress: recipient }));
  assert.equal(plan.ok, true);
  assert.match(plan.steps.find((step) => step.id === "derive-recipient-account").detail, new RegExp(recipient));
  assert.match(plan.steps.find((step) => step.id === "derive-recipient-account").detail, /does not connect or sign/);
});

test("zero initial supply omits recipient-account and mint steps", () => {
  const plan = buildSolanaInstructionPlan(validConfig({initialSupply:"0"}));
  assert.deepEqual(plan.steps.map(step=>step.id),["create-mint"]);
});
test("invalid configuration never produces a plan", () => {
  const plan = buildSolanaInstructionPlan(validConfig({initialSupply:"1000000000000000000000000"}));
  assert.equal(plan.ok,false);
  assert.equal(plan.executable,false);
  assert.deepEqual(plan.steps,[]);
});

test("validates optional metadata URI as an absolute HTTPS URI within 200 UTF-8 bytes", () => {
  assert.equal(validateTokenConfiguration(validConfig({metadataUri:""})).ok, true);
  assert.equal(validateTokenConfiguration(validConfig({metadataUri:"https://example.com/token.json"})).ok, true);
  assert.equal(validateTokenConfiguration(validConfig({metadataUri:"http://example.com/token.json"})).ok, false);
  assert.equal(validateTokenConfiguration(validConfig({metadataUri:"javascript:alert(1)"})).ok, false);
  assert.equal(validateTokenConfiguration(validConfig({metadataUri:"https://user:pass@example.com/token.json"})).ok, false);
  assert.equal(validateTokenConfiguration(validConfig({metadataUri:"https://example.com/" + "a".repeat(220)})).ok, false);
});
test("limits the on-chain token name by UTF-8 byte length rather than visible characters", () => {
  assert.equal(validateTokenConfiguration(validConfig({name:"A".repeat(32)})).ok, true);
  assert.equal(validateTokenConfiguration(validConfig({name:"😀".repeat(9)})).ok, false);
});
