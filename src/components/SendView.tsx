import React, { useState } from "react";
import { Send, ExternalLink } from "lucide-react";
import { WalletChainClient } from "../core/chainClient";
import { signAndSendTransfer, type SendTransferResult } from "../core/txBuilder";
import type { DerivedAccount } from "../core/wasmBridge";

interface SendViewProps {
  client: WalletChainClient;
  wsUrl: string;
  explorerUrl: string;
  mnemonic: string;
  accountIndex: number;
  account: DerivedAccount;
  tokenSymbol: string;
  onSuccess: () => void;
}

export const SendView: React.FC<SendViewProps> = ({
  client,
  wsUrl,
  explorerUrl,
  mnemonic,
  accountIndex,
  account,
  tokenSymbol,
  onSuccess,
}) => {
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [keepAlive, setKeepAlive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SendTransferResult | null>(null);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const res = await signAndSendTransfer(client, {
        wsUrl,
        mnemonic,
        passphrase: "",
        accountIndex,
        senderSs58: account.ss58,
        recipient: recipient.trim(),
        amount: amount.trim(),
        keepAlive,
      });
      setResult(res);
      setAmount("");
      onSuccess();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleSend}
      className="space-y-4 rounded-2xl border border-border bg-panel p-6"
    >
      <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
        <Send className="h-4 w-4 text-quantum" />
        Send {tokenSymbol} (ML-DSA-65 Signed)
      </h2>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="space-y-3">
        <input
          type="text"
          required
          value={recipient}
          onChange={(e) => setRecipient(e.target.value)}
          placeholder="Recipient SS58 or 0x-prefixed 32-byte hex address"
          className="w-full rounded-xl border border-border bg-obsidian px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-quantum focus:outline-none"
        />
        <input
          type="number"
          required
          min="1"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={`Amount (${tokenSymbol})`}
          className="w-full rounded-xl border border-border bg-obsidian px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-quantum focus:outline-none"
        />
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={keepAlive}
            onChange={(e) => setKeepAlive(e.target.checked)}
            className="rounded border-border bg-obsidian"
          />
          Keep account alive (`transfer_keep_alive`)
        </label>
      </div>

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-xl bg-quantum py-2.5 text-sm font-semibold text-obsidian hover:bg-cyan-300 disabled:opacity-50"
      >
        {busy ? "Signing ML-DSA-65 & Broadcasting..." : "Sign & Send"}
      </button>

      {result && (
        <div className="space-y-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 font-mono text-xs text-emerald-200">
          <div>Submitted! Nonce: {result.nonce} · Size: {result.byteLength} B</div>
          <div className="break-all text-slate-200">Tx Hash: {result.txHash}</div>
          <a
            href={explorerUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-quantum hover:underline"
          >
            View in Explorer <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}
    </form>
  );
};
