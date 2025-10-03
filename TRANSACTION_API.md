# Transaction API Documentation

## Overview

The Transaction API allows users to purchase items using $DOGG tokens with signature verification for security.

## Security Features

- **HMAC-SHA256 Signature Verification**: All transactions must include a valid signature
- **Timestamp Validation**: Requests older than 5 minutes are rejected
- **Balance Verification**: Ensures user has sufficient $DOGG balance
- **Stock Validation**: Checks item availability before processing
- **Atomic Transactions**: Database operations are executed atomically

## Endpoints

### 1. Submit Transaction (Purchase Item)

**Endpoint:** `POST /api/transaction`

**Description:** Submit a transaction to purchase an item with signature verification.

**Request Body:**

```json
{
  "userId": 1,
  "itemId": 1,
  "quantity": 2,
  "signature": "a1b2c3d4e5f6...",
  "timestamp": 1704067200000,
  "metadata": {
    "source": "game",
    "clientVersion": "1.0.0"
  }
}
```

**Fields:**

- `userId` (required): User ID performing the transaction
- `itemId` (required): Item ID to purchase
- `quantity` (required): Quantity to purchase (positive integer)
- `signature` (required): HMAC-SHA256 signature for verification
- `timestamp` (required): Unix timestamp in milliseconds
- `metadata` (optional): Additional transaction metadata

**Success Response (201):**

```json
{
  "success": true,
  "message": "Transaction completed successfully",
  "data": {
    "transaction": {
      "id": 42,
      "transactionHash": "a1b2c3...",
      "status": "completed",
      "amount": 200,
      "quantity": 2,
      "createdAt": "2024-01-01T00:00:00.000Z"
    },
    "user": {
      "id": 1,
      "name": "Test User",
      "remainingBalance": 9800
    },
    "item": {
      "id": 1,
      "name": "Power Boost",
      "remainingStock": 48
    }
  }
}
```

**Error Responses:**

**400 Bad Request - Missing Fields:**

```json
{
  "success": false,
  "error": {
    "code": "MISSING_FIELDS",
    "message": "userId, itemId, quantity, signature, and timestamp are required"
  }
}
```

**400 Bad Request - Out of Stock:**

```json
{
  "success": false,
  "error": {
    "code": "OUT_OF_STOCK",
    "message": "Insufficient stock. Available: 5"
  }
}
```

**400 Bad Request - Insufficient Balance:**

```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_BALANCE",
    "message": "Insufficient balance. Required: 500 $DOGG"
  }
}
```

**401 Unauthorized - Invalid Signature:**

```json
{
  "success": false,
  "error": {
    "code": "INVALID_SIGNATURE",
    "message": "Invalid transaction signature"
  }
}
```

**401 Unauthorized - Expired Timestamp:**

```json
{
  "success": false,
  "error": {
    "code": "INVALID_TIMESTAMP",
    "message": "Transaction timestamp is invalid or expired"
  }
}
```

**404 Not Found - User Not Found:**

```json
{
  "success": false,
  "error": {
    "code": "USER_NOT_FOUND",
    "message": "User not found"
  }
}
```

**404 Not Found - Item Not Found:**

```json
{
  "success": false,
  "error": {
    "code": "ITEM_NOT_FOUND",
    "message": "Item not found"
  }
}
```

### 2. Get Transaction Details

**Endpoint:** `GET /api/transaction/:id`

**Description:** Retrieve details of a specific transaction.

**Success Response (200):**

```json
{
  "success": true,
  "data": {
    "id": 42,
    "userId": 1,
    "itemId": 1,
    "amount": 200,
    "quantity": 2,
    "status": "completed",
    "transactionHash": "a1b2c3...",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "user": {
      "id": 1,
      "name": "Test User",
      "email": "test@aidogg.app",
      "telegramId": "999999999"
    },
    "item": {
      "id": 1,
      "name": "Power Boost",
      "description": "Increase your dog's power by 10%",
      "price": 100
    }
  }
}
```

### 3. Get User Transactions

**Endpoint:** `GET /api/transaction/user/:userId?limit=50`

**Description:** Retrieve transaction history for a specific user.

**Query Parameters:**

- `limit` (optional): Number of transactions to return (default: 50)

**Success Response (200):**

```json
{
  "success": true,
  "data": {
    "userId": 1,
    "transactions": [
      {
        "id": 42,
        "amount": 200,
        "quantity": 2,
        "status": "completed",
        "createdAt": "2024-01-01T00:00:00.000Z",
        "item": {
          "id": 1,
          "name": "Power Boost",
          "price": 100
        }
      }
    ],
    "count": 1
  }
}
```

## Signature Generation

To generate a valid signature, create an HMAC-SHA256 hash of the transaction payload:

### Algorithm

1. Create a JSON string of the payload (userId, itemId, quantity, timestamp)
2. Generate HMAC-SHA256 hash using the `TRANSACTION_SECRET`
3. Convert to hexadecimal string

### Example (Node.js)

```javascript
import crypto from "crypto";

const payload = {
  userId: 1,
  itemId: 1,
  quantity: 2,
  timestamp: Date.now(),
};

const secret = process.env.TRANSACTION_SECRET;
const data = JSON.stringify(payload);
const signature = crypto
  .createHmac("sha256", secret)
  .update(data)
  .digest("hex");

console.log("Signature:", signature);
```

### Helper Script

Use the included helper script to generate test signatures:

```bash
ts-node src/utils/generateSignature.ts
```

## Testing

### 1. Set up the database

```bash
# Generate Prisma client
pnpm db:generate

# Push schema to database
pnpm db:push

# Seed test data
pnpm db:seed
```

### 2. Generate a signature

```bash
ts-node src/utils/generateSignature.ts
```

### 3. Submit a transaction

```bash
curl -X POST http://localhost:3000/api/transaction \
  -H "Content-Type: application/json" \
  -d '{
    "userId": 1,
    "itemId": 1,
    "quantity": 2,
    "signature": "YOUR_GENERATED_SIGNATURE",
    "timestamp": 1704067200000
  }'
```

## Error Handling

All errors are logged using Winston with the following format:

```
2024-01-01 12:00:00 [error]: Transaction failed: OUT_OF_STOCK - Insufficient stock. Available: 5
```

Error logs include:

- Timestamp
- Error code
- Error message
- Stack trace (in development mode)

## Database Schema

### Transaction Table

```prisma
model Transaction {
  id              Int      @id @default(autoincrement())
  userId          Int
  itemId          Int
  amount          Float
  quantity        Int      @default(1)
  status          String   @default("pending")
  signature       String?
  metadata        String?
  transactionHash String?  @unique
  errorMessage    String?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  user User @relation(fields: [userId], references: [id])
  item Item @relation(fields: [itemId], references: [id])
}
```

### Item Table

```prisma
model Item {
  id          Int      @id @default(autoincrement())
  name        String
  description String?
  price       Float
  stock       Int      @default(0)
  category    String?
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}
```

## Transaction Flow

1. **Request Received** → Validate required fields
2. **Timestamp Check** → Verify request is not expired (< 5 minutes)
3. **Signature Verification** → Validate HMAC signature
4. **User Validation** → Check user exists
5. **Item Validation** → Check item exists and is active
6. **Stock Check** → Verify sufficient stock
7. **Balance Check** → Verify sufficient $DOGG balance
8. **Execute Transaction** → Atomic database operation:
   - Deduct user balance
   - Decrease item stock
   - Create transaction record
9. **Response** → Return transaction details

## Security Best Practices

1. **Never expose `TRANSACTION_SECRET`** - Keep it secure in environment variables
2. **Use HTTPS in production** - Prevent signature interception
3. **Implement rate limiting** - Prevent abuse
4. **Monitor failed transactions** - Detect potential attacks
5. **Rotate secrets regularly** - Update `TRANSACTION_SECRET` periodically
6. **Validate all inputs** - Never trust client data
7. **Use atomic transactions** - Ensure data consistency

## Winston Logging

All transaction operations are logged:

**Info Level:**

- Transaction requests
- Successful completions
- Signature verifications

**Warning Level:**

- Failed validations
- Insufficient stock/balance
- Invalid signatures

**Error Level:**

- Unexpected errors
- Database failures
- Processing errors

Logs are stored in:

- `logs/combined.log` - All logs
- `logs/error.log` - Error logs only
- Console output (development)
