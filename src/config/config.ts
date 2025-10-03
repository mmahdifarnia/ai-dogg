import { IConfig } from "./config.interface";

export const config: IConfig = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || "development",
  // TON Blockchain Configuration
  ton: {
    network: (process.env.TON_NETWORK as "mainnet" | "testnet") || "testnet",
    apiKey: process.env.TON_API_KEY, // Optional: Get from https://toncenter.com
    doggTokenAddress: process.env.DOGG_TOKEN_ADDRESS, // Jetton master contract address
    doggTokenDecimals: Number(process.env.DOGG_TOKEN_DECIMALS) || 9,
    platformTreasuryWallet: process.env.PLATFORM_TREASURY_WALLET, // Platform wallet to receive payments
    enableOnChainTransfers: process.env.ENABLE_ONCHAIN_TRANSFERS === "true", // Enable on-chain transfers (default: false)
  },
  db: {
    database_url: process.env.DATABASE_URL!,
  },

  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:3000",
};
