# On-Chain Transaction Integration Guide

This guide explains how the transaction API now supports **actual blockchain Jetton transfers** when users purchase items.

## Overview

The `/api/transaction` endpoint now has **two modes**:

1. **Database-Only Mode** (default): Fast, no gas fees, balances stored in PostgreSQL
2. **On-Chain Mode**: Real blockchain transfers, requires gas fees, fully decentralized

## Configuration

### Environment Variables

Add these to your `.env` file:

```bash
# Enable on-chain transfers (default: false)
ENABLE_ONCHAIN_TRANSFERS=true

# Platform wallet that receives payments
PLATFORM_TREASURY_WALLET=UQAbc123...your-wallet-address

# $DOGG Jetton contract address
DOGG_TOKEN_ADDRESS=EQD...jetton-master-contract

# TON network (testnet or mainnet)
TON_NETWORK=testnet
```

### Mode Selection

#### Database-Only Mode (Default)

```bash
ENABLE_ONCHAIN_TRANSFERS=false
```

**Characteristics:**

- ✅ Instant transactions
- ✅ No gas fees
- ✅ Perfect for gaming (frequent micro-transactions)
- ❌ Not decentralized (balances in database)
- ❌ Requires deposit/withdrawal system

**Use When:**

- Building a game with frequent transactions
- Want instant, free transactions
- Planning to implement deposit/withdrawal flow

#### On-Chain Mode

```bash
ENABLE_ONCHAIN_TRANSFERS=true
PLATFORM_TREASURY_WALLET=UQAbc...
```

**Characteristics:**

- ✅ Fully decentralized
- ✅ Transparent on blockchain
- ✅ Real Jetton transfers
- ❌ Requires ~0.05 TON gas per transaction
- ❌ Slower (blockchain confirmation time)
- ❌ User needs TON for gas fees

**Use When:**

- Full decentralization is required
- Compliance/audit requirements
- User owns their tokens completely

## How It Works

### Transaction Flow (On-Chain Mode)

When `ENABLE_ONCHAIN_TRANSFERS=true`:

```
1. API receives purchase request
2. Validates signature & timestamp
3. Checks user exists
4. Validates item exists & is active
5. Checks item stock availability
6. Checks user's database balance (doggBalance)
   ↓
7. 🔗 PERFORMS ON-CHAIN JETTON TRANSFER 🔗
   - Transfers $DOGG from user's wallet
   - To platform treasury wallet
   - Amount: item.price * quantity
   - Uses user's private key (encrypted in DB)
   ↓
8. Updates database:
   - Deducts user.doggBalance
   - Decrements item.stock
   - Creates transaction record with blockchain TX hash
9. Returns response with blockchain transaction hash
```

### API Request Example

The API request **remains the same** regardless of mode:

```bash
POST /api/transaction
Content-Type: application/json

{
  "userId": 1,
  "itemId": 3,
  "quantity": 2,
  "signature": "abc123...",
  "timestamp": 1704067200000,
  "metadata": {
    "source": "game",
    "level": 5
  }
}
```

### API Response (On-Chain Mode)

```json
{
  "success": true,
  "message": "Transaction completed successfully",
  "data": {
    "transaction": {
      "id": 42,
      "transactionHash": "7a8f9b...", // ← Real blockchain TX hash!
      "status": "completed",
      "amount": 1000,
      "quantity": 2,
      "createdAt": "2024-01-01T00:00:00.000Z"
    },
    "user": {
      "id": 1,
      "name": "Player One",
      "remainingBalance": 9000
    },
    "item": {
      "id": 3,
      "name": "Golden Collar",
      "remainingStock": 8
    },
    "blockchain": {
      "txHash": "7a8f9b...",
      "explorerUrl": "https://tonviewer.com/transaction/7a8f9b..."
    }
  }
}
```

## Error Handling

### New Error Codes (On-Chain Mode)

#### `CONFIGURATION_ERROR` (500)

```json
{
  "success": false,
  "error": {
    "code": "CONFIGURATION_ERROR",
    "message": "Platform treasury wallet not configured"
  }
}
```

**Cause:** `PLATFORM_TREASURY_WALLET` not set in `.env`  
**Solution:** Set the environment variable

#### `WALLET_NOT_FOUND` (400)

```json
{
  "success": false,
  "error": {
    "code": "WALLET_NOT_FOUND",
    "message": "User wallet not configured. Please create a TON wallet first."
  }
}
```

**Cause:** User doesn't have a TON wallet  
**Solution:** Create wallet via `POST /api/v1/users/:userId/wallet`

#### `BLOCKCHAIN_TRANSFER_FAILED` (500)

```json
{
  "success": false,
  "error": {
    "code": "BLOCKCHAIN_TRANSFER_FAILED",
    "message": "On-chain transfer failed: Insufficient TON for gas fees"
  }
}
```

**Common Causes:**

- User wallet has no TON for gas fees (need ~0.05 TON)
- User doesn't have a Jetton wallet (hasn't received $DOGG before)
- Network issues
- Invalid contract addresses

**Solutions:**

- Ensure user has TON balance for gas
- Initialize user's Jetton wallet first
- Check network connectivity
- Verify `DOGG_TOKEN_ADDRESS` is correct

## Prerequisites for Users

When `ENABLE_ONCHAIN_TRANSFERS=true`, users need:

1. **TON Wallet** - Created via API or imported
2. **$DOGG Tokens** - In their wallet (not just database balance)
3. **TON Balance** - ~0.05 TON per transaction for gas fees
4. **Jetton Wallet Initialized** - Received at least one $DOGG token transfer

### Setting Up Users

```typescript
// 1. Create TON wallet for user
POST /api/v1/users/:userId/wallet

// 2. Fund user's wallet with TON (for gas fees)
// User needs to receive TON from faucet or exchange

// 3. Send initial $DOGG tokens to initialize Jetton wallet
// Use tonWalletService.transferJetton() or send from another wallet

// 4. User is ready to make purchases!
```

## Hybrid Approach (Recommended for Games)

For the best user experience in gaming applications:

### Deposit/Withdrawal System

```
┌─────────────┐
│ User's TON  │
│   Wallet    │  ← Real $DOGG tokens on blockchain
│  (On-Chain) │
└──────┬──────┘
       │
       │ Deposit (on-chain transfer)
       ↓
┌─────────────┐
│  Database   │
│   Balance   │  ← Fast gaming balance
│ (doggBalance)│
└──────┬──────┘
       │
       │ In-game purchases (instant)
       ↓
┌─────────────┐
│   Items     │
│  Purchased  │
└─────────────┘
       │
       │ Withdraw (on-chain transfer)
       ↓
┌─────────────┐
│ User's TON  │
│   Wallet    │
└─────────────┘
```

### Implementation

1. **Deposit:** User transfers $DOGG to platform → Database balance increases
2. **Play:** All purchases use database balance (fast, free)
3. **Withdraw:** User requests → Platform transfers $DOGG back to user's wallet

**Benefits:**

- Lightning-fast in-game transactions
- No gas fees for purchases
- Users can withdraw to blockchain anytime
- Fully auditable

## Testing

### Test On-Chain Mode

1. **Set up environment:**

```bash
ENABLE_ONCHAIN_TRANSFERS=true
PLATFORM_TREASURY_WALLET=UQTest...
DOGG_TOKEN_ADDRESS=EQTest...
TON_NETWORK=testnet
```

2. **Create test user with wallet:**

```bash
POST /api/v1/users
{
  "name": "Test User",
  "email": "test@example.com"
}

POST /api/v1/users/1/wallet
# Returns wallet address and mnemonic
```

3. **Fund the wallet:**

```bash
# Get test TON from faucet
# Visit: https://t.me/testgiver_ton_bot

# Send test $DOGG tokens to user's wallet
# (You'll need a test Jetton contract)
```

4. **Make a test purchase:**

```bash
# Generate signature
ts-node src/utils/generateSignature.ts

# Submit transaction
curl -X POST http://localhost:3000/api/transaction \
  -H "Content-Type: application/json" \
  -d '{
    "userId": 1,
    "itemId": 1,
    "quantity": 1,
    "signature": "generated-signature",
    "timestamp": 1704067200000
  }'
```

5. **Verify on blockchain:**

```bash
# Check transaction on explorer:
https://testnet.tonviewer.com/transaction/{txHash}

# Verify treasury wallet received tokens:
https://testnet.tonviewer.com/{PLATFORM_TREASURY_WALLET}
```

## Monitoring & Logging

### Log Messages

**On-Chain Mode Enabled:**

```
🔗 On-chain transfers enabled - initiating Jetton transfer
✅ On-chain Jetton transfer completed. Blockchain TX: 7a8f9b...
```

**On-Chain Mode Disabled:**

```
ℹ️  On-chain transfers disabled - using database balance only
```

**Errors:**

```
❌ On-chain transfer failed for user 1: Insufficient TON for gas fees
```

### Monitoring Checklist

- [ ] Monitor treasury wallet balance
- [ ] Track failed blockchain transfers
- [ ] Alert on configuration errors
- [ ] Monitor gas fee costs
- [ ] Track transaction confirmation times

## Security Considerations

### Private Key Protection

⚠️ **CRITICAL:** User private keys are stored in the database!

**Production Requirements:**

1. **Encrypt private keys** using strong encryption
2. **Use environment variable** for encryption key
3. **Never log** private keys
4. **Implement key rotation**
5. **Consider HSM** for production

**Example Encryption:**

```typescript
import crypto from 'crypto';

// Encrypt before storing
const encryptedKey = encrypt(privateKey, process.env.ENCRYPTION_KEY);
await prisma.user.update({
  where: { id: userId },
  data: { tonWalletPrivateKey: encryptedKey }
});

// Decrypt before using
const decryptedKey = decrypt(user.tonWalletPrivateKey, process.env.ENCRYPTION_KEY);
await tonWalletService.transferJetton(..., decryptedKey, ...);
```

### Treasury Wallet Security

1. **Use multisig** for mainnet treasury
2. **Regular audits** of treasury balance
3. **Monitor** for unauthorized withdrawals
4. **Cold storage** for excess funds

## Migration Guide

### Switching from Database-Only to On-Chain

1. **Prepare treasury wallet:**

```bash
# Create dedicated treasury wallet
# Securely store mnemonic
# Add to .env
PLATFORM_TREASURY_WALLET=UQAbc...
```

2. **Ensure all users have wallets:**

```sql
SELECT COUNT(*) FROM users WHERE tonWalletAddress IS NULL;
-- If > 0, create wallets for those users
```

3. **Test on testnet first:**

```bash
TON_NETWORK=testnet
ENABLE_ONCHAIN_TRANSFERS=true
# Run full test suite
```

4. **Enable on mainnet:**

```bash
TON_NETWORK=mainnet
DOGG_TOKEN_ADDRESS=EQ...mainnet-address
PLATFORM_TREASURY_WALLET=UQ...mainnet-treasury
ENABLE_ONCHAIN_TRANSFERS=true
```

5. **Monitor closely:**

- Watch for errors
- Track gas costs
- Verify transactions on explorer

### Switching from On-Chain to Database-Only

Simply set:

```bash
ENABLE_ONCHAIN_TRANSFERS=false
```

No other changes needed. Existing transactions remain recorded.

## Best Practices

1. **Start with database-only** during development
2. **Test on-chain mode** thoroughly on testnet
3. **Monitor gas costs** before enabling on mainnet
4. **Implement deposit/withdrawal** for best UX
5. **Encrypt private keys** in production
6. **Use multisig** for treasury on mainnet
7. **Set up monitoring** and alerts
8. **Document** your mode choice for your team

## Troubleshooting

### "Platform treasury wallet not configured"

- Set `PLATFORM_TREASURY_WALLET` in `.env`
- Restart the server

### "User wallet not configured"

- Create wallet: `POST /api/v1/users/:userId/wallet`
- Ensure user has `tonWalletAddress` and `tonWalletPrivateKey`

### "On-chain transfer failed: Insufficient TON for gas fees"

- User needs ~0.05 TON in their wallet
- Send TON to user's wallet address

### "On-chain transfer failed: Sender does not have a Jetton wallet"

- User needs to receive at least one $DOGG token first
- Send initial $DOGG to initialize their Jetton wallet

### Transactions work in database-only but fail in on-chain mode

- Check user has TON for gas
- Verify `DOGG_TOKEN_ADDRESS` is correct
- Ensure user has received $DOGG before (Jetton wallet initialized)
- Check TON network matches contract deployment

## Resources

- [Jetton Transfer Guide](./JETTON_TRANSFER_GUIDE.md)
- [TON Integration Guide](./TON_INTEGRATION.md)
- [Transaction API Documentation](./TRANSACTION_API.md)
- [TON Documentation](https://docs.ton.org)
- [Jetton Standard (TEP-74)](https://github.com/ton-blockchain/TEPs/blob/master/text/0074-jettons-standard.md)
