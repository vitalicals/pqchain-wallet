import { u8aToHex } from "@polkadot/util";
import { blake2AsU8a } from "@polkadot/util-crypto";
import { WalletChainClient } from "./chainClient";
import { signTxPayload } from "./wasmBridge";

export interface SignedTransfer {
  hex: string;
  nonce: number;
  byteLength: number;
}

export interface BuildTransferParams {
  wsUrl: string;
  mnemonic: string;
  passphrase: string;
  accountIndex: number;
  senderSs58: string;
  recipient: string;
  amount: string;
  keepAlive: boolean;
}

/**
 * Construct a `Balances::transfer_allow_death` or `transfer_keep_alive`
 * extrinsic and sign its SCALE payload (with `PqTxContext`) via
 * `pq-wallet-core` WASM (ML-DSA-65).
 *
 * Matches Substrate `SignedPayload::using_encoded` semantics:
 * payloads longer than 256 bytes are hashed with BLAKE2b-256 prior to signing.
 */
export async function buildSignedTransfer(
  client: WalletChainClient,
  params: BuildTransferParams
): Promise<SignedTransfer> {
  if (!/^[1-9][0-9]*$/.test(params.amount)) {
    throw new Error("Amount must be a positive integer string");
  }

  const api = await client.connect(params.wsUrl);
  const [nonce, genesisHash] = await Promise.all([
    api.rpc.system.accountNextIndex(params.senderSs58),
    api.rpc.chain.getBlockHash(0),
  ]);

  const tx = params.keepAlive
    ? api.tx.balances.transferKeepAlive(params.recipient, params.amount)
    : api.tx.balances.transferAllowDeath(params.recipient, params.amount);

  // Explicit Immortal era (0x00) to avoid ambiguous era encoding
  const era = api.registry.createType("ExtrinsicEra", "0x00");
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

  const rawPayload = payload.toU8a(true);
  const signingPreimage =
    rawPayload.length > 256 ? blake2AsU8a(rawPayload, 256) : rawPayload;

  const sigBytes = await signTxPayload(
    params.mnemonic,
    params.passphrase,
    params.accountIndex,
    signingPreimage
  );

  tx.addSignature(params.senderSs58, u8aToHex(sigBytes), payload.toHex());
  const encoded = tx.toU8a();

  return {
    hex: u8aToHex(encoded),
    nonce: nonce.toNumber(),
    byteLength: encoded.length,
  };
}
