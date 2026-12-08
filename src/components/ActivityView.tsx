import React, { useEffect, useState } from "react";
import { History, RefreshCw } from "lucide-react";
import { fetchAccountTransfers, type TransferRecord } from "../core/activity";
import type { DerivedAccount } from "../core/wasmBridge";

interface ActivityViewProps {
  graphqlUrl: string;
  account: DerivedAccount;
  tokenSymbol: string;
}

export const ActivityView: React.FC<ActivityViewProps> = ({
  graphqlUrl,
  account,
  tokenSymbol,
}) => {
  const [items, setItems] = useState<TransferRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(
        await fetchAccountTransfers(graphqlUrl, account.ss58, account.account_hex)
      );
    } catch (e) {
      setError(`Indexer offline (${graphqlUrl}): ${String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.ss58]);

  return (
    <section className="rounded-2xl border border-border bg-panel p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
          <History className="h-4 w-4 text-quantum" /> Transfer History
        </h2>
        <button
          onClick={load}
          className="flex items-center gap-1 rounded-lg border border-border bg-obsidian px-2.5 py-1 text-xs text-slate-300 hover:border-quantum"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && <div className="mb-3 text-xs text-slate-400">{error}</div>}

      <div className="divide-y divide-border/50 font-mono text-xs">
        {items.map((t) => {
          const isOut =
            t.from === account.ss58 || t.from === account.account_hex;
          return (
            <div key={t.id} className="flex items-center justify-between py-2.5">
              <div>
                <div className={isOut ? "text-rose-400" : "text-emerald-400"}>
                  {isOut ? "Sent" : "Received"} · Block #{t.blockHeight}
                </div>
                <div className="text-[11px] text-slate-400">
                  {isOut ? `To ${t.to.slice(0, 14)}…` : `From ${t.from.slice(0, 14)}…`}
                </div>
              </div>
              <div className="font-semibold text-white">
                {isOut ? "-" : "+"}
                {t.amount} {tokenSymbol}
              </div>
            </div>
          );
        })}
        {items.length === 0 && !error && (
          <div className="py-6 text-center text-slate-500">
            No transfers found for this account.
          </div>
        )}
      </div>
    </section>
  );
};
