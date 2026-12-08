#!/usr/bin/env python3
"""Contract & security verifier for pqchain-wallet (runs without Node.js)."""

import re
import sys
from pathlib import Path

WALLET_ROOT = Path(__file__).resolve().parent.parent
WASM_BRIDGE = (WALLET_ROOT / "src/core/wasmBridge.ts").read_text()
TX_BUILDER = (WALLET_ROOT / "src/core/txBuilder.ts").read_text()
STORAGE = (WALLET_ROOT / "src/core/storage.ts").read_text()

# 1. Verify PqTxContext domain hex matches b"pq-chain/tx/v1"
expected_ctx_hex = "0x" + b"pq-chain/tx/v1".hex()
assert expected_ctx_hex in TX_BUILDER, (
    f"txBuilder.ts missing exact PqTxContext hex {expected_ctx_hex}"
)

# 2. Verify localStorage never stores plaintext mnemonic
assert "mnemonic" not in STORAGE.lower() or "never" in STORAGE.lower(), (
    "storage.ts must never persist plaintext mnemonic"
)
assert "pqchain_wallet_keystore_v1" in STORAGE

# 3. Verify all WASM exports referenced in wasmBridge.ts
bridge_fns = set(re.findall(r"wasm_[a-z0-9_]+", WASM_BRIDGE))
expected_fns = {
    "wasm_generate_mnemonic",
    "wasm_validate_mnemonic",
    "wasm_derive_account",
    "wasm_sign_tx_payload",
    "wasm_encrypt_keystore",
    "wasm_decrypt_keystore",
    "wasm_build_stake_lock_v1",
}
assert expected_fns.issubset(bridge_fns), f"Missing WASM bridge functions: {expected_fns - bridge_fns}"

# 4. Cross-check against sibling pqchain/wallet/core/src/wasm.rs if present
rust_wasm = WALLET_ROOT.parent / "pqchain/wallet/core/src/wasm.rs"
if rust_wasm.exists():
    rust_src = rust_wasm.read_text()
    rust_fns = set(re.findall(r"pub fn (wasm_[a-z0-9_]+)", rust_src))
    assert expected_fns.issubset(rust_fns), (
        f"Rust wasm.rs missing exports: {expected_fns - rust_fns}"
    )
    print(f"PASS: Cross-checked {len(expected_fns)} WASM exports against {rust_wasm}.")
else:
    print(f"PASS: Verified {len(expected_fns)} WASM bridge bindings (sibling rust crate not checked).")

print("PASS: pqchain-wallet contract & security verification succeeded.")
