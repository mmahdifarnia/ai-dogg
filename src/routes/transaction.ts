import { Router, Request, Response } from "express";
import {
  transactionService,
  TransactionError,
} from "../services/transaction.service";
import { logger } from "../lib/logger";

const router: Router = Router();

// POST /api/transaction - Submit a transaction (e.g., item purchase)
router.post("/", async (req: Request, res: Response) => {
  try {
    const { userId, itemId, quantity, signature, timestamp, metadata } =
      req.body;

    logger.info(
      `Transaction request received - User: ${userId}, Item: ${itemId}, Quantity: ${quantity}`
    );

    // Validate required fields
    if (!userId || !itemId || !quantity || !signature || !timestamp) {
      logger.warn(
        "❌ Transaction rejected - Missing required fields",
        req.body
      );
      return res.status(400).json({
        success: false,
        error: {
          code: "MISSING_FIELDS",
          message:
            "userId, itemId, quantity, signature, and timestamp are required",
        },
      });
    }

    // Validate quantity
    if (quantity < 1 || !Number.isInteger(quantity)) {
      logger.warn(`❌ Transaction rejected - Invalid quantity: ${quantity}`);
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_QUANTITY",
          message: "Quantity must be a positive integer",
        },
      });
    }

    // Process transaction
    const transaction = await transactionService.processTransaction({
      userId,
      itemId,
      quantity,
      signature,
      timestamp,
      metadata,
    });

    logger.info(
      `✅ Transaction ${transaction.id} completed successfully for user ${userId}`
    );

    return res.status(201).json({
      success: true,
      message: "Transaction completed successfully",
      data: {
        transaction: {
          id: transaction.id,
          transactionHash: transaction.transactionHash,
          status: transaction.status,
          amount: transaction.amount,
          quantity: transaction.quantity,
          createdAt: transaction.createdAt,
        },
        user: {
          id: transaction.user.id,
          name: transaction.user.name,
          remainingBalance: transaction.user.doggBalance,
        },
        item: {
          id: transaction.item.id,
          name: transaction.item.name,
          remainingStock: transaction.item.stock,
        },
      },
    });
  } catch (error) {
    // Handle TransactionError
    if (error instanceof TransactionError) {
      logger.error(
        `Transaction failed: ${error.code} - ${error.message}`,
        error
      );

      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    // Handle unexpected errors
    logger.error(`Unexpected transaction error: ${error}`);

    return res.status(500).json({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred while processing transaction",
      },
    });
  }
});

export default router;
