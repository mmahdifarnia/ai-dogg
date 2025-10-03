import crypto from "crypto";
import { logger } from "../lib/logger";

export interface TransactionPayload {
  userId: number;
  itemId: number;
  quantity: number;
  timestamp: number;
  nonce?: string;
}

export class SignatureService {
  private secret: string;

  constructor() {
    this.secret = process.env.TRANSACTION_SECRET || "default-secret-key";

    if (this.secret === "default-secret-key") {
      logger.warn(
        "⚠️  Using default transaction secret. Set TRANSACTION_SECRET in environment variables for production!"
      );
    }
  }

  /**
   * Generate signature for a transaction payload
   */
  generateSignature(payload: TransactionPayload): string {
    const data = this.serializePayload(payload);
    const signature = crypto
      .createHmac("sha256", this.secret)
      .update(data)
      .digest("hex");

    logger.debug(`Generated signature for payload: ${data}`);
    return signature;
  }

  /**
   * Verify transaction signature
   */
  verifySignature(payload: TransactionPayload, signature: string): boolean {
    try {
      const expectedSignature = this.generateSignature(payload);
      const isValid = crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature)
      );

      if (isValid) {
        logger.info("✅ Signature verification successful");
      } else {
        logger.warn("❌ Signature verification failed - Invalid signature");
      }

      return isValid;
    } catch (error) {
      logger.error(`Signature verification error: ${error}`);
      return false;
    }
  }

  /**
   * Verify timestamp is within acceptable range (5 minutes)
   */
  verifyTimestamp(timestamp: number): boolean {
    const now = Date.now();
    const diff = Math.abs(now - timestamp);
    const maxAge = 5 * 60 * 1000; // 5 minutes

    if (diff > maxAge) {
      logger.warn(
        `❌ Timestamp verification failed - Request too old (${diff}ms > ${maxAge}ms)`
      );
      return false;
    }

    logger.debug(`✅ Timestamp verification successful (${diff}ms old)`);
    return true;
  }

  /**
   * Serialize payload for consistent hashing
   */
  private serializePayload(payload: TransactionPayload): string {
    return JSON.stringify({
      userId: payload.userId,
      itemId: payload.itemId,
      quantity: payload.quantity,
      timestamp: payload.timestamp,
      ...(payload.nonce && { nonce: payload.nonce }),
    });
  }

  /**
   * Generate transaction hash for unique identification
   */
  generateTransactionHash(
    userId: number,
    itemId: number,
    timestamp: number
  ): string {
    const data = `${userId}-${itemId}-${timestamp}-${Date.now()}`;
    return crypto.createHash("sha256").update(data).digest("hex");
  }
}

export const signatureService = new SignatureService();
