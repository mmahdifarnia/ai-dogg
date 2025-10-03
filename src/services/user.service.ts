import { prisma } from "../lib/prisma";
import { logger } from "../lib/logger";
import { tonWalletService } from "./tonWallet.service";

interface RegisterUserInput {
  telegramId: string;
  name: string;
  email?: string;
}

class UserService {
  async registerUser(input: RegisterUserInput) {
    const { telegramId, name, email } = input;

    logger.info(`Registration attempt for Telegram ID: ${telegramId}`);

    // Validate required fields
    if (!telegramId || !name) {
      logger.warn("Registration failed: Missing required fields");
      throw new Error("Telegram ID and name are required");
    }

    // Check if user already exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ telegramId }, ...(email ? [{ email }] : [])],
      },
    });

    if (existingUser) {
      logger.warn(
        `Registration failed: User already exists (Telegram ID: ${telegramId})`
      );
      throw new Error("User with this Telegram ID or email already exists");
    }

    // Create TON wallet
    logger.info(`Creating TON wallet for user: ${telegramId}`);
    const wallet = await tonWalletService.createWallet();

    // Create user in database
    const newUser = await prisma.user.create({
      data: {
        name,
        email: email || `telegram_${telegramId}@aidogg.app`,
        telegramId,
        tonWalletAddress: wallet.address,
        tonWalletPrivateKey: wallet.privateKey, // TODO: Encrypt in production
        doggBalance: 0,
      },
      select: {
        id: true,
        name: true,
        email: true,
        telegramId: true,
        tonWalletAddress: true,
        doggBalance: true,
        createdAt: true,
      },
    });

    logger.info(
      `User registered successfully: ${newUser.id} (Telegram ID: ${telegramId})`
    );

    return {
      user: newUser,
      wallet: {
        address: wallet.address,
        mnemonic: wallet.mnemonic,
      },
    };
  }

  async getBalance(identifier: {
    telegramId?: string;
    walletAddress?: string;
  }) {
    const { telegramId, walletAddress } = identifier;

    logger.info(
      `Balance check request - Telegram ID: ${telegramId}, Wallet: ${walletAddress}`
    );

    if (!telegramId && !walletAddress) {
      logger.warn("Balance check failed: Missing identifier");
      throw new Error("Telegram ID or wallet address is required");
    }

    // Find user
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          ...(telegramId ? [{ telegramId }] : []),
          ...(walletAddress ? [{ tonWalletAddress: walletAddress }] : []),
        ],
      },
      select: {
        id: true,
        name: true,
        telegramId: true,
        tonWalletAddress: true,
        doggBalance: true,
      },
    });

    if (!user || !user.tonWalletAddress) {
      logger.warn(`Balance check failed: User not found or no wallet`);
      throw new Error("User not found or wallet not created");
    }

    // Get balance from TON network
    logger.info(
      `Fetching on-chain balance for wallet: ${user.tonWalletAddress}`
    );
    const onChainBalance = await tonWalletService.getDoggBalance(
      user.tonWalletAddress
    );

    // Update database balance
    await prisma.user.update({
      where: { id: user.id },
      data: { doggBalance: onChainBalance },
    });

    logger.info(`Balance updated for user ${user.id}: ${onChainBalance} $DOGG`);

    return {
      user: {
        id: user.id,
        name: user.name,
        telegramId: user.telegramId,
        walletAddress: user.tonWalletAddress,
      },
      balance: {
        dogg: onChainBalance,
      },
    };
  }
}

export const userService = new UserService();
