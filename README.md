# pqchain-wallet

Post-quantum ML-DSA-65 web wallet for [pqchain](https://github.com/vitalicals/pqchain).

## Features

- **Onboarding**: create 12/24-word BIP39 wallets, import mnemonics, or unlock/import encrypted JSON Keystore v1 files (`scrypt` + `AES-256-GCM`, plaintext mnemonics never persisted).
- **Multi-account**: derive `Account #0..#4` from a single mnemonic (BIP39 → HKDF-SHA256 `pq-chain/hd/v1` → FIPS 204 ML-DSA-65).
- **Send**: `Balances::transfer_allow_death` / `transfer_keep_alive` with recipient validation (SS58 & `0x` hex), MAX button, balance cap, signed via the Rust WASM core (~5.3 KB `PqSignature`).
- **Tx lifecycle watch**: `author_submitAndWatchExtrinsic` stepper (Broadcast → Ready → In Block → Finalized) plus `author_submitExtrinsic` fast path.
- **Offline export**: sign without broadcasting and copy the signed hex; broadcast it later via "Offline Broadcast" or the `pqchain-wallet` CLI.
- **Activity**: transfer history from the SubQuery indexer GraphQL endpoint.
- **BTC Stake-Lock**: `stake-lock-v1` P2WSH wizard (commitment `C`, witness script, bech32 address for regtest/testnet/mainnet).
- **Security view**: keystore metadata, full 1952-byte PQ public key copy, and password-guarded mnemonic reveal (decrypted in-memory only).

## Quick Start

```bash
# 1. Build the Rust WASM core from pqchain/wallet/core
wasm-pack build ../pqchain/wallet/core --target web --out-dir ../../pqchain-wallet/src/wasm/pkg -- --features wasm

# 2. Install and run
npm install
cp .env.example .env
npm run dev
```

## Verification

```bash
python3 scripts/verify-wallet.py
```

Statically verifies the WASM bridge contract against `pqchain/wallet/core/src/wasm.rs`, the `PqTxContext` domain bytes, localStorage keystore-only policy, lifecycle watcher, offline export, security view invariants, and toast wiring.
