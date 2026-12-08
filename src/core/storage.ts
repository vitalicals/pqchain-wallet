/**
 * Encrypted keystore persistence in browser `localStorage`.
 * Plaintext mnemonics are NEVER written to storage.
 */

const KEYSTORE_STORAGE_KEY = "pqchain_wallet_keystore_v1";

export function saveEncryptedKeystore(keystoreJson: string): void {
  localStorage.setItem(KEYSTORE_STORAGE_KEY, keystoreJson);
}

export function loadSavedKeystore(): string | null {
  return localStorage.getItem(KEYSTORE_STORAGE_KEY);
}

export function clearSavedKeystore(): void {
  localStorage.removeItem(KEYSTORE_STORAGE_KEY);
}
