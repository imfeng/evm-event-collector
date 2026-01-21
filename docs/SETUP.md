# Setup Instructions

## Prerequisites
- Node.js 16+
- PostgreSQL database
- RPC endpoints for your target chains

## Step-by-Step Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
```bash
cp env.example .env
```

Edit `.env` with your values:
```env
DATABASE_URL="postgresql://user:password@localhost:5432/evm_events?schema=public"
BSC_RPC_URL="https://bsc-dataseed.binance.org"
# Add other chain RPC URLs as needed
```

### 3. Generate Prisma Client
**IMPORTANT**: You must run this before building:
```bash
npx prisma generate --schema=src/prisma/schema.prisma
```

### 4. Setup Database
Create the database tables:
```bash
npx prisma migrate dev --name init --schema=src/prisma/schema.prisma
```

Or manually run SQL:
```sql
CREATE TABLE "EvmSyncState" (
  id SERIAL PRIMARY KEY,
  "chainId" INT NOT NULL,
  key VARCHAR(200) NOT NULL,
  "startBlock" INT NOT NULL,
  "lastSyncedBlockNumber" INT NOT NULL,
  "updatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("chainId", key)
);

CREATE TABLE "EvmEvent" (
  id SERIAL PRIMARY KEY,
  "chainId" INT NOT NULL,
  "txHash" VARCHAR(66) NOT NULL,
  "blockNumber" INT NOT NULL,
  "logIndex" INT NOT NULL,
  type VARCHAR(100) NOT NULL,
  contract VARCHAR(42) NOT NULL,
  "eventName" VARCHAR(100) NOT NULL,
  args JSONB NOT NULL,
  metadata JSONB DEFAULT '{}',
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("chainId", "txHash", "logIndex")
);

CREATE INDEX idx_evm_event_type ON "EvmEvent"(type);
CREATE INDEX idx_evm_event_contract ON "EvmEvent"(contract);
CREATE INDEX idx_evm_event_block ON "EvmEvent"("blockNumber");
```

### 5. Configure Contracts
Edit `src/config/contracts.ts` and add your contract configurations:
```typescript
import * as MyContractAbi from '../abi/MyContract.abi.json';

export const ContractConfigs: EventContractConfig[] = [
  {
    chainId: 56,
    type: ContractType.Custom,
    name: 'MyContract',
    contractAddress: '0x...',
    startBlock: 12345678,
    abi: MyContractAbi,
  },
];
```

### 6. Build
```bash
npm run build
```

### 7. Run
```bash
npm start
```

## Troubleshooting

### Error: Module '@prisma/client' has no exported member 'EvmEvent'
**Solution**: Run `npx prisma generate --schema=src/prisma/schema.prisma`

### Error: BigInt literals are not available
**Solution**: Already fixed in tsconfig.json (target: ES2020)

### Error: Cannot find module '.json'
**Solution**: Already fixed in tsconfig.json (resolveJsonModule: true)

## Development Tips

1. **Always run `prisma generate` after schema changes**
2. **Use absolute paths for ABIs** when importing JSON files
3. **Test with a single contract first** before adding multiple
4. **Monitor logs** for sync progress and errors

