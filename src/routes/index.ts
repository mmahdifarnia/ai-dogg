import { Router } from "express";
import userApiRoutes from "./user";
import transactionRoutes from "./transaction";

const router: Router = Router();

// API routes
router.use("/user", userApiRoutes);
router.use("/transaction", transactionRoutes);

// API info endpoint
router.get("/", (req, res) => {
  res.json({
    message: "AiDogg API",
    version: "1.0.0",
    endpoints: {
      userRegister: "/api/user/register",
      userBalance: "/api/user/balance",
      transaction: "/api/transaction",
      userTransactions: "/api/transaction/user/:userId",
      health: "/health",
    },
  });
});

export default router;
