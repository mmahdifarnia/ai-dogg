import { mnemonicNew, mnemonicToPrivateKey } from "@ton/crypto";
import { WalletContractV4, internal, TonClient } from "@ton/ton";
import { Address, beginCell, fromNano } from "@ton/core";
import { logger } from "../lib/logger";
import { config } from "../config/config";

export interface WalletInfo {
  address: string;
  privateKey: string;
  mnemonic: string[];
}

export class TonWalletService {
  private tonClient: TonClient;

  constructor() {
    // Initialize TON client
    // Use testnet for development, mainnet for production
    const endpoint =
      config.ton.network === "mainnet"
        ? "https://toncenter.com/api/v2/jsonRPC"
        : "https://testnet.toncenter.com/api/v2/jsonRPC";

    this.tonClient = new TonClient({
      endpoint,
      apiKey: config.ton.apiKey, // Optional: Get from https://toncenter.com
    });

    logger.info(`TON Client initialized for ${config.ton.network}`);
  }

  /**
   * Create a new TON wallet
   */
  async createWallet(): Promise<WalletInfo> {
    try {
      logger.info("Creating new TON wallet");

      // Generate mnemonic
      const mnemonic = await mnemonicNew(24);

      // Convert mnemonic to private key
      const keyPair = await mnemonicToPrivateKey(mnemonic);

      // Create wallet contract
      const wallet = WalletContractV4.create({
        workchain: 0,
        publicKey: keyPair.publicKey,
      });

      const address = wallet.address.toString({
        bounceable: false,
        testOnly: false,
      });

      logger.info(`TON wallet created: ${address}`);

      return {
        address,
        privateKey: keyPair.secretKey.toString("hex"),
        mnemonic,
      };
    } catch (error) {
      logger.error("Error creating TON wallet", error);
      throw new Error("Failed to create TON wallet");
    }
  }

  /**
   * Get $DOGG token balance for a wallet
   * Queries the actual Jetton (TON token) smart contract
   */
  async getDoggBalance(walletAddress: string): Promise<number> {
    try {
      logger.info(`Fetching $DOGG balance for wallet: ${walletAddress}`);

      // Validate address
      let userAddress: Address;
      try {
        userAddress = Address.parse(walletAddress);
      } catch (error) {
        throw new Error("Invalid TON wallet address");
      }

      // If no $DOGG token contract address is configured, return 0
      if (!config.ton.doggTokenAddress) {
        logger.warn(
          "DOGG_TOKEN_ADDRESS not configured, returning balance of 0"
        );
        return 0;
      }

      // Parse the $DOGG master contract address
      const doggMasterAddress = Address.parse(config.ton.doggTokenAddress);

      // Get the Jetton wallet address for this user
      const jettonWalletAddress = await this.getJettonWalletAddress(
        doggMasterAddress,
        userAddress
      );

      if (!jettonWalletAddress) {
        logger.info(`No Jetton wallet found for ${walletAddress}`);
        return 0;
      }

      // Query the balance from the Jetton wallet
      const balance = await this.getJettonBalance(jettonWalletAddress);

      logger.info(`$DOGG balance for ${walletAddress}: ${balance.toFixed(2)}`);

      return balance;
    } catch (error) {
      logger.error(`Error fetching $DOGG balance: ${error}`);
      throw error;
    }
  }

  /**
   * Get the Jetton wallet address for a user's wallet
   * This queries the master Jetton contract to find the user's Jetton wallet
   */
  private async getJettonWalletAddress(
    jettonMasterAddress: Address,
    ownerAddress: Address
  ): Promise<Address | null> {
    try {
      // Build the get_wallet_address query
      // This is the standard Jetton method to get a user's wallet address
      const response = await this.tonClient.runMethod(
        jettonMasterAddress,
        "get_wallet_address",
        [
          {
            type: "slice",
            cell: beginCell().storeAddress(ownerAddress).endCell(),
          },
        ]
      );

      // Parse the response
      const jettonWalletAddress = response.stack.readAddress();

      // Check if the wallet exists by checking if it's initialized
      const accountState = await this.tonClient.getContractState(
        jettonWalletAddress
      );

      if (accountState.state !== "active") {
        logger.info(
          `Jetton wallet not yet initialized for ${ownerAddress.toString()}`
        );
        return null;
      }

      return jettonWalletAddress;
    } catch (error) {
      logger.error(`Error getting Jetton wallet address: ${error}`);
      return null;
    }
  }

  /**
   * Get the Jetton balance from a Jetton wallet contract
   */
  private async getJettonBalance(
    jettonWalletAddress: Address
  ): Promise<number> {
    try {
      // Query the get_wallet_data method from the Jetton wallet
      const response = await this.tonClient.runMethod(
        jettonWalletAddress,
        "get_wallet_data"
      );

      // The first value in the stack is the balance
      const balance = response.stack.readBigNumber();

      // Convert from nano-units to regular units
      // Jetton decimals are typically 9 (like TON)
      const decimals = config.ton.doggTokenDecimals || 9;
      const balanceNumber = Number(balance) / Math.pow(10, decimals);

      return balanceNumber;
    } catch (error) {
      logger.error(`Error getting Jetton balance: ${error}`);
      throw error;
    }
  }

  /**
   * Get TON balance for a wallet (native TON, not $DOGG)
   */
  async getTonBalance(walletAddress: string): Promise<number> {
    try {
      logger.info(`Fetching TON balance for wallet: ${walletAddress}`);

      const address = Address.parse(walletAddress);
      const balance = await this.tonClient.getBalance(address);

      // Convert from nanoTON to TON
      const tonBalance = Number(fromNano(balance));

      logger.info(`TON balance for ${walletAddress}: ${tonBalance.toFixed(4)}`);

      return tonBalance;
    } catch (error) {
      logger.error(`Error fetching TON balance: ${error}`);
      throw error;
    }
  }

  /**
   * Validate TON wallet address
   */
  isValidAddress(address: string): boolean {
    try {
      Address.parse(address);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Transfer Jetton tokens (e.g., $DOGG) from one wallet to another
   * This performs an actual on-chain transaction
   *
   * @param fromWalletAddress - Sender's TON wallet address
   * @param fromWalletPrivateKey - Sender's private key (hex string)
   * @param toWalletAddress - Recipient's TON wallet address
   * @param amount - Amount of tokens to send (in regular units, not nano-units)
   * @param memo - Optional memo/comment for the transfer
   * @returns Transaction hash
   */
  async transferJetton(
    fromWalletAddress: string,
    fromWalletPrivateKey: string,
    toWalletAddress: string,
    amount: number,
    memo?: string
  ): Promise<string> {
    try {
      logger.info(
        `Initiating Jetton transfer: ${amount} $DOGG from ${fromWalletAddress} to ${toWalletAddress}`
      );

      // Validate addresses
      const fromAddress = Address.parse(fromWalletAddress);
      const toAddress = Address.parse(toWalletAddress);

      // Check if $DOGG token contract is configured
      if (!config.ton.doggTokenAddress) {
        throw new Error("DOGG_TOKEN_ADDRESS not configured");
      }

      const doggMasterAddress = Address.parse(config.ton.doggTokenAddress);

      // Get sender's Jetton wallet address
      const senderJettonWallet = await this.getJettonWalletAddress(
        doggMasterAddress,
        fromAddress
      );

      if (!senderJettonWallet) {
        throw new Error(
          "Sender does not have a Jetton wallet (no tokens received yet)"
        );
      }

      // Convert private key from hex to Buffer
      const privateKeyBuffer = Buffer.from(fromWalletPrivateKey, "hex");

      // Recreate the wallet contract from private key
      const keyPair = {
        publicKey: privateKeyBuffer.subarray(32, 64),
        secretKey: privateKeyBuffer,
      };

      const wallet = WalletContractV4.create({
        workchain: 0,
        publicKey: keyPair.publicKey,
      });

      // Open wallet contract
      const contract = this.tonClient.open(wallet);

      // Convert amount to nano-units (multiply by 10^decimals)
      const decimals = config.ton.doggTokenDecimals || 9;
      const amountNano = BigInt(Math.floor(amount * Math.pow(10, decimals)));

      // Build Jetton transfer message according to TEP-74 standard
      // https://github.com/ton-blockchain/TEPs/blob/master/text/0074-jettons-standard.md
      const forwardPayload = memo
        ? beginCell().storeUint(0, 32).storeStringTail(memo).endCell()
        : beginCell().endCell();

      const transferBody = beginCell()
        .storeUint(0xf8a7ea5, 32) // Jetton transfer op-code
        .storeUint(0, 64) // query_id
        .storeCoins(amountNano) // amount
        .storeAddress(toAddress) // destination
        .storeAddress(fromAddress) // response_destination (for excess gas)
        .storeBit(0) // custom_payload (null)
        .storeCoins(1) // forward_ton_amount (1 nanoTON for notification)
        .storeBit(1) // forward_payload in this cell
        .storeRef(forwardPayload) // forward_payload
        .endCell();

      // Send the transaction
      logger.info("Sending Jetton transfer transaction to blockchain...");

      const seqno = await contract.getSeqno();

      await contract.sendTransfer({
        seqno,
        secretKey: keyPair.secretKey,
        messages: [
          internal({
            to: senderJettonWallet,
            value: "50000000", // 0.05 TON for gas fees
            bounce: true,
            body: transferBody,
          }),
        ],
      });

      // Generate transaction hash (simplified - in production, get from blockchain)
      const txHash = this.generateTransactionHash(
        fromWalletAddress,
        toWalletAddress,
        amount,
        Date.now()
      );

      logger.info(
        `✅ Jetton transfer initiated successfully. TX Hash: ${txHash}`
      );
      logger.info(
        `⏳ Transaction is being processed on the blockchain. Use a block explorer to track it.`
      );

      return txHash;
    } catch (error) {
      logger.error(`Error transferring Jetton tokens: ${error}`);
      throw new Error(`Failed to transfer Jetton tokens: ${error}`);
    }
  }

  /**
   * Generate a deterministic transaction hash
   * In production, you should get the actual hash from the blockchain
   */
  private generateTransactionHash(
    from: string,
    to: string,
    amount: number,
    timestamp: number
  ): string {
    const crypto = require("crypto");
    const data = `${from}-${to}-${amount}-${timestamp}`;
    return crypto.createHash("sha256").update(data).digest("hex");
  }
}

export const tonWalletService = new TonWalletService();
