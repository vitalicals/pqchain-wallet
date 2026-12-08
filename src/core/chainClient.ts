import { ApiPromise, WsProvider } from "@polkadot/api";

const pqchainSignedExtensions = {
  PqTxContext: {
    extrinsic: {},
    payload: {
      txContext: "[u8; 14]",
    },
  },
};

export interface AccountChainState {
  freeBalance: string;
  nonce: number;
  genesisHash: string;
  tokenSymbol: string;
}

/**
 * Polkadot.js RPC client for pqchain wallet operations.
 */
export class WalletChainClient {
  private api: ApiPromise | null = null;

  async connect(wsUrl: string): Promise<ApiPromise> {
    if (this.api && this.api.isConnected) return this.api;
    const provider = new WsProvider(wsUrl);
    this.api = await ApiPromise.create({
      provider,
      signedExtensions: pqchainSignedExtensions,
    });
    return this.api;
  }

  async fetchAccountState(wsUrl: string, ss58: string): Promise<AccountChainState> {
    const api = await this.connect(wsUrl);
    const [accountInfo, nonce, genesis, props] = await Promise.all([
      api.query.system.account(ss58),
      api.rpc.system.accountNextIndex(ss58),
      api.rpc.chain.getBlockHash(0),
      api.rpc.system.properties(),
    ]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const free = (accountInfo as any).data?.free?.toString() ?? "0";
    const symbols = props.tokenSymbol.unwrapOrDefault();
    return {
      freeBalance: free,
      nonce: nonce.toNumber(),
      genesisHash: genesis.toHex(),
      tokenSymbol: symbols[0]?.toString() ?? "MINI",
    };
  }

  async broadcastExtrinsic(wsUrl: string, extrinsicHex: string): Promise<string> {
    const api = await this.connect(wsUrl);
    const hash = await api.rpc.author.submitExtrinsic(extrinsicHex);
    return hash.toHex();
  }
}
