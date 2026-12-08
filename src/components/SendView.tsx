import React, { useEffect, useRef, useState } from "react";
import { Copy, ExternalLink, Send } from "lucide-react";
import { checkAddress } from "@polkadot/util-crypto";
import {
  WalletChainClient,
  type TxLifecycle,
} from "../core/chainClient";
import { buildSignedTransfer } from "../core/txBuilder";
import { useToast } from "../core/toast";
import type { DerivedAccount } from "../core/wasmBridge";

interface SendViewProps {
  client: WalletChainClient;
  wsUrl: string;
  explorerUrl: string;
  getMnemonic: () => string | null;
  accountIndex: number;
  account: DerivedAccount;
  tokenSymbol: string;
  freeBalance?: string;
  onSuccess: () => void;
}

const LIFECYCLE_STEPS: TxLifecycle[] = [
  "broadcast",
  "ready",
  "inBlock",
  "finalized",
];

const STEP_LABELS: Record<string, string> = {
  broadcast: "Broadcast",
  ready: "Ready (mempool)",
  inBlock: "In Block",
  finalized: "Finalized",
};

const DEFAULT_SS58_PREFIX = 42;

function isValidRecipient(value: string): boolean {
  const v = value.trim();
  if (/^0x[0-9a-fA-F]{64}$/.test(v)) return true;
  const [ok] = checkAddress(v, DEFAULT_SS58_PREFIX);
  return ok;
}

function parsePositiveBigInt(value: string): bigint | null {
  const trimmed = value.trim();
  if (!/^[1-9][0-9]*$/.test(trimmed)) return null;
  try {
    return BigInt(trimmed);
  } catch {
    return null;
  }
}

export const SendView: React.FC<SendViewProps> = ({
  client,
  wsUrl,
  explorerUrl,
  getMnemonic,
  accountIndex,
  account,
  tokenSymbol,
  freeBalance,
  onSuccess,
}) => {
  const toast = useToast();
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [keepAlive, setKeepAlive] = useState(true);
  const [watch, setWatch] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedHex, setSignedHex] = useState<string | null>(null);
  const [nonceInfo, setNonceInfo] = useState<{ nonce: number; size: number } | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [lifecycle, setLifecycle] = useState<TxLifecycle | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const watchUnsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      watchUnsubRef.current?.();
    };
  }, []);

  const recipientValid = recipient.trim().length > 0 && isValidRecipient(recipient);
  const amountBig = parsePositiveBigInt(amount);
  const freeBig = freeBalance !== undefined ? BigInt(freeBalance) : null;
  const amountValid =
    amountBig !== null && (freeBig === null || amountBig <= freeBig);

  const isSelfTransfer =
    recipient.trim() === account.ss58 ||
    recipient.trim().toLowerCase() === account.account_hex.toLowerCase();

  const handleRequestSign = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmOpen(true);
  };

  const executeSignAndSend = async () => {
    setConfirmOpen(false);
    const mnemonic = getMnemonic();
    if (!mnemonic) {
      setError("Wallet is locked. Please unlock again.");
      return;
    }
    setError(null);
    setSignedHex(null);
    setTxHash(null);
    setLifecycle(null);
    setNonceInfo(null);
    setBusy(true);
    watchUnsubRef.current?.();
    try {
      const signed = await buildSignedTransfer(client, {
        wsUrl,
        mnemonic,
        passphrase: "",
        accountIndex,
        senderSs58: account.ss58,
        recipient: recipient.trim(),
        amount: amount.trim(),
        keepAlive,
      });

      if (!watch) {
        setSignedHex(signed.hex);
        setNonceInfo({ nonce: signed.nonce, size: signed.byteLength });
        toast(
          `Signed offline (nonce ${signed.nonce}, ${signed.byteLength} B) — copy the hex to broadcast later`,
          "success"
        );
        return;
      }

      const hash = await client.broadcastExtrinsic(wsUrl, signed.hex);
      setTxHash(hash);
      setNonceInfo({ nonce: signed.nonce, size: signed.byteLength });
      setLifecycle("broadcast");
      onSuccess();

      const unsub = await client.submitAndWatchExtrinsic(
        wsUrl,
        signed.hex,
        (status, detail) => {
          setLifecycle(status);
          if (status === "inBlock") {
            toast(`Transaction included in block (${detail?.slice(0, 14)}…)`, "success");
          } else if (status === "finalized") {
            toast("Transaction finalized", "success");
            unsub();
          } else if (status === "error") {
            toast(`Transaction failed: ${detail ?? "unknown"}`, "error");
            unsub();
          }
        }
      );
      watchUnsubRef.current = unsub;
    } catch (err) {
      setError(String(err));
      toast(String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const stepIndex = lifecycle ? LIFECYCLE_STEPS.indexOf(lifecycle) : -1;

  return (
    <>
    <form
      onSubmit={handleRequestSign}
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
        <div>
          <input
            type="text"
            required
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="Recipient SS58 (checksummed) or 0x-prefixed 32-byte hex"
            className={`w-full rounded-xl border bg-obsidian px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 focus:outline-none ${
              recipient && !recipientValid
                ? "border-rose-500/60 focus:border-rose-500"
                : "border-border focus:border-quantum"
            }`}
          />
          {recipient && !recipientValid && (
            <p className="mt-1 text-[11px] text-rose-400">
              Invalid address — SS58 checksum failed or not 0x + 64 hex chars.
            </p>
          )}
        </div>

        <div className="relative">
          <input
            type="text"
            inputMode="numeric"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={`Amount (${tokenSymbol}, integer)`}
            className="w-full rounded-xl border border-border bg-obsidian px-3 py-2 pr-16 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-quantum focus:outline-none"
          />
          <button
            type="button"
            onClick={() => freeBalance && setAmount(freeBalance)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-quantum/40 bg-quantum/10 px-2 py-0.5 text-[10px] font-semibold text-quantum"
          >
            MAX
          </button>
        </div>
        {freeBalance !== undefined && amount && !amountValid && (
          <p className="text-[11px] text-rose-400">
            Amount must be a positive integer within free balance ({freeBalance}).
          </p>
        )}

        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={keepAlive}
              onChange={(e) => setKeepAlive(e.target.checked)}
              className="rounded border-border bg-obsidian"
            />
            Keep account alive
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={watch}
              onChange={(e) => setWatch(e.target.checked)}
              className="rounded border-border bg-obsidian"
            />
            Broadcast & watch lifecycle (unchecked = offline export)
          </label>
        </div>
      </div>

      <button
        type="submit"
        disabled={busy || !recipientValid || !amountValid}
        className="w-full rounded-xl bg-quantum py-2.5 text-sm font-semibold text-obsidian hover:bg-cyan-300 disabled:opacity-50"
      >
        {busy
          ? "Signing ML-DSA-65..."
          : watch
          ? "Sign, Send & Watch"
          : "Sign Offline (export hex)"}
      </button>

      {signedHex && !watch && (
        <div className="space-y-2 rounded-xl border border-amberpq/40 bg-amberpq/10 p-3">
          <div className="text-xs font-medium text-amberpq">
            Signed offline — nonce {nonceInfo?.nonce}, {nonceInfo?.size} B. Nothing was broadcast.
          </div>
          <div className="max-h-24 overflow-y-auto break-all font-mono text-[10px] text-slate-300">
            {signedHex}
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(signedHex);
              toast("Signed extrinsic hex copied", "success");
            }}
            className="flex items-center gap-1 rounded-md border border-amberpq/40 px-2 py-1 text-[11px] text-amberpq"
          >
            <Copy className="h-3 w-3" /> Copy Signed Hex
          </button>
        </div>
      )}

      {txHash && watch && (
        <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
          <div className="flex items-center justify-between font-mono text-xs text-emerald-200">
            <span>Nonce {nonceInfo?.nonce} · {nonceInfo?.size} B</span>
            <a
              href={explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-quantum hover:underline"
            >
              Explorer <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="break-all font-mono text-[11px] text-slate-200">
            Tx Hash: {txHash}
          </div>

          <div className="flex items-center gap-1">
            {LIFECYCLE_STEPS.map((step, i) => (
              <React.Fragment key={step}>
                <div
                  className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                    lifecycle && i <= stepIndex
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-obsidian text-slate-500"
                  }`}
                >
                  {STEP_LABELS[step]}
                </div>
                {i < LIFECYCLE_STEPS.length - 1 && (
                  <span className="text-slate-600">→</span>
                )}
              </React.Fragment>
            ))}
            {lifecycle === "error" && (
              <div className="ml-2 rounded-md bg-rose-500/20 px-2 py-0.5 text-[10px] font-medium text-rose-300">
                Failed
              </div>
            )}
          </div>
        </div>
      )}
    </form>

    {confirmOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-panel p-6 shadow-2xl">
          <h3 className="text-sm font-semibold text-white">
            Confirm ML-DSA-65 Transaction
          </h3>
          {isSelfTransfer && (
            <div className="rounded-lg border border-amberpq/40 bg-amberpq/10 p-2.5 text-xs text-amberpq">
              Warning: recipient matches your own address (self-transfer).
            </div>
          )}
          <dl className="space-y-2 rounded-xl border border-border bg-obsidian p-3 font-mono text-xs">
            <div>
              <dt className="text-slate-400">From</dt>
              <dd className="break-all text-slate-200">{account.ss58}</dd>
            </div>
            <div>
              <dt className="text-slate-400">To</dt>
              <dd className="break-all text-quantum">{recipient.trim()}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Amount</dt>
              <dd className="font-semibold text-white">
                {amount} {tokenSymbol}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Mode</dt>
              <dd className="text-slate-200">
                {watch ? "Sign & Broadcast" : "Offline Sign Only"}
              </dd>
            </div>
          </dl>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="flex-1 rounded-xl border border-border py-2 text-xs text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={executeSignAndSend}
              className="flex-1 rounded-xl bg-quantum py-2 text-xs font-semibold text-obsidian hover:bg-cyan-300"
            >
              Confirm & Sign
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};
