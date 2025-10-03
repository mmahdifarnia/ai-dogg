# Jetton Transfer Guide

This guide explains how to use the on-chain Jetton (token) transfer functionality to send $DOGG tokens between wallets on the TON blockchain.

## Overview

The `tonWallet.service.ts` now includes methods to:

- ✅ **Transfer Jetton tokens** (e.g., $DOGG) on-chain
- ✅ **Transfer native TON** between wallets
- ✅ Follow the TEP-74 Jetton standard

## Methods

### 1. `transferJetton()` - Transfer $DOGG Tokens

Transfers Jetton tokens from one wallet to another on the TON blockchain.

**Parameters:**

- `fromWalletAddress`: Sender's TON wallet address
- `fromWalletPrivateKey`: Sender's private key (hex string)
- `toWalletAddress`: Recipient's TON wallet address
- `amount`: Amount of tokens to send (in regular units, not nano-units)
- `memo` (optional): Text comment for the transfer

**Returns:** Transaction hash (string)

**Example:**

```typescript
import { tonWalletService } from "./services/tonWallet.service";

// Transfer 100 $DOGG tokens
const txHash = await tonWalletService.transferJetton(
  "UQAbc123...", // sender address
  "a1b2c3d4e5...", // sender private key (hex)
  "UQDxyz789...", // recipient address
  100, // amount
  "Payment for Power Boost" // optional memo
);

console.log(`Transaction hash: ${txHash}`);
```

### 2. `transferTon()` - Transfer Native TON

Transfers native TON cryptocurrency between wallets.

**Parameters:**

- `fromWalletPrivateKey`: Sender's private key (hex string)
- `toWalletAddress`: Recipient's TON wallet address
- `amount`: Amount of TON to send
- `memo` (optional): Text comment

**Returns:** Transaction hash (string)

**Example:**

```typescript
// Transfer 0.5 TON
const txHash = await tonWalletService.transferTon(
  "a1b2c3d4e5...", // sender private key
  "UQDxyz789...", // recipient address
  0.5, // amount in TON
  "Gas fee refund"
);
```

## Integration with Transaction Service

Here's how you can integrate on-chain transfers with your item purchase flow:

### Scenario: User Purchases Item with On-Chain Transfer

```typescript
import { tonWalletService } from "./services/tonWallet.service";
import { transactionService } from "./services/transaction.service";
import { prisma } from "./lib/prisma";

async function purchaseItemWithOnChainTransfer(
  userId: number,
  itemId: number,
  quantity: number
) {
  try {
    // 1. Get user and item details
    const user = await prisma.user.findUnique({ where: { id: userId } });
    const item = await prisma.item.findUnique({ where: { id: itemId } });

    if (!user || !item) {
      throw new Error("User or item not found");
    }

    // 2. Calculate total amount
    const totalAmount = item.price * quantity;

    // 3. Perform on-chain Jetton transfer to platform treasury
    const platformTreasuryAddress = process.env.PLATFORM_TREASURY_WALLET!;

    const txHash = await tonWalletService.transferJetton(
      user.tonWalletAddress!,
      user.tonWalletPrivateKey!, // Should be encrypted in production!
      platformTreasuryAddress,
      totalAmount,
      `Purchase: ${item.name} x${quantity}`
    );

    console.log(`✅ On-chain transfer completed: ${txHash}`);

    // 4. Update database (deduct balance, decrement stock)
    const transaction = await prisma.$transaction(async (tx) => {
      // Deduct user balance
      await tx.user.update({
        where: { id: userId },
        data: { doggBalance: { decrement: totalAmount } },
      });

      // Decrease item stock
      await tx.item.update({
        where: { id: itemId },
        data: { stock: { decrement: quantity } },
      });

      // Create transaction record with on-chain hash
      return await tx.transaction.create({
        data: {
          userId,
          itemId,
          amount: totalAmount,
          quantity,
          status: "completed",
          transactionHash: txHash, // Store the on-chain tx hash!
        },
      });
    });

    return {
      success: true,
      transaction,
      onChainTxHash: txHash,
    };
  } catch (error) {
    console.error("Purchase failed:", error);
    throw error;
  }
}
```

## Important Notes

### Gas Fees

- **Jetton transfers** require ~0.05 TON for gas fees
- **TON transfers** deduct the amount from sender's balance
- Ensure the sender wallet has enough TON to cover gas fees

### Private Key Security

⚠️ **CRITICAL SECURITY CONSIDERATIONS:**

1. **Never expose private keys in API responses**
2. **Encrypt private keys** in the database (use a strong encryption library)
3. **Use environment variables** for platform wallets
4. **Consider HSM or Key Management Service** for production

**Example of encrypting private keys:**

```typescript
import crypto from "crypto";

// Encryption
function encryptPrivateKey(privateKey: string, secret: string): string {
  const cipher = crypto.createCipher("aes-256-cbc", secret);
  let encrypted = cipher.update(privateKey, "utf8", "hex");
  encrypted += cipher.final("hex");
  return encrypted;
}

// Decryption
function decryptPrivateKey(encryptedKey: string, secret: string): string {
  const decipher = crypto.createDecipher("aes-256-cbc", secret);
  let decrypted = decipher.update(encryptedKey, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}
```

### Transaction Hash

The current implementation generates a deterministic hash. For production:

```typescript
// TODO: Get actual transaction hash from blockchain
// You can query the transaction using TON API after sending
const actualTxHash = await this.tonClient.getTransactions(walletAddress, {
  limit: 1,
});
```

### TEP-74 Jetton Standard

The transfer follows the official Jetton standard:

- **Op-code**: `0xf8a7ea5` (Jetton transfer)
- **Structure**: query_id, amount, destination, response_destination, custom_payload, forward_ton_amount, forward_payload
- **Reference**: https://github.com/ton-blockchain/TEPs/blob/master/text/0074-jettons-standard.md

## Testing

### 1. Test on Testnet

```bash
# Set environment variables
export TON_NETWORK=testnet
export DOGG_TOKEN_ADDRESS=EQTestDoggMasterAddress...
export PLATFORM_TREASURY_WALLET=UQTestTreasuryAddress...
```

### 2. Create Test Wallets

```typescript
const wallet1 = await tonWalletService.createWallet();
const wallet2 = await tonWalletService.createWallet();

console.log("Wallet 1:", wallet1.address);
console.log("Wallet 2:", wallet2.address);
```

### 3. Fund Wallets

- Get test TON from faucet: https://t.me/testgiver_ton_bot
- Deploy a test Jetton contract or use existing testnet Jetton

### 4. Test Transfer

```typescript
const txHash = await tonWalletService.transferJetton(
  wallet1.address,
  wallet1.privateKey,
  wallet2.address,
  50,
  "Test transfer"
);

console.log(`Transfer TX: ${txHash}`);

// Wait a few seconds for blockchain confirmation
await new Promise((resolve) => setTimeout(resolve, 5000));

// Check recipient balance
const balance = await tonWalletService.getDoggBalance(wallet2.address);
console.log(`Recipient balance: ${balance} $DOGG`);
```

## Environment Variables

Add these to your `.env` file:

```bash
# Platform treasury wallet (receives payments)
PLATFORM_TREASURY_WALLET=UQAbc123...

# Encryption secret for private keys
WALLET_ENCRYPTION_SECRET=your-strong-secret-here

# $DOGG Jetton master contract
DOGG_TOKEN_ADDRESS=EQD...
```

## Error Handling

Common errors and solutions:

### "Sender does not have a Jetton wallet"

- **Cause**: User hasn't received any Jettons yet
- **Solution**: Send at least one token to initialize their Jetton wallet

### "Insufficient balance"

- **Cause**: Not enough $DOGG tokens or TON for gas
- **Solution**: Check balances before transfer

### "Invalid address"

- **Cause**: Malformed TON address
- **Solution**: Validate addresses using `isValidAddress()`

### "Transaction failed"

- **Cause**: Network issues, insufficient gas, or contract errors
- **Solution**: Check logs, verify contract addresses, ensure sufficient TON for gas

## Monitoring Transactions

Use TON blockchain explorers:

- **Mainnet**: https://tonviewer.com
- **Testnet**: https://testnet.tonviewer.com

Search by:

- Wallet address
- Transaction hash
- Jetton contract address

## Next Steps

1. **Implement deposit/withdrawal system** - Allow users to move tokens between on-chain and database balances
2. **Add transaction confirmation** - Wait for blockchain confirmation before updating database
3. **Implement refund mechanism** - Handle failed purchases by reversing on-chain transfers
4. **Add webhook notifications** - Notify users when transfers complete
5. **Implement batch transfers** - Send multiple transfers in one transaction

## Resources

- [TON Documentation](https://docs.ton.org)
- [Jetton Standard (TEP-74)](https://github.com/ton-blockchain/TEPs/blob/master/text/0074-jettons-standard.md)
- [@ton/ton SDK](https://github.com/ton-org/ton)
- [TON Center API](https://toncenter.com/api/v2/)
