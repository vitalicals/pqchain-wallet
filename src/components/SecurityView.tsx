import React, { useMemo, useState } from "react";
import { Eye, EyeOff, KeyRound, Lock, Copy, CheckCircle2 } from "lucide-react";
import {
  decryptKeystore,
  deriveAccount,
  type DerivedAccount,
} from "../core/wasmBridge";
import { useToast } from "../core/toast";

interface SecurityViewProps {
  account: DerivedAccount;
  keystoreJson: string | null;
}

interface KeystoreMeta {
  version: number;
  schemeTag: number;
  kdf: string;
  cipher: string;
  accountHex: string;
  ss58: string;
  pqPubkeyHex: string;
}

function parseKeystore(json: string | null): KeystoreMeta | null {
  if (!json) return null;
  try {
    const j = JSON.parse(json);
    return {
      version: j.version,
      schemeTag: j.scheme_tag,
      kdf: j.kdf,
      cipher: j.cipher,
      accountHex: j.account_hex,
      ss58: j.ss58,
      pqPubkeyHex: j.pq_pubkey_hex,
    };
  } catch {
    return null;
  }
}

export const SecurityView: React.FC<SecurityViewProps> = ({
  account,
  keystoreJson,
}) => {
  const toast = useToast();
  const meta = useMemo(() => parseKeystore(keystoreJson), [keystoreJson]);
  const [password, setPassword] = useState("");
  const [revealed, setRevealed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Dry-run backup verification state
  const [backupJson, setBackupJson] = useState("");
  const [backupPass, setBackupPass] = useState("");
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  const handleDryRunVerify = async () => {
    setError(null);
    setVerifyMsg(null);
    try {
      const phrase = await decryptKeystore(backupJson.trim(), backupPass);
      const derived = await deriveAccount(phrase, "", 0);
      if (derived.account_hex.toLowerCase() !== account.account_hex.toLowerCase()) {
        setError("Backup decrypted, but it belongs to a DIFFERENT account.");
      } else {
        setVerifyMsg("Backup verified! Decrypts cleanly to your exact ML-DSA-65 account.");
        toast("Backup dry-run verified", "success");
      }
    } catch {
      setError("Backup verification failed — wrong password or corrupted JSON.");
    }
  };

  const handleReveal = async () => {
    setError(null);
    if (!keystoreJson) {
      setError(
        "No encrypted keystore available. Re-open the wallet with an encryption password."
      );
      return;
    }
    setBusy(true);
    try {
      const phrase = await decryptKeystore(keystoreJson, password);
      setRevealed(phrase);
      toast("Mnemonic decrypted for display (never persisted)", "success");
    } catch {
      setError("Decryption failed — wrong password or corrupted keystore.");
    } finally {
      setBusy(false);
    }
  };

  const copy = (label: string, value: string, sensitive = false) => {
    navigator.clipboard.writeText(value);
    if (sensitive) {
      toast(`${label} copied — clipboard will auto-clear in 30s`, "info");
      window.setTimeout(() => {
        navigator.clipboard.writeText("").catch(() => {});
      }, 30_000);
    } else {
      toast(`${label} copied`, "success");
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-panel p-6">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
        <Lock className="h-4 w-4 text-quantum" /> Security & Recovery
      </h2>

      <div className="space-y-2 rounded-xl border border-border bg-obsidian p-4 font-mono text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="shrink-0 text-slate-400">Scheme:</span>
          <span className="text-slate-200">
            ML-DSA-65 (FIPS 204) · scheme_tag {meta?.schemeTag ?? 1}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="shrink-0 text-slate-400">Keystore:</span>
          <span className="text-slate-200">
            {meta
              ? `v${meta.version} · ${meta.kdf} + ${meta.cipher}`
              : "not saved locally"}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="shrink-0 text-slate-400">Account Hex:</span>
          <span className="truncate text-slate-300">{account.account_hex}</span>
        </div>
        <div className="flex items-start justify-between gap-2">
          <span className="shrink-0 text-slate-400">PQ Pubkey:</span>
          <span className="break-all text-right text-slate-300">
            {account.pq_pubkey_hex.slice(0, 40)}…
          </span>
        </div>
        <button
          onClick={() => copy("PQ public key", account.pq_pubkey_hex)}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-panel py-1.5 text-[11px] text-slate-300 hover:border-quantum"
        >
          <Copy className="h-3 w-3" /> Copy Full PQ Public Key (1952 B)
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="space-y-2.5 rounded-xl border border-amberpq/30 bg-obsidian/60 p-4">
        <div className="flex items-center gap-2 text-xs font-medium text-amberpq">
          <KeyRound className="h-3.5 w-3.5" /> Reveal Mnemonic (requires password)
        </div>
        <p className="text-[11px] text-slate-400">
          The phrase is decrypted in-memory for display only — it is never
          written to storage or sent over the network.
        </p>
        <div className="flex gap-2">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Keystore password"
            className="flex-1 rounded-lg border border-border bg-obsidian px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-amberpq focus:outline-none"
          />
          <button
            disabled={busy}
            onClick={handleReveal}
            className="flex items-center gap-1 rounded-lg bg-amberpq px-3 py-1.5 text-xs font-semibold text-obsidian hover:bg-amber-400 disabled:opacity-50"
          >
            {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {busy ? "Decrypting..." : revealed ? "Re-verify" : "Reveal"}
          </button>
        </div>

        {revealed && (
          <div className="space-y-2 rounded-lg border border-amberpq/40 bg-amberpq/10 p-3">
            <div className="break-words font-mono text-xs leading-relaxed text-amber-100">
              {revealed}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => copy("Mnemonic", revealed, true)}
                className="flex items-center gap-1 rounded-md border border-amberpq/40 px-2 py-1 text-[11px] text-amberpq"
              >
                <Copy className="h-3 w-3" /> Copy
              </button>
              <button
                onClick={() => {
                  setRevealed(null);
                  setPassword("");
                }}
                className="rounded-md border border-border px-2 py-1 text-[11px] text-slate-400 hover:text-white"
              >
                Hide
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-obsidian/60 p-4">
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" /> Verify Backup (Dry-Run Recovery)
        </div>
        <p className="text-[11px] text-slate-400">
          Test your exported Keystore JSON and password without leaving this session to confirm it recovers your exact account.
        </p>
        <textarea
          rows={3}
          value={backupJson}
          onChange={(e) => setBackupJson(e.target.value)}
          placeholder="Paste exported Keystore JSON..."
          className="w-full rounded-lg border border-border bg-obsidian p-2 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
        />
        <div className="flex gap-2">
          <input
            type="password"
            value={backupPass}
            onChange={(e) => setBackupPass(e.target.value)}
            placeholder="Backup password"
            className="flex-1 rounded-lg border border-border bg-obsidian px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            onClick={handleDryRunVerify}
            className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-obsidian hover:bg-emerald-400"
          >
            Verify Backup
          </button>
        </div>
        {verifyMsg && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2 text-xs text-emerald-200">
            {verifyMsg}
          </div>
        )}
      </div>
    </section>
  );
};
