import React, { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Download, LogOut, RefreshCw, Shield } from "lucide-react";
import { deriveAccount, type DerivedAccount } from "./core/wasmBridge";
import { WalletChainClient, type AccountChainState } from "./core/chainClient";
import { clearSavedKeystore } from "./core/storage";
import { ToastProvider, useToast } from "./core/toast";
import { OnboardingView } from "./components/OnboardingView";
import { SendView } from "./components/SendView";
import { ActivityView } from "./components/ActivityView";
import { StakeLockView } from "./components/StakeLockView";
import { OfflineSignView } from "./components/OfflineSignView";
import { SecurityView } from "./components/SecurityView";

const RPC_WS_URL = import.meta.env.VITE_RPC_WS_URL ?? "ws://127.0.0.1:9944";
const GRAPHQL_URL = import.meta.env.VITE_GRAPHQL_URL ?? "http://127.0.0.1:3000";
const EXPLORER_URL = import.meta.env.VITE_EXPLORER_URL ?? "http://127.0.0.1:5173";
const AUTO_LOCK_MS =
  Math.max(1, Number(import.meta.env.VITE_AUTO_LOCK_MINUTES ?? "5")) * 60_000;

const client = new WalletChainClient();

type WalletTab = "send" | "activity" | "stake" | "broadcast" | "security";

const WalletApp: React.FC = () => {
  const toast = useToast();
  // Hold plaintext mnemonic strictly in a ref (never React state / DevTools).
  const mnemonicRef = useRef<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [keystoreJson, setKeystoreJson] = useState<string | null>(null);
  const [accountIndex, setAccountIndex] = useState(0);
  const [account, setAccount] = useState<DerivedAccount | null>(null);
  const [chainState, setChainState] = useState<AccountChainState | null>(null);
  const [tab, setTab] = useState<WalletTab>("send");
  const [refreshing, setRefreshing] = useState(false);
  const [backedUp, setBackedUp] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const handleLock = useCallback(
    (reason = "Wallet locked") => {
      mnemonicRef.current = null;
      setUnlocked(false);
      setAccount(null);
      setChainState(null);
      toast(reason, "info");
    },
    [toast]
  );

  // Wipe in-memory mnemonic on tab close/reload
  useEffect(() => {
    const wipe = () => {
      mnemonicRef.current = null;
    };
    window.addEventListener("beforeunload", wipe);
    return () => window.removeEventListener("beforeunload", wipe);
  }, []);

  // Auto-lock after inactivity (default 5 minutes, configurable via VITE_AUTO_LOCK_MINUTES)
  useEffect(() => {
    if (!unlocked) return;
    let timer = window.setTimeout(
      () => handleLock("Auto-locked after inactivity"),
      AUTO_LOCK_MS
    );
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => handleLock("Auto-locked after inactivity"),
        AUTO_LOCK_MS
      );
    };
    const events: (keyof WindowEventMap)[] = ["mousemove", "keydown", "click"];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [unlocked, handleLock]);

  const refreshAccount = async (idx: number) => {
    const phrase = mnemonicRef.current;
    if (!phrase) return;
    setRefreshing(true);
    try {
      const derived = await deriveAccount(phrase, "", idx);
      setAccount(derived);
      try {
        setChainState(await client.fetchAccountState(RPC_WS_URL, derived.ss58));
      } catch {
        setChainState(null);
      }
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (unlocked) {
      refreshAccount(accountIndex);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked, accountIndex]);

  const handleClear = () => {
    setConfirmClearOpen(false);
    clearSavedKeystore();
    setKeystoreJson(null);
    setBackedUp(false);
    handleLock("Local keystore cleared");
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
    setBackedUp(true);
    toast("Encrypted keystore exported", "success");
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
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-medium ring-1 ${
                  chainState
                    ? "bg-emerald-500/10 text-emerald-400 ring-emerald-500/30"
                    : "bg-amberpq/10 text-amberpq ring-amberpq/30"
                }`}
              >
                {chainState ? `RPC · ${chainState.tokenSymbol}` : "Offline"}
              </span>
              <select
                value={accountIndex}
                onChange={(e) => setAccountIndex(Number(e.target.value))}
                className="rounded-lg border border-border bg-panel px-2 py-1 text-xs text-slate-200"
              >
                {[0, 1, 2, 3, 4].map((i) => (
                  <option key={i} value={i}>
                    Account #{i}
                  </option>
                ))}
              </select>
              <button
                onClick={() => handleLock()}
                title="Lock Wallet"
                className="rounded-lg border border-border bg-panel p-1.5 text-slate-400 hover:border-quantum hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </header>

        {!unlocked || !account ? (
          <OnboardingView
            onUnlocked={(phrase, ks) => {
              mnemonicRef.current = phrase;
              setKeystoreJson(ks);
              setUnlocked(true);
              toast(
                ks
                  ? "Wallet unlocked — encrypted keystore saved locally"
                  : "Wallet unlocked (no keystore password — session only)",
                ks ? "success" : "info"
              );
            }}
          />
        ) : (
          <>
            {!backedUp && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-amberpq/40 bg-amberpq/10 px-4 py-2.5 text-xs text-amber-200">
                <span>
                  Backup reminder: export your encrypted Keystore JSON and keep your mnemonic offline to prevent permanent key loss.
                </span>
                {keystoreJson && (
                  <button
                    onClick={downloadKeystore}
                    className="shrink-0 rounded-lg bg-amberpq px-2.5 py-1 font-semibold text-obsidian hover:bg-amber-400"
                  >
                    Export Now
                  </button>
                )}
              </div>
            )}

            <section className="space-y-4 rounded-2xl border border-border bg-panel p-6">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase text-slate-400">
                    Account #{accountIndex} Balance
                  </div>
                  <div className="mt-1 font-mono text-3xl font-bold text-white">
                    {chainState
                      ? `${chainState.freeBalance} ${chainState.tokenSymbol}`
                      : "Offline"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => refreshAccount(accountIndex)}
                    className="rounded-lg border border-border bg-obsidian p-2 text-slate-300 hover:border-quantum"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                    />
                  </button>
                  {keystoreJson && (
                    <button
                      onClick={downloadKeystore}
                      className="flex items-center gap-1.5 rounded-lg border border-border bg-obsidian px-3 py-1.5 text-xs text-slate-200 hover:border-quantum"
                    >
                      <Download className="h-3.5 w-3.5" /> Keystore
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl border border-border bg-obsidian p-3.5 font-mono text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">SS58:</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(account.ss58);
                      toast("SS58 address copied", "success");
                    }}
                    className="flex items-center gap-1 text-quantum hover:underline"
                  >
                    {account.ss58} <Copy className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Hex:</span>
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

              <div className="flex items-center justify-between border-t border-border pt-3">
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ["send", "Send"],
                      ["activity", "Activity"],
                      ["stake", "BTC Stake-Lock"],
                      ["broadcast", "Offline Broadcast"],
                      ["security", "Security"],
                    ] as [WalletTab, string][]
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      onClick={() => setTab(k)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                        tab === k
                          ? "bg-quantum/15 text-quantum"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setConfirmClearOpen(true)}
                  className="text-[11px] text-rose-400/80 hover:text-rose-300"
                >
                  Clear Local Keystore
                </button>
              </div>
            </section>

            {tab === "send" && (
              <SendView
                client={client}
                wsUrl={RPC_WS_URL}
                explorerUrl={EXPLORER_URL}
                getMnemonic={() => mnemonicRef.current}
                accountIndex={accountIndex}
                account={account}
                tokenSymbol={chainState?.tokenSymbol ?? "MINI"}
                freeBalance={chainState?.freeBalance}
                onSuccess={() => refreshAccount(accountIndex)}
              />
            )}
            {tab === "activity" && (
              <ActivityView
                graphqlUrl={GRAPHQL_URL}
                account={account}
                tokenSymbol={chainState?.tokenSymbol ?? "MINI"}
              />
            )}
            {tab === "stake" && (
              <StakeLockView
                account={account}
                genesisHash={chainState?.genesisHash}
              />
            )}
            {tab === "broadcast" && (
              <OfflineSignView client={client} wsUrl={RPC_WS_URL} />
            )}
            {tab === "security" && (
              <SecurityView account={account} keystoreJson={keystoreJson} />
            )}

            {confirmClearOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
                <div className="w-full max-w-sm space-y-4 rounded-2xl border border-rose-500/40 bg-panel p-6 shadow-2xl">
                  <h3 className="text-sm font-semibold text-rose-300">
                    Confirm Clear Local Keystore
                  </h3>
                  <p className="text-xs text-slate-300">
                    This removes the encrypted keystore from this browser. Make sure you have backed up your mnemonic or exported Keystore JSON first — otherwise funds cannot be recovered.
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setConfirmClearOpen(false)}
                      className="flex-1 rounded-xl border border-border py-2 text-xs text-slate-300 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleClear}
                      className="flex-1 rounded-xl bg-rose-500 py-2 text-xs font-semibold text-white hover:bg-rose-400"
                    >
                      Yes, Clear
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export const App: React.FC = () => (
  <ToastProvider>
    <WalletApp />
  </ToastProvider>
);

export default App;
