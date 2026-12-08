import React, { useState } from "react";
import { KeyRound, Lock, Send, Shield, Copy, Download } from "lucide-react";
import {
  buildStakeLockV1,
  deriveAccount,
  encryptKeystore,
  generateMnemonic,
  type DerivedAccount,
  type StakeLockV1Result,
} from "./core/wasmBridge";
import { WalletChainClient, type AccountChainState } from "./core/chainClient";

const RPC_WS_URL = import.meta.env.VITE_RPC_WS_URL ?? "ws://127.0.0.1:9944";
const client = new WalletChainClient();

export const App: React.FC = () => {
  const [mnemonic, setMnemonic] = useState("");
  const [password, setPassword] = useState("");
  const [account, setAccount] = useState<DerivedAccount | null>(null);
  const [chainState, setChainState] = useState<AccountChainState | null>(null);
  const [keystoreJson, setKeystoreJson] = useState<string | null>(null);
  const [tab, setTab] = useState<"wallet" | "stake">("wallet");

  // BTC stake-lock-v1 wizard state
  const [holderPubkey, setHolderPubkey] = useState("");
  const [lockUntil, setLockUntil] = useState("500");
  const [btcNet, setBtcNet] = useState<"regtest" | "testnet" | "mainnet">("regtest");
  const [stakeLock, setStakeLock] = useState<StakeLockV1Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setError(null);
    try {
      const m = await generateMnemonic(12);
      setMnemonic(m);
    } catch (e) {
      setError(`WASM not built yet? Run wasm-pack first. (${String(e)})`);
    }
  };

  const handleUnlock = async () => {
    setError(null);
    try {
      const acc = await deriveAccount(mnemonic.trim(), "", 0);
      setAccount(acc);
      if (password) {
        const ks = await encryptKeystore(mnemonic.trim(), "", 0, password);
        setKeystoreJson(ks);
      }
      try {
        const st = await client.fetchAccountState(RPC_WS_URL, acc.ss58);
        setChainState(st);
      } catch {
        // Offline mode still allows address & stake-lock generation
      }
    } catch (e) {
      setError(String(e));
    }
  };

  const handleBuildStakeLock = async () => {
    if (!account) return;
    setError(null);
    try {
      const genesis =
        chainState?.genesisHash ??
        "0x0000000000000000000000000000000000000000000000000000000000000000";
      const res = await buildStakeLockV1(
        genesis,
        account.pq_pubkey_hex,
        holderPubkey.trim(),
        Number(lockUntil),
        btcNet
      );
      setStakeLock(res);
    } catch (e) {
      setError(String(e));
    }
  };

  const downloadKeystore = () => {
    if (!keystoreJson || !account) return;
    const blob = new Blob([keystoreJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pqchain-keystore-${account.ss58.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-obsidian px-4 py-8 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-quantum/15 ring-1 ring-quantum/40">
              <Shield className="h-5 w-5 text-quantum" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-white">
                PQ Chain Wallet
              </h1>
              <p className="text-xs text-slate-400">
                ML-DSA-65 (FIPS 204) · Rust WASM Core
              </p>
            </div>
          </div>
          {account && (
            <div className="flex gap-1">
              <button
                onClick={() => setTab("wallet")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  tab === "wallet"
                    ? "bg-quantum/15 text-quantum"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Account
              </button>
              <button
                onClick={() => setTab("stake")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  tab === "stake"
                    ? "bg-amberpq/15 text-amberpq"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                BTC Stake-Lock
              </button>
            </div>
          )}
        </header>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {!account ? (
          <section className="space-y-4 rounded-2xl border border-border bg-panel p-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <KeyRound className="h-4 w-4 text-quantum" />
                Create or Import ML-DSA-65 Wallet
              </h2>
              <button
                onClick={handleGenerate}
                className="rounded-lg border border-quantum/40 bg-quantum/10 px-3 py-1 text-xs font-medium text-quantum hover:bg-quantum/20"
              >
                Generate 12 Words
              </button>
            </div>

            <textarea
              rows={3}
              value={mnemonic}
              onChange={(e) => setMnemonic(e.target.value)}
              placeholder="Enter 12 or 24 BIP39 mnemonic words..."
              className="w-full rounded-xl border border-border bg-obsidian p-3 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-quantum focus:outline-none"
            />

            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Optional keystore encryption password (scrypt + AES-256-GCM)"
              className="w-full rounded-xl border border-border bg-obsidian px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-quantum focus:outline-none"
            />

            <button
              onClick={handleUnlock}
              className="w-full rounded-xl bg-quantum py-2.5 text-sm font-semibold text-obsidian transition hover:bg-cyan-300"
            >
              Derive ML-DSA-65 Account
            </button>
          </section>
        ) : tab === "wallet" ? (
          <section className="space-y-4 rounded-2xl border border-border bg-panel p-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase text-slate-400">Balance</div>
                <div className="mt-1 font-mono text-3xl font-bold text-white">
                  {chainState
                    ? `${chainState.freeBalance} ${chainState.tokenSymbol}`
                    : "Offline"}
                </div>
              </div>
              {keystoreJson && (
                <button
                  onClick={downloadKeystore}
                  className="flex items-center gap-1.5 rounded-lg border border-border bg-obsidian px-3 py-1.5 text-xs text-slate-200 hover:border-quantum"
                >
                  <Download className="h-3.5 w-3.5" /> Export Keystore
                </button>
              )}
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-obsidian p-4 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">SS58:</span>
                <button
                  onClick={() => navigator.clipboard.writeText(account.ss58)}
                  className="flex items-center gap-1 text-quantum hover:underline"
                >
                  {account.ss58} <Copy className="h-3 w-3" />
                </button>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Account Hex:</span>
                <span className="truncate pl-4 text-slate-300">
                  {account.account_hex}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Nonce:</span>
                <span className="text-slate-200">
                  {chainState ? chainState.nonce : "—"}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-border/60 bg-obsidian/50 p-3 text-xs text-slate-400">
              <div className="flex items-center gap-1.5 font-medium text-slate-200">
                <Send className="h-3.5 w-3.5 text-quantum" /> Post-Quantum Signing
              </div>
              <p className="mt-1">
                Every transaction is signed in-browser via ML-DSA-65 (FIPS 204,
                5,261-byte PqSignature) inside the Rust WASM core.
              </p>
            </div>
          </section>
        ) : (
          <section className="space-y-4 rounded-2xl border border-amberpq/30 bg-panel p-6">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-amberpq">
              <Lock className="h-4 w-4" /> BTC stake-lock-v1 P2WSH Wizard
            </h2>
            <input
              type="text"
              value={holderPubkey}
              onChange={(e) => setHolderPubkey(e.target.value)}
              placeholder="33-byte compressed BTC holder_pubkey hex (02/03...)"
              className="w-full rounded-xl border border-border bg-obsidian px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-amberpq focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                value={lockUntil}
                onChange={(e) => setLockUntil(e.target.value)}
                placeholder="CLTV lock_until height"
                className="rounded-xl border border-border bg-obsidian px-3 py-2 font-mono text-xs text-slate-100 focus:border-amberpq focus:outline-none"
              />
              <select
                value={btcNet}
                onChange={(e) =>
                  setBtcNet(e.target.value as "regtest" | "testnet" | "mainnet")
                }
                className="rounded-xl border border-border bg-obsidian px-3 py-2 text-xs text-slate-100 focus:border-amberpq focus:outline-none"
              >
                <option value="regtest">regtest (bcrt1q...)</option>
                <option value="testnet">testnet (tb1q...)</option>
                <option value="mainnet">mainnet (bc1q...)</option>
              </select>
            </div>
            <button
              onClick={handleBuildStakeLock}
              className="w-full rounded-xl bg-amberpq py-2.5 text-sm font-semibold text-obsidian hover:bg-amber-400"
            >
              Build P2WSH Stake-Lock Address
            </button>

            {stakeLock && (
              <div className="space-y-2 rounded-xl border border-border bg-obsidian p-4 font-mono text-xs">
                <div>
                  <span className="text-slate-400">P2WSH Address: </span>
                  <span className="text-amberpq">{stakeLock.p2wsh_address}</span>
                </div>
                <div className="break-all">
                  <span className="text-slate-400">Commitment C: </span>
                  <span className="text-slate-200">{stakeLock.commitment_c_hex}</span>
                </div>
                <div className="break-all">
                  <span className="text-slate-400">Witness Script: </span>
                  <span className="text-slate-300">{stakeLock.witness_script_hex}</span>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

export default App;
