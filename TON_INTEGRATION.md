# TON Blockchain Integration Guide

This document explains how the $DOGG token integration with TON blockchain works.

## Overview

The application integrates with the TON (The Open Network) blockchain to:

- Create TON wallets for users
- Query $DOGG token balances (Jetton standard)
- Query native TON balances
- Validate TON wallet addresses
- **Transfer Jetton tokens (e.g., $DOGG) on-chain**
- **Transfer native TON between wallets**

## Architecture

### Jetton Token Standard

$DOGG is a Jetton token on TON. Jettons are TON's standard for fungible tokens (similar to ERC-20 on Ethereum).

**Key Concepts:**

1. **Master Contract**: The main Jetton contract that manages token metadata and total supply
2. **Jetton Wallets**: Individual wallet contracts for each user that hold their token balance
3. **Decentralized Design**: Each user has their own Jetton wallet contract

### How Balance Queries Work

```
User Wallet Address → Query Master Contract → Get Jetton Wallet Address → Query Balance
```

1. **Get Jetton Wallet Address**: Call `get_wallet_address` on the master contract with the user's wallet address
2. **Check Wallet Initialization**: Verify the Jetton wallet contract is active (user has received tokens)
3. **Query Balance**: Call `get_wallet_data` on the Jetton wallet to get the balance

## Configuration

### Environment Variables

```bash
# Network Selection
TON_NETWORK=testnet          # or "mainnet" for production

# API Key (Optional but Recommended)
TON_API_KEY=your-key-here    # Get from https://toncenter.com

# $DOGG Token Contract
DOGG_TOKEN_ADDRESS=EQD...    # Your Jetton master contract address

# Token Decimals
DOGG_TOKEN_DECIMALS=9        # Default: 9 (same as TON)
```

### Getting a TON API Key

1. Visit [https://toncenter.com](https://toncenter.com)
2. Create an account
3. Generate an API key
4. Add it to your `.env` file

**Note:** Without an API key, you're limited to:

- Testnet: 1 request per second
- Mainnet: Very limited rate limits

## API Endpoints

### Create Wallet

```http
POST /api/v1/users/:userId/wallet
```

Creates a new TON wallet for the user and returns:

- Wallet address
- Private key (encrypted)
- Mnemonic phrase (24 words)

### Get Balance

```http
GET /api/v1/users/:userId/balance
```

Returns the $DOGG token balance for the user's wallet.

## Code Examples

### Creating a Wallet

```typescript
import { tonWalletService } from "./services/tonWallet.service";

const wallet = await tonWalletService.createWallet();
console.log(`Address: ${wallet.address}`);
console.log(`Mnemonic: ${wallet.mnemonic.join(" ")}`);
```

### Getting $DOGG Balance

```typescript
const balance = await tonWalletService.getDoggBalance("UQD...address");
console.log(`Balance: ${balance} DOGG`);
```

### Getting TON Balance

```typescript
const tonBalance = await tonWalletService.getTonBalance("UQD...address");
console.log(`Balance: ${tonBalance} TON`);
```

### Transferring $DOGG Tokens (On-Chain)

```typescript
const txHash = await tonWalletService.transferJetton(
  "UQAbc123...", // sender address
  "a1b2c3d4e5...", // sender private key (hex)
  "UQDxyz789...", // recipient address
  100, // amount
  "Payment for item" // optional memo
);
console.log(`Transaction: ${txHash}`);
```

### Transferring Native TON

```typescript
const txHash = await tonWalletService.transferTon(
  "a1b2c3d4e5...", // sender private key
  "UQDxyz789...", // recipient address
  0.5, // amount in TON
  "Gas refund"
);
```

## Smart Contract Integration

### Jetton Master Contract Methods

The implementation uses these standard Jetton methods:

#### `get_wallet_address`

- **Input**: Owner address (slice)
- **Output**: Jetton wallet address
- **Purpose**: Find a user's Jetton wallet contract

#### `get_wallet_data`

- **Called on**: Jetton wallet contract
- **Output**: Balance, owner address, master address, wallet code
- **Purpose**: Get the token balance and wallet metadata

## Network Endpoints

### Testnet

- **URL**: `https://testnet.toncenter.com/api/v2/jsonRPC`
- **Use for**: Development and testing
- **Tokens**: Have no real value

### Mainnet

- **URL**: `https://toncenter.com/api/v2/jsonRPC`
- **Use for**: Production
- **Tokens**: Have real value

## Deployment Checklist

Before deploying to production:

- [ ] Deploy $DOGG Jetton master contract to mainnet
- [ ] Update `DOGG_TOKEN_ADDRESS` with mainnet contract address
- [ ] Set `TON_NETWORK=mainnet`
- [ ] Obtain and set `TON_API_KEY` for production
- [ ] Verify `DOGG_TOKEN_DECIMALS` matches your contract
- [ ] Test wallet creation on mainnet
- [ ] Test balance queries with real addresses
- [ ] Set up monitoring for TON API calls

## Error Handling

The service handles these scenarios:

1. **Invalid Address**: Throws error if wallet address is malformed
2. **No Token Contract**: Returns 0 if `DOGG_TOKEN_ADDRESS` not configured
3. **Wallet Not Initialized**: Returns 0 if user hasn't received tokens yet
4. **Network Errors**: Logs error and throws exception
5. **API Rate Limits**: Use API key to avoid rate limiting

## Testing

### Test with Testnet

1. Set `TON_NETWORK=testnet`
2. Create a wallet using the API
3. Send test $DOGG tokens to the wallet (you'll need to deploy a test Jetton contract)
4. Query the balance

### Get Test TON

Visit the TON testnet faucet: [https://t.me/testgiver_ton_bot](https://t.me/testgiver_ton_bot)

## Security Considerations

1. **Private Keys**: Store encrypted in database, never expose in API responses
2. **Mnemonic Phrases**: Show only once at creation, user must save it
3. **API Keys**: Keep TON API key secret, use environment variables
4. **Rate Limiting**: Implement rate limiting on wallet creation endpoints
5. **Validation**: Always validate addresses before querying blockchain

## Resources

- [TON Documentation](https://docs.ton.org)
- [Jetton Standard](https://github.com/ton-blockchain/TEPs/blob/master/text/0074-jettons-standard.md)
- [TON Center API](https://toncenter.com/api/v2/)
- [@ton/ton SDK](https://github.com/ton-org/ton)
- [TON Explorer](https://tonviewer.com)

## Troubleshooting

### Balance Always Returns 0

**Possible causes:**

1. `DOGG_TOKEN_ADDRESS` not set or incorrect
2. User's Jetton wallet not initialized (hasn't received tokens)
3. Wrong network (testnet vs mainnet)
4. Contract address format is wrong

**Solution:**

- Verify contract address in explorer: [https://tonviewer.com](https://tonviewer.com)
- Check network matches your contract deployment
- Ensure user has received at least one token transfer

### API Rate Limiting

**Symptoms:**

- `429 Too Many Requests` errors
- Slow response times

**Solution:**

- Get and set `TON_API_KEY`
- Implement caching for balance queries
- Add request throttling

### Connection Timeouts

**Symptoms:**

- Timeout errors when querying balances

**Solution:**

- Check network connectivity
- Verify endpoint URLs are correct
- Consider increasing timeout in TonClient configuration

## Jetton Transfer Implementation

✅ **Implemented!** The service now supports on-chain Jetton transfers following the TEP-74 standard.

See `JETTON_TRANSFER_GUIDE.md` for detailed usage instructions.

**Key Features:**

- Transfer $DOGG tokens between any TON wallets
- Transfer native TON cryptocurrency
- Support for transaction memos
- Follows TEP-74 Jetton standard
- Automatic gas fee handling (0.05 TON for Jetton transfers)

## Future Enhancements

Potential improvements:

1. ✅ **Token Transfers**: ~~Implement sending $DOGG tokens between wallets~~ **DONE**
2. **Transaction Confirmation**: Wait for blockchain confirmation before updating database
3. **Wallet Import**: Allow users to import existing wallets via mnemonic
4. **Multi-Token Support**: Support multiple Jetton tokens
5. **Staking**: Implement staking functionality
6. **NFT Support**: Add NFT balance queries and transfers
7. **Batch Transfers**: Send multiple transfers in one transaction
