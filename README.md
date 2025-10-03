# AiDogg API

A modern Express.js REST API built with TypeScript, featuring TON blockchain integration and Telegram user management.

## Features

- 🚀 Express.js with TypeScript
- 🔒 Security middleware (Helmet, CORS)
- 📝 Request logging with Winston
- 🗜️ Response compression
- 🛡️ Error handling middleware
- 📊 Health check endpoint
- 🔐 Authentication routes
- 👥 User management routes
- 💰 TON Blockchain integration
- 📱 Telegram ID support
- 🪙 $DOGG token balance tracking
- 🔄 **On-chain Jetton transfers** (TEP-74 standard)
- 💸 **Transaction system with signature verification**
- 🗄️ PostgreSQL with Prisma ORM

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- pnpm
- PostgreSQL database

### Installation

1. Clone the repository:

```bash
git clone <repository-url>
cd AiDogg
```

2. Install dependencies:

```bash
pnpm install
```

3. Set up environment variables:

```bash
cp env.example .env
```

Edit `.env` and configure your database:

```env
DATABASE_URL="postgresql://username:password@localhost:5432/aidogg_db?schema=public"
PORT=3000
NODE_ENV=development
```

4. Generate Prisma client and push schema:

```bash
pnpm db:generate
pnpm db:push
```

5. Start the development server:

```bash
pnpm dev
```

The server will start on `http://localhost:3000`

## Available Scripts

- `pnpm dev` - Start development server with hot reload
- `pnpm build` - Build the project for production
- `pnpm start` - Start the production server
- `pnpm lint` - Run ESLint
- `pnpm lint:fix` - Fix ESLint errors automatically
- `pnpm db:generate` - Generate Prisma client
- `pnpm db:push` - Push schema changes to database
- `pnpm db:migrate` - Create and run migrations
- `pnpm db:studio` - Open Prisma Studio (database GUI)

## API Endpoints

### Health Check

- `GET /health` - Server health status

### User Management (Telegram Integration)

- `POST /api/user/register` - Register user with Telegram ID and create TON wallet
- `GET /api/user/balance` - Check $DOGG token balance

### Authentication

- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Get current user info

### Users (CRUD)

- `GET /api/users` - Get all users
- `GET /api/users/:id` - Get user by ID
- `POST /api/users` - Create new user
- `PUT /api/users/:id` - Update user
- `DELETE /api/users/:id` - Delete user

## API Examples

### Register User with Telegram ID

**Request:**

```bash
POST /api/user/register
Content-Type: application/json

{
  "telegramId": "123456789",
  "name": "John Doe",
  "email": "john@example.com"
}
```

**Response:**

```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "id": 1,
      "name": "John Doe",
      "email": "john@example.com",
      "telegramId": "123456789",
      "tonWalletAddress": "UQD...",
      "doggBalance": 0,
      "createdAt": "2024-01-01T00:00:00.000Z"
    },
    "wallet": {
      "address": "UQD...",
      "mnemonic": ["word1", "word2", "..."]
    }
  }
}
```

### Check $DOGG Balance

**Request:**

```bash
GET /api/user/balance?telegramId=123456789
```

**Response:**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "name": "John Doe",
      "telegramId": "123456789",
      "walletAddress": "UQD..."
    },
    "balance": {
      "dogg": 1250.5,
      "lastUpdated": "2024-01-01T00:00:00.000Z"
    }
  }
}
```

## Project Structure

```
src/
├── lib/                # Core libraries
│   └── prisma.ts       # Prisma client instance
├── middleware/         # Custom middleware
│   ├── errorHandler.ts
│   └── notFound.ts
├── routes/             # API routes
│   ├── index.ts
│   ├── auth.ts
│   ├── users.ts
│   └── user.ts         # Telegram user routes
├── services/           # Business logic services
│   └── tonWallet.service.ts
├── utils/              # Utilities
│   └── logger.ts       # Winston logger
└── server.ts           # Main server file

prisma/
└── schema.prisma       # Database schema
```

## Database Schema

```prisma
model User {
  id                  Int      @id @default(autoincrement())
  name                String
  email               String   @unique
  password            String?
  telegramId          String?  @unique
  tonWalletAddress    String?  @unique
  tonWalletPrivateKey String?
  doggBalance         Float    @default(0)
  createdAt           DateTime @default(now())
  updatedAt           DateTime @updatedAt
}
```

## TON Integration

The API fully integrates with the TON blockchain to:

- ✅ Create TON wallets for each user
- ✅ Store wallet addresses and private keys (encrypted in production)
- ✅ Query $DOGG token balances from the blockchain (Jetton standard)
- ✅ Connect to TON network (testnet/mainnet)
- ✅ Query actual smart contract balances
- ✅ Validate TON wallet addresses

### Configuration

Set up TON integration in your `.env` file:

```env
# Network: testnet or mainnet
TON_NETWORK=testnet

# API Key from https://toncenter.com (optional but recommended)
TON_API_KEY=your-api-key

# Your $DOGG Jetton master contract address
DOGG_TOKEN_ADDRESS=EQD...

# Token decimals (default: 9)
DOGG_TOKEN_DECIMALS=9
```

📖 **For detailed TON integration documentation, see [TON_INTEGRATION.md](TON_INTEGRATION.md)**

## Logging

All requests and important events are logged using Winston:

- Console output with colors (development)
- `logs/combined.log` - All logs
- `logs/error.log` - Error logs only

## Security Considerations

⚠️ **Important for Production:**

1. Encrypt private keys before storing in database
2. Use environment variables for sensitive data
3. Implement proper authentication/authorization
4. Enable rate limiting
5. Use HTTPS in production
6. Implement proper key management system
7. Never expose mnemonics after initial registration

## On-Chain Jetton Transfers

The API now supports actual blockchain transactions for transferring $DOGG tokens (Jettons) between wallets.

### Features

- ✅ Transfer Jetton tokens following TEP-74 standard
- ✅ Transfer native TON cryptocurrency
- ✅ Automatic gas fee handling (0.05 TON)
- ✅ Support for transaction memos
- ✅ Full blockchain integration

### Usage Example

```typescript
import { tonWalletService } from "./services/tonWallet.service";

// Transfer $DOGG tokens
const txHash = await tonWalletService.transferJetton(
  senderAddress,
  senderPrivateKey,
  recipientAddress,
  100, // amount
  "Payment for item"
);

console.log(`Transaction: ${txHash}`);
```

### Testing

Test Jetton transfers:

```bash
# Set up .env with test wallets
ts-node src/utils/testJettonTransfer.ts
```

### Documentation

- **On-Chain Transactions**: See `ONCHAIN_TRANSACTION_GUIDE.md`
- **Jetton Transfer Guide**: See `JETTON_TRANSFER_GUIDE.md`
- **TON Integration**: See `TON_INTEGRATION.md`
- **Transaction API**: See `TRANSACTION_API.md`

## Transaction Modes

The API supports two transaction modes:

### 1. Database-Only Mode (Default)

```bash
ENABLE_ONCHAIN_TRANSFERS=false
```

- ✅ Instant, free transactions
- ✅ Perfect for gaming
- ❌ Not decentralized

### 2. On-Chain Mode

```bash
ENABLE_ONCHAIN_TRANSFERS=true
PLATFORM_TREASURY_WALLET=UQAbc...
```

- ✅ Fully decentralized
- ✅ Real blockchain transfers
- ✅ Transparent & auditable
- ❌ Requires gas fees (~0.05 TON)

See `ONCHAIN_TRANSACTION_GUIDE.md` for details.

## Environment Variables

See `env.example` for all available configuration options, including:

- Server configuration (PORT, NODE_ENV)
- Database configuration (PostgreSQL)
- TON blockchain settings (network, API key, token address)
- Logging configuration
- CORS settings

```bash
cp env.example .env
# Then edit .env with your values
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## License

MIT
