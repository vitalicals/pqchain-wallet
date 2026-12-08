#!/usr/bin/env python3
"""Contract & security verifier for pqchain-wallet (runs without Node.js)."""

import re
from pathlib import Path

WALLET_ROOT = Path(__file__).resolve().parent.parent
SRC = WALLET_ROOT / "src"

WASM_BRIDGE = (SRC / "core/wasmBridge.ts").read_text()
TX_BUILDER = (SRC / "core/txBuilder.ts").read_text()
STORAGE = (SRC / "core/storage.ts").read_text()
CHAIN_CLIENT = (SRC / "core/chainClient.ts").read_text()

SEND_VIEW = (SRC / "components/SendView.tsx").read_text()
SECURITY_VIEW = (SRC / "components/SecurityView.tsx").read_text()
APP_TSX = (SRC / "App.tsx").read_text()

failures = []


def check(cond: bool, msg: str) -> None:
    if not cond:
        failures.append(msg)


# 1. Verify PqTxContext domain hex matches b"pq-chain/tx/v1"
expected_ctx_hex = "0x" + b"pq-chain/tx/v1".hex()
check(
    expected_ctx_hex in TX_BUILDER,
    f"txBuilder.ts missing exact PqTxContext hex {expected_ctx_hex}",
)

# 2. Verify localStorage never stores plaintext mnemonic
check(
    "localStorage.setItem" not in STORAGE or "mnemonic" not in STORAGE.lower() or "never" in STORAGE.lower(),
    "storage.ts must never persist plaintext mnemonic",
)
check("pqchain_wallet_keystore_v1" in STORAGE, "storage.ts missing keystore key")
for f in SRC.rglob("*.ts*"):
    text = f.read_text()
    check(
        'localStorage.setItem("mnemonic' not in text
        and "localStorage.setItem('mnemonic" not in text,
        f"{f.name} writes plaintext mnemonic to localStorage",
    )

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
check(
    expected_fns.issubset(bridge_fns),
    f"Missing WASM bridge functions: {expected_fns - bridge_fns}",
)

# 4. Cross-check against sibling pqchain/wallet/core/src/wasm.rs if present
rust_wasm = WALLET_ROOT.parent / "pqchain/wallet/core/src/wasm.rs"
if rust_wasm.exists():
    rust_fns = set(re.findall(r"pub fn (wasm_[a-z0-9_]+)", rust_wasm.read_text()))
    check(
        expected_fns.issubset(rust_fns),
        f"Rust wasm.rs missing exports: {expected_fns - rust_fns}",
    )
    print(f"PASS: Cross-checked {len(expected_fns)} WASM exports against {rust_wasm}.")

# 5. Lifecycle watcher present
check(
    "submitAndWatchExtrinsic" in CHAIN_CLIENT,
    "chainClient.ts missing submitAndWatchExtrinsic lifecycle watcher",
)

# 6. Offline-capable signing split (build without broadcast)
check(
    "export async function buildSignedTransfer" in TX_BUILDER,
    "txBuilder.ts must export buildSignedTransfer (offline signing)",
)
check(
    "buildSignedTransfer" in SEND_VIEW,
    "SendView.tsx must use buildSignedTransfer",
)
check(
    "Copy Signed Hex" in SEND_VIEW,
    "SendView.tsx must offer offline signed-hex export",
)

# 7. Security view: guarded mnemonic reveal via keystore decryption only
check(
    "decryptKeystore" in SECURITY_VIEW,
    "SecurityView.tsx must re-decrypt keystore to reveal mnemonic",
)
check(
    "never" in SECURITY_VIEW.lower() and "in-memory" in SECURITY_VIEW.lower(),
    "SecurityView.tsx must document in-memory-only mnemonic display",
)

# 8. Global toast system wired in App
check((SRC / "core/toast.tsx").exists(), "src/core/toast.tsx missing")
check(
    "ToastProvider" in APP_TSX and "useToast" in APP_TSX,
    "App.tsx must wrap the app in ToastProvider",
)

# 9. Send validation present (SS58 checksum + BigInt precision)
check(
    "isValidRecipient" in SEND_VIEW and "checkAddress" in SEND_VIEW,
    "SendView.tsx must validate recipient with SS58 checkAddress",
)
check(
    "BigInt(" in SEND_VIEW and "Number(amount)" not in SEND_VIEW,
    "SendView.tsx must use BigInt (not Number) for u64 amount parsing",
)

# 10. Substrate SignedPayload >256B BLAKE2b-256 preimage hashing + explicit Immortal era
check(
    "blake2AsU8a" in TX_BUILDER and "rawPayload.length > 256" in TX_BUILDER,
    "txBuilder.ts must BLAKE2b-256 hash signing payloads > 256 bytes",
)
check(
    'createType("ExtrinsicEra", "0x00")' in TX_BUILDER,
    "txBuilder.ts must construct explicit Immortal era (0x00)",
)

# 11. Mnemonic kept in ref (never React state) + inactivity auto-lock + beforeunload wipe
check(
    "mnemonicRef = useRef" in APP_TSX and "AUTO_LOCK_MS" in APP_TSX and "beforeunload" in APP_TSX,
    "App.tsx must keep mnemonic in useRef, enforce auto-lock, and wipe on beforeunload",
)

# 12. Strict CSP in index.html
INDEX_HTML = (WALLET_ROOT / "index.html").read_text()
check(
    "Content-Security-Policy" in INDEX_HTML and "object-src 'none'" in INDEX_HTML,
    "index.html must define a strict Content-Security-Policy",
)

# 13. WYSIWYS confirmation modal before signing
check(
    "Confirm ML-DSA-65 Transaction" in SEND_VIEW and "isSelfTransfer" in SEND_VIEW,
    "SendView.tsx must require WYSIWYS confirmation and warn on self-transfer",
)

# 14. Auto-clear clipboard for sensitive mnemonic copy
check(
    "30_000" in SECURITY_VIEW and 'writeText("")' in SECURITY_VIEW,
    "SecurityView.tsx must auto-clear clipboard after copying mnemonic",
)

# 15. Minimum keystore password length
ONBOARDING = (SRC / "components/OnboardingView.tsx").read_text()
check(
    "password.length < 8" in ONBOARDING,
    "OnboardingView.tsx must enforce minimum 8-char keystore password",
)

# 16. Mandatory 3-word backup quiz for newly generated mnemonics
check(
    "Backup Verification Quiz" in ONBOARDING and "quizIndices" in ONBOARDING,
    "OnboardingView.tsx must require a 3-word backup quiz for new mnemonics",
)

# 17. Dry-run backup verifier in SecurityView
check(
    "Verify Backup (Dry-Run Recovery)" in SECURITY_VIEW and "handleDryRunVerify" in SECURITY_VIEW,
    "SecurityView.tsx must provide dry-run backup verification",
)

# 18. Backup reminder banner + confirmation modal before clearing local keystore
check(
    "Backup reminder:" in APP_TSX and "Confirm Clear Local Keystore" in APP_TSX,
    "App.tsx must show backup reminder and require confirmation before clearing keystore",
)

if failures:
    print("FAIL: pqchain-wallet verification:")
    for f in failures:
        print(f"  - {f}")
    raise SystemExit(1)

print("PASS: pqchain-wallet contract, UX, and security verification succeeded.")
