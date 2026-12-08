import React, { useState } from "react";
import { Lock } from "lucide-react";
import {
  buildStakeLockV1,
  type DerivedAccount,
  type StakeLockV1Result,
} from "../core/wasmBridge";

interface StakeLockViewProps {
  account: DerivedAccount;
  genesisHash?: string;
}

export const StakeLockView: React.FC<StakeLockViewProps> = ({
  account,
  genesisHash,
}) => {
  const [holderPubkey, setHolderPubkey] = useState("");
  const [lockUntil, setLockUntil] = useState("500");
  const [btcNet, setBtcNet] = useState<"regtest" | "testnet" | "mainnet">("regtest");
  const [result, setResult] = useState<StakeLockV1Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleBuild = async () => {
    setError(null);
    try {
      const genesis =
        genesisHash ??
        "0x0000000000000000000000000000000000000000000000000000000000000000";
      setResult(
        await buildStakeLockV1(
          genesis,
          account.pq_pubkey_hex,
          holderPubkey.trim(),
          Number(lockUntil),
          btcNet
        )
      );
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-amberpq/30 bg-panel p-6">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-amberpq">
        <Lock className="h-4 w-4" /> BTC stake-lock-v1 P2WSH Wizard
      </h2>
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}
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
        onClick={handleBuild}
        className="w-full rounded-xl bg-amberpq py-2.5 text-sm font-semibold text-obsidian hover:bg-amber-400"
      >
        Build P2WSH Stake-Lock Address
      </button>

      {result && (
        <div className="space-y-2 rounded-xl border border-border bg-obsidian p-4 font-mono text-xs">
          <div>
            <span className="text-slate-400">P2WSH Address: </span>
            <span className="text-amberpq">{result.p2wsh_address}</span>
          </div>
          <div className="break-all">
            <span className="text-slate-400">Commitment C: </span>
            <span className="text-slate-200">{result.commitment_c_hex}</span>
          </div>
          <div className="break-all">
            <span className="text-slate-400">Witness Script: </span>
            <span className="text-slate-300">{result.witness_script_hex}</span>
          </div>
        </div>
      )}
    </section>
  );
};
