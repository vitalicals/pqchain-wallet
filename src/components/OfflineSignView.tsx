import React, { useState } from "react";
import { Radio } from "lucide-react";
import { WalletChainClient } from "../core/chainClient";

interface OfflineSignViewProps {
  client: WalletChainClient;
  wsUrl: string;
}

export const OfflineSignView: React.FC<OfflineSignViewProps> = ({
  client,
  wsUrl,
}) => {
  const [extHex, setExtHex] = useState("");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setTxHash(null);
    setBusy(true);
    try {
      const hex = extHex.trim().startsWith("0x")
        ? extHex.trim()
        : `0x${extHex.trim()}`;
      const hash = await client.broadcastExtrinsic(wsUrl, hex);
      setTxHash(hash);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleBroadcast}
      className="space-y-4 rounded-2xl border border-border bg-panel p-6"
    >
      <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
        <Radio className="h-4 w-4 text-quantum" /> Broadcast Pre-Signed Extrinsic
      </h2>
      <p className="text-xs text-slate-400">
        Paste the 0x-prefixed SCALE hex produced by an air-gapped{" "}
        <code>pqchain-wallet sign-transfer</code> command (~5.3KB ML-DSA-65).
      </p>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <textarea
        rows={4}
        required
        value={extHex}
        onChange={(e) => setExtHex(e.target.value)}
        placeholder="0x..."
        className="w-full rounded-xl border border-border bg-obsidian p-3 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-quantum focus:outline-none"
      />

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-xl bg-quantum py-2.5 text-sm font-semibold text-obsidian hover:bg-cyan-300 disabled:opacity-50"
      >
        {busy ? "Broadcasting..." : "Broadcast to pqchain-node"}
      </button>

      {txHash && (
        <div className="break-all rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 font-mono text-xs text-emerald-200">
          Broadcast succeeded! Tx Hash: {txHash}
        </div>
      )}
    </form>
  );
};
