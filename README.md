# pqchain-wallet

Post-quantum ML-DSA-65 web wallet for [pqchain](https://github.com/vitalicals/pqchain).

## Architecture

- **Cryptography Core (WASM)**: powered by `pq-wallet-core` (`pqchain/wallet/core`, compiled with `wasm-pack build --target web --features wasm`) — BIP39 -> HKDF-SHA256 -> FIPS 204 ML-DSA-65 derivation, scrypt + AES-256-GCM encrypted JSON keystores, ML-DSA-65 transaction signing, and BTC `stake-lock-v1` P2WSH address generation.
- **Chain Client Core**: `@polkadot/api` with custom `PqTxContext` signedExtension for balance/nonce queries and extrinsic broadcast, plus optional SubQuery GraphQL history lookup.
- **Custom UI**: React 18 + TypeScript + Vite + TailwindCSS.

## Quick Start

```bash
# 1. Build WASM bundle from pqchain/wallet/core
wasm-pack build ../pqchain/wallet/core --target web --out-dir ../../pqchain-wallet/src/wasm/pkg -- --features wasm

# 2. Install and run
npm install
cp .env.example .env
npm run dev
```
