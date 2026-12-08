/**
 * Typed bridge over `pq-wallet-core` WASM (`wasm-pack build --target web --features wasm`).
 */

export interface DerivedAccount {
  account_hex: string;
  ss58: string;
  pq_pubkey_hex: string;
}

export interface StakeLockV1Result {
  commitment_c_hex: string;
  witness_script_hex: string;
  script_pubkey_hex: string;
  p2wsh_address: string;
  lock_until: number;
}

interface WasmModule {
  default: () => Promise<void>;
  wasm_generate_mnemonic: (wordCount: number) => string;
  wasm_validate_mnemonic: (phrase: string) => boolean;
  wasm_derive_account: (mnemonic: string, passphrase: string, index: number) => string;
  wasm_sign_tx_payload: (mnemonic: string, passphrase: string, index: number, payload: Uint8Array) => Uint8Array;
  wasm_encrypt_keystore: (mnemonic: string, passphrase: string, index: number, password: string) => string;
  wasm_decrypt_keystore: (keystoreJson: string, password: string) => string;
  wasm_build_stake_lock_v1: (
    genesisHex: string,
    pqPubkeyHex: string,
    holderPubkeyHex: string,
    lockUntil: number,
    network: string
  ) => string;
}

let cachedMod: WasmModule | null = null;

export async function loadWalletWasm(): Promise<WasmModule> {
  if (cachedMod) return cachedMod;
  // Built via: wasm-pack build ../pqchain/wallet/core --target web --out-dir ../../pqchain-wallet/src/wasm/pkg -- --features wasm
  const mod = (await import("../wasm/pkg/pq_wallet_core.js")) as unknown as WasmModule;
  await mod.default();
  cachedMod = mod;
  return mod;
}

export async function generateMnemonic(words: 12 | 24 = 12): Promise<string> {
  const m = await loadWalletWasm();
  return m.wasm_generate_mnemonic(words);
}

export async function validateMnemonic(phrase: string): Promise<boolean> {
  const m = await loadWalletWasm();
  return m.wasm_validate_mnemonic(phrase);
}

export async function deriveAccount(
  mnemonic: string,
  passphrase = "",
  index = 0
): Promise<DerivedAccount> {
  const m = await loadWalletWasm();
  return JSON.parse(m.wasm_derive_account(mnemonic, passphrase, index)) as DerivedAccount;
}

export async function signTxPayload(
  mnemonic: string,
  passphrase: string,
  index: number,
  payload: Uint8Array
): Promise<Uint8Array> {
  const m = await loadWalletWasm();
  return m.wasm_sign_tx_payload(mnemonic, passphrase, index, payload);
}

export async function encryptKeystore(
  mnemonic: string,
  passphrase: string,
  index: number,
  password: string
): Promise<string> {
  const m = await loadWalletWasm();
  return m.wasm_encrypt_keystore(mnemonic, passphrase, index, password);
}

export async function decryptKeystore(
  keystoreJson: string,
  password: string
): Promise<string> {
  const m = await loadWalletWasm();
  return m.wasm_decrypt_keystore(keystoreJson, password);
}

export async function buildStakeLockV1(
  genesisHex: string,
  pqPubkeyHex: string,
  holderPubkeyHex: string,
  lockUntil: number,
  network: "mainnet" | "testnet" | "signet" | "regtest"
): Promise<StakeLockV1Result> {
  const m = await loadWalletWasm();
  return JSON.parse(
    m.wasm_build_stake_lock_v1(genesisHex, pqPubkeyHex, holderPubkeyHex, lockUntil, network)
  ) as StakeLockV1Result;
}
