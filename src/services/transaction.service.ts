import { prisma } from "../lib/prisma";
import { logger } from "../lib/logger";
import { signatureService } from "./signature.service";
import { tonWalletService } from "./tonWallet.service";
import { config } from "../config/config";

export interface CreateTransactionInput {
  userId: number;
  itemId: number;
  quantity: number;
  signature: string;
  timestamp: number;
  metadata?: Record<string, any>;
}

export class TransactionError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = "TransactionError";
  }
}

export class TransactionService {
  /**
   * Process a transaction (e.g., item purchase)
   */
  async processTransaction(input: CreateTransactionInput) {
    const { userId, itemId, quantity, signature, timestamp, metadata } = input;

    logger.info(
      `Processing transaction - User: ${userId}, Item: ${itemId}, Qty: ${quantity}`
    );

    try {
      // 1. Verify timestamp
      if (!signatureService.verifyTimestamp(timestamp)) {
        throw new TransactionError(
          "Transaction timestamp is invalid or expired",
          "INVALID_TIMESTAMP",
          401
        );
      }

      // 2. Verify signature
      const isValidSignature = signatureService.verifySignature(
        { userId, itemId, quantity, timestamp },
        signature
      );

      if (!isValidSignature) {
        logger.warn(
          `❌ Transaction rejected - Invalid signature for user ${userId}`
        );
        throw new TransactionError(
          "Invalid transaction signature",
          "INVALID_SIGNATURE",
          401
        );
      }

      // 3. Check if user exists
      const user = await prisma.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        logger.warn(`❌ Transaction rejected - User ${userId} not found`);
        throw new TransactionError("User not found", "USER_NOT_FOUND", 404);
      }

      // 4. Check if item exists and is active
      const item = await prisma.item.findUnique({
        where: { id: itemId },
      });

      if (!item) {
        logger.warn(`❌ Transaction rejected - Item ${itemId} not found`);
        throw new TransactionError("Item not found", "ITEM_NOT_FOUND", 404);
      }

      if (!item.isActive) {
        logger.warn(`❌ Transaction rejected - Item ${itemId} is inactive`);
        throw new TransactionError(
          "Item is not available for purchase",
          "ITEM_INACTIVE",
          400
        );
      }

      // 5. Check stock availability
      if (item.stock < quantity) {
        logger.warn(
          `❌ Transaction rejected - Insufficient stock for item ${itemId} (requested: ${quantity}, available: ${item.stock})`
        );
        throw new TransactionError(
          `Insufficient stock. Available: ${item.stock}`,
          "OUT_OF_STOCK",
          400
        );
      }

      // 6. Calculate total amount
      const totalAmount = item.price * quantity;

      // 7. Check user balance
      if (user.doggBalance < totalAmount) {
        logger.warn(
          `❌ Transaction rejected - Insufficient balance for user ${userId} (required: ${totalAmount}, available: ${user.doggBalance})`
        );
        throw new TransactionError(
          `Insufficient balance. Required: ${totalAmount} $DOGG`,
          "INSUFFICIENT_BALANCE",
          400
        );
      }

      // 8. Perform on-chain Jetton transfer (if enabled)
      let blockchainTxHash: string | null = null;

      if (config.ton.enableOnChainTransfers) {
        logger.info(
          "🔗 On-chain transfers enabled - initiating Jetton transfer"
        );

        // Validate required configuration
        if (!config.ton.platformTreasuryWallet) {
          throw new TransactionError(
            "Platform treasury wallet not configured",
            "CONFIGURATION_ERROR",
            500
          );
        }

        if (!user.tonWalletAddress || !user.tonWalletPrivateKey) {
          throw new TransactionError(
            "User wallet not configured. Please create a TON wallet first.",
            "WALLET_NOT_FOUND",
            400
          );
        }

        try {
          // Perform the on-chain transfer
          blockchainTxHash = await tonWalletService.transferJetton(
            user.tonWalletAddress,
            user.tonWalletPrivateKey,
            config.ton.platformTreasuryWallet,
            totalAmount,
            `Purchase: ${item.name} x${quantity}`
          );

          logger.info(
            `✅ On-chain Jetton transfer completed. Blockchain TX: ${blockchainTxHash}`
          );
        } catch (error: any) {
          logger.error(
            `❌ On-chain transfer failed for user ${userId}: ${error.message}`
          );
          throw new TransactionError(
            `On-chain transfer failed: ${error.message}`,
            "BLOCKCHAIN_TRANSFER_FAILED",
            500
          );
        }
      } else {
        logger.info(
          "ℹ️  On-chain transfers disabled - using database balance only"
        );
      }

      // 9. Generate transaction hash (use blockchain hash if available)
      const transactionHash =
        blockchainTxHash ||
        signatureService.generateTransactionHash(userId, itemId, timestamp);

      // 10. Execute transaction in database transaction
      const transaction = await prisma.$transaction(async (tx) => {
        // Deduct user balance
        await tx.user.update({
          where: { id: userId },
          data: {
            doggBalance: {
              decrement: totalAmount,
            },
          },
        });

        // Deduct item stock
        await tx.item.update({
          where: { id: itemId },
          data: {
            stock: {
              decrement: quantity,
            },
          },
        });

        // Create transaction record
        const newTransaction = await tx.transaction.create({
          data: {
            userId,
            itemId,
            amount: totalAmount,
            quantity,
            status: "completed",
            signature,
            transactionHash,
            metadata: metadata ? JSON.stringify(metadata) : null,
          },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                doggBalance: true,
              },
            },
            item: {
              select: {
                id: true,
                name: true,
                price: true,
                stock: true,
              },
            },
          },
        });

        return newTransaction;
      });

      logger.info(
        `✅ Transaction completed successfully - Hash: ${transactionHash}, Amount: ${totalAmount} $DOGG`
      );

      return transaction;
    } catch (error) {
      // If it's already a TransactionError, rethrow it
      if (error instanceof TransactionError) {
        throw error;
      }

      // Log and wrap unexpected errors
      logger.error(`Transaction processing error: ${error}`);

      // Handle Prisma errors
      if (error instanceof Error) {
        if (error.message.includes("Unique constraint")) {
          throw new TransactionError(
            "Duplicate transaction detected",
            "DUPLICATE_TRANSACTION",
            409
          );
        }
      }

      throw new TransactionError(
        "Failed to process transaction",
        "PROCESSING_ERROR",
        500
      );
    }
  }
}

export const transactionService = new TransactionService();
