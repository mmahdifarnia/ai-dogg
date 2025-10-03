import { Router, Request, Response } from "express";
import { userService } from "../services/user.service";
import { logger } from "../lib/logger";

const router: Router = Router();

// POST /api/user/register - Register user with Telegram ID and create TON wallet
router.post("/register", async (req: Request, res: Response) => {
  try {
    const { telegramId, name, email } = req.body;

    const result = await userService.registerUser({ telegramId, name, email });

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: result,
    });
  } catch (error: any) {
    logger.error(`Registration error: ${error.message}`, error);

    if (error.code === "P2002") {
      return res.status(400).json({
        success: false,
        message: "User already exists",
      });
    }

    const statusCode =
      error.message.includes("required") ||
      error.message.includes("already exists")
        ? 400
        : 500;

    return res.status(statusCode).json({
      success: false,
      message: error.message || "Failed to register user",
    });
  }
});

// GET /api/user/balance - Check $DOGG balance
router.get("/balance", async (req: Request, res: Response) => {
  try {
    const { telegramId, walletAddress } = req.query;

    const result = await userService.getBalance({
      telegramId: telegramId as string | undefined,
      walletAddress: walletAddress as string | undefined,
    });

    return res.json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    logger.error(`Balance check error: ${error.message}`, error);

    const statusCode = error.message.includes("required")
      ? 400
      : error.message.includes("not found")
      ? 404
      : 500;

    return res.status(statusCode).json({
      success: false,
      message: error.message || "Failed to fetch balance",
    });
  }
});

export default router;
