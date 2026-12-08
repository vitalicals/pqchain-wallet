import React, { useState } from "react";
import { KeyRound, Upload, Lock } from "lucide-react";
import {
  decryptKeystore,
  encryptKeystore,
  generateMnemonic,
  validateMnemonic,
} from "../core/wasmBridge";
import { loadSavedKeystore, saveEncryptedKeystore } from "../core/storage";

interface OnboardingViewProps {
  onUnlocked: (mnemonic: string, keystoreJson: string | null) => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({ onUnlocked }) => {
  const savedKs = loadSavedKeystore();
  const [mode, setMode] = useState<"unlock" | "mnemonic" | "import-ks">(
    savedKs ? "unlock" : "mnemonic"
  );
  const [mnemonic, setMnemonic] = useState("");
  const [password, setPassword] = useState("");
  const [ksInput, setKsInput] = useState(savedKs ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Mandatory 3-word backup quiz for newly generated mnemonics
  const [generatedNew, setGeneratedNew] = useState(false);
  const [quizIndices, setQuizIndices] = useState<number[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});

  const handleGenerate = async (words: 12 | 24) => {
    setError(null);
    try {
      const phrase = await generateMnemonic(words);
      setMnemonic(phrase);
      setGeneratedNew(true);
      // Pick 3 deterministic-spread / random word positions for backup verification
      const indices: number[] = [];
      while (indices.length < 3) {
        const idx = Math.floor(Math.random() * words);
        if (!indices.includes(idx)) indices.push(idx);
      }
      indices.sort((a, b) => a - b);
      setQuizIndices(indices);
      setQuizAnswers({});
    } catch (e) {
      setError(`WASM core unavailable. Build pq-wallet-core WASM first. (${String(e)})`);
    }
  };

  const handleMnemonicSubmit = async () => {
    setError(null);
    setBusy(true);
    try {
      const phrase = mnemonic.trim();
      const ok = await validateMnemonic(phrase);
      if (!ok) throw new Error("Invalid BIP39 mnemonic phrase");
      if (generatedNew && quizIndices.length === 3) {
        const words = phrase.split(/\s+/);
        for (const idx of quizIndices) {
          if ((quizAnswers[idx] ?? "").trim().toLowerCase() !== words[idx]) {
            throw new Error(
              `Backup check failed for word #${idx + 1}. Write down your mnemonic carefully before proceeding.`
            );
          }
        }
      }
      let ksJson: string | null = null;
      if (password) {
        if (password.length < 8) {
          throw new Error("Keystore encryption password must be at least 8 characters");
        }
        ksJson = await encryptKeystore(phrase, "", 0, password);
        saveEncryptedKeystore(ksJson);
      }
      onUnlocked(phrase, ksJson);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleKeystoreUnlock = async () => {
    setError(null);
    setBusy(true);
    try {
      const phrase = await decryptKeystore(ksInput.trim(), password);
      saveEncryptedKeystore(ksInput.trim());
      onUnlocked(phrase, ksInput.trim());
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setKsInput(String(reader.result ?? ""));
    reader.readAsText(file);
  };

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-panel p-6">
      <div className="flex gap-2 border-b border-border pb-3 text-xs">
        {savedKs && (
          <button
            onClick={() => setMode("unlock")}
            className={`flex items-center gap-1 rounded-md px-3 py-1.5 ${
              mode === "unlock"
                ? "bg-quantum/15 font-medium text-quantum"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Lock className="h-3.5 w-3.5" /> Unlock Saved
          </button>
        )}
        <button
          onClick={() => setMode("mnemonic")}
          className={`flex items-center gap-1 rounded-md px-3 py-1.5 ${
            mode === "mnemonic"
              ? "bg-quantum/15 font-medium text-quantum"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" /> Create / Mnemonic
        </button>
        <button
          onClick={() => setMode("import-ks")}
          className={`flex items-center gap-1 rounded-md px-3 py-1.5 ${
            mode === "import-ks"
              ? "bg-quantum/15 font-medium text-quantum"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Upload className="h-3.5 w-3.5" /> Import Keystore
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {mode === "mnemonic" ? (
        <div className="space-y-3">
          <div className="flex justify-end gap-2">
            <button
              onClick={() => handleGenerate(12)}
              className="rounded-lg border border-quantum/40 bg-quantum/10 px-2.5 py-1 text-xs text-quantum hover:bg-quantum/20"
            >
              Generate 12 Words
            </button>
            <button
              onClick={() => handleGenerate(24)}
              className="rounded-lg border border-border bg-obsidian px-2.5 py-1 text-xs text-slate-300 hover:border-quantum"
            >
              Generate 24 Words
            </button>
          </div>
          <textarea
            rows={3}
            value={mnemonic}
            onChange={(e) => {
              setMnemonic(e.target.value);
              setGeneratedNew(false);
            }}
            placeholder="Enter 12 or 24 BIP39 mnemonic words..."
            className="w-full rounded-xl border border-border bg-obsidian p-3 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-quantum focus:outline-none"
          />
          {generatedNew && quizIndices.length === 3 && (
            <div className="space-y-2 rounded-xl border border-amberpq/40 bg-amberpq/10 p-3">
              <div className="text-xs font-medium text-amberpq">
                Backup Verification Quiz — write down your words, then confirm:
              </div>
              <div className="grid grid-cols-3 gap-2">
                {quizIndices.map((idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={quizAnswers[idx] ?? ""}
                    onChange={(e) =>
                      setQuizAnswers((prev) => ({ ...prev, [idx]: e.target.value }))
                    }
                    placeholder={`Word #${idx + 1}`}
                    className="rounded-lg border border-border bg-obsidian px-2 py-1.5 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-amberpq focus:outline-none"
                  />
                ))}
              </div>
            </div>
          )}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Encryption password (saves encrypted keystore locally)"
            className="w-full rounded-xl border border-border bg-obsidian px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-quantum focus:outline-none"
          />
          <button
            disabled={busy}
            onClick={handleMnemonicSubmit}
            className="w-full rounded-xl bg-quantum py-2.5 text-sm font-semibold text-obsidian hover:bg-cyan-300 disabled:opacity-50"
          >
            {busy ? "Deriving ML-DSA-65 Key..." : "Open Wallet"}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {mode === "import-ks" && (
            <>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                className="block w-full text-xs text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-quantum/15 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-quantum"
              />
              <textarea
                rows={4}
                value={ksInput}
                onChange={(e) => setKsInput(e.target.value)}
                placeholder="Paste encrypted Keystore JSON v1..."
                className="w-full rounded-xl border border-border bg-obsidian p-3 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-quantum focus:outline-none"
              />
            </>
          )}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Keystore password"
            className="w-full rounded-xl border border-border bg-obsidian px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-quantum focus:outline-none"
          />
          <button
            disabled={busy}
            onClick={handleKeystoreUnlock}
            className="w-full rounded-xl bg-quantum py-2.5 text-sm font-semibold text-obsidian hover:bg-cyan-300 disabled:opacity-50"
          >
            {busy ? "Decrypting (scrypt + AES-256-GCM)..." : "Unlock Keystore"}
          </button>
        </div>
      )}
    </section>
  );
};
