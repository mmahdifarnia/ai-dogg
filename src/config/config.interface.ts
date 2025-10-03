export interface IConfig {
  port: number;
  nodeEnv: string;
  db: IDConfig;
  ton: ITONConfig;
  corsOrigin: string;
}

export interface IDConfig {
  database_url: string;
}

export interface ITONConfig {
  network: "mainnet" | "testnet";
  apiKey?: string;
  doggTokenAddress?: string;
  doggTokenDecimals: number;
  platformTreasuryWallet?: string;
  enableOnChainTransfers: boolean;
}
