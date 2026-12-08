import { u8aToHex } from "@polkadot/util";
import { WalletChainClient } from "./chainClient";
import { signTxPayload } from "./wasmBridge";

export interface SendTransferParams {
  wsUrl: string;
  mnemonic: string;
  passphrase: string;
  accountIndex: number;
  senderSs58: string;
  recipient: string;
  amount: string;
  keepAlive: boolean;
}

export interface SendTransferResult {
  txHash: string;
  nonce: number;
  byteLength: number;
}

/**
 * Construct a `Balances::transfer_allow_death` or `transfer_keep_alive` extrinsic,
 * sign its SCALE payload (with `PqTxContext`) via `pq-wallet-core` WASM (ML-DSA-65),
 * and broadcast via `author_submitExtrinsic`.
 */
export async function signAndSendTransfer(
  client: WalletChainClient,
  params: SendTransferParams
): Promise<SendTransferResult> {
  const api = await client.connect(params.wsUrl);
  const [nonce, genesisHash] = await Promise.all([
    api.rpc.system.accountNextIndex(params.senderSs58),
    api.rpc.chain.getBlockHash(0),
  ]);

  const tx = params.keepAlive
    ? api.tx.balances.transferKeepAlive(params.recipient, params.amount)
    : api.tx.balances.transferAllowDeath(params.recipient, params.amount);

  const era = api.registry.createType("ExtrinsicEra", { current: 0, period: 0 });
  const payload = api.registry.createType("ExtrinsicPayload", {
    method: tx.method.toHex(),
    nonce,
    genesisHash,
    blockHash: genesisHash,
    era,
    specVersion: api.runtimeVersion.specVersion,
    transactionVersion: api.runtimeVersion.transactionVersion,
    txContext: "0x70712d636861696e2f74782f7631", // b"pq-chain/tx/v1"
  });

  const sigBytes = await signTxPayload(
    params.mnemonic,
    params.passphrase,
    params.accountIndex,
    payload.toU8a(true)
  );

  tx.addSignature(params.senderSs58, u8aToHex(sigBytes), payload.toHex());
  const encoded = tx.toU8a();
  const txHash = await client.broadcastExtrinsic(params.wsUrl, u8aToHex(encoded));

  return {
    txHash,
    nonce: nonce.toNumber(),
    byteLength: encoded.length,
  };
}
