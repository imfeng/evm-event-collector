# EVM Event Collector - Code Review

## ✅ Strengths

### 1. **Architecture & Pattern**
- ✅ Idempotent design with `upsert` using `(chainId, txHash, logIndex)` unique key
- ✅ Confirmed blocks pattern to avoid reorg issues
- ✅ Batching with configurable `BATCH_SYNC_BLOCK_SIZE`
- ✅ Per-contract processing guards to prevent concurrent sync
- ✅ Retry logic with exponential backoff
- ✅ Jitter between batches to avoid RPC rate limits

### 2. **Database Schema**
- ✅ Clean separation: `EvmSyncState` for tracking, `EvmEvent` for storage
- ✅ Proper unique constraints
- ✅ Generic design supporting any contract/chain

### 3. **Code Quality**
- ✅ TypeScript with proper types
- ✅ NestJS dependency injection
- ✅ Logger integration
- ✅ Error handling with try/finally

---

## ⚠️ Issues Found

### 1. **Missing `type` Field in Event Storage**
**Location**: `src/collector/evm-event.collector.ts:151-157`

**Issue**: The `EvmEvent` schema has a `type` field (from the reference implementation), but we're not storing it.

**Fix**:
```typescript
const data = {
  type: config.type,  // Add this line
  contract: getAddress(log.address),
  eventName: event.eventName,
  args: serializeEventArgs(event.args),
  blockNumber: Number(event.blockNumber),
  metadata: {},
};
```

### 2. **Multi-Chain Client Factory Not Implemented**
**Location**: `src/utils/index.ts:29-35`

**Issue**: `getPublicClient()` always returns mainnet client, ignoring `chainId`.

**Current**:
```typescript
export function getPublicClient(chainId: number): PublicClient {
  return createPublicClient({
    chain: mainnet,
    transport: http(),
  });
}
```

**Needs**: 
- Chain mapping (chainId → viem chain)
- RPC URL configuration per chain
- Fallback providers

**Suggested Fix**:
```typescript
import { mainnet, bsc, polygon } from 'viem/chains';

const CHAIN_CONFIGS = {
  1: { chain: mainnet, rpc: process.env.ETH_RPC_URL },
  56: { chain: bsc, rpc: process.env.BSC_RPC_URL },
  137: { chain: polygon, rpc: process.env.POLYGON_RPC_URL },
};

export function getPublicClient(chainId: number): PublicClient {
  const config = CHAIN_CONFIGS[chainId];
  if (!config) {
    throw new Error(`Unsupported chainId: ${chainId}`);
  }
  return createPublicClient({
    chain: config.chain,
    transport: http(config.rpc),
  });
}
```

### 3. **Missing Environment Configuration**
**Files needed**:
- `.env.example`
- Configuration documentation

**Required vars**:
```env
DATABASE_URL="postgresql://user:password@localhost:5432/db"
ETH_RPC_URL="https://eth.llamarpc.com"
BSC_RPC_URL="https://bsc-dataseed.binance.org"
POLYGON_RPC_URL="https://polygon-rpc.com"
```

### 4. **Prisma Schema Missing `type` Field**
**Location**: `src/prisma/schema.prisma:22-34`

**Issue**: Looking at the reference implementation (`RiverPointEvent`), we're missing the `type` field.

**Fix**:
```prisma
model EvmEvent {
  id          Int      @id @default(autoincrement())
  chainId     Int
  txHash      String   @db.VarChar(66)
  blockNumber Int
  logIndex    Int

  type        String   @db.VarChar(100)  // Add this
  contract    String   @db.VarChar(42)
  eventName   String   @db.VarChar(100)
  args        Json
  metadata    Json     @default("{}")
  createdAt   DateTime @default(now())

  @@unique([chainId, txHash, logIndex])
}
```

### 5. **Address Array Handling in getLogs**
**Location**: `src/collector/evm-event.collector.ts:124-128`

**Current code is correct**, but worth noting:
```typescript
address: addresses,  // viem accepts both Address | Address[]
```
This works, but the type inference might need explicit casting depending on viem version.

### 6. **Missing Handler Infrastructure**
**Location**: `src/collector/evm-event.collector.ts:171-172`

**Issue**: Handler dispatch is commented out.

**Need to add**:
```typescript
private async dispatchToHandlers(config: EventContractConfig, event: any) {
  // Add handler registry and dispatch logic
  const handler = this.handlerRegistry.get(config.type);
  if (handler) {
    await handler.handleEvent(event);
  }
}
```

### 7. **Configuration Should Be Configurable**
**Location**: `src/collector/evm-event.collector.ts:16-19`

**Issue**: Hard-coded constants should be in config/env:
```typescript
private readonly BATCH_SYNC_BLOCK_SIZE = 1000;
private readonly CONFIRMED_BLOCKS = 5;
private readonly CRON_SCHEDULE = '*/30 * * * * *';
```

**Better**: Use environment variables or config service.

### 8. **Missing NestJS Platform Dependencies**
**Location**: `package.json`

**Issue**: Missing `reflect-metadata` and `@nestjs/platform-express` for NestJS to work.

**Add**:
```json
"dependencies": {
  "@nestjs/platform-express": "^10.0.0",
  "reflect-metadata": "^0.1.13",
  "rxjs": "^7.8.0"
}
```

---

## 🔧 Recommended Improvements

### 1. **Add Config Service**
Create `src/config/app.config.ts`:
```typescript
export interface AppConfig {
  batchSyncBlockSize: number;
  confirmedBlocks: number;
  cronSchedule: string;
  isEnabled: boolean;
}

export const getAppConfig = (): AppConfig => ({
  batchSyncBlockSize: parseInt(process.env.BATCH_SYNC_BLOCK_SIZE || '1000'),
  confirmedBlocks: parseInt(process.env.CONFIRMED_BLOCKS || '5'),
  cronSchedule: process.env.CRON_SCHEDULE || '*/30 * * * * *',
  isEnabled: process.env.ENABLE_COLLECTOR !== 'false',
});
```

### 2. **Add Event Handler Registry**
Create `src/services/handlers/handler.registry.ts`:
```typescript
@Injectable()
export class HandlerRegistry {
  private handlers = new Map<ContractType, EventHandler>();

  register(type: ContractType, handler: EventHandler) {
    this.handlers.set(type, handler);
  }

  get(type: ContractType): EventHandler | undefined {
    return this.handlers.get(type);
  }
}
```

### 3. **Add Observability**
- Metrics: sync lag, events processed, errors
- Alerting: sync stuck, RPC failures
- Tracing: per-contract sync duration

### 4. **Add Tests**
- Unit tests for handlers
- Integration tests for collector
- Mock RPC responses

---

## 📋 Setup Checklist

- [ ] Run `npm install` to install dependencies
- [ ] Add missing dependencies (`reflect-metadata`, `@nestjs/platform-express`, `rxjs`)
- [ ] Create `.env` file with `DATABASE_URL` and RPC URLs
- [ ] Update `src/prisma/schema.prisma` to add `type` field
- [ ] Run `npx prisma generate`
- [ ] Run `npx prisma migrate dev` (or manually create tables)
- [ ] Update `src/utils/index.ts` with multi-chain support
- [ ] Update `src/collector/evm-event.collector.ts` to store `type` field
- [ ] Populate `src/config/contracts.ts` with actual contracts
- [ ] Test with a single contract first

---

## 🎯 Priority Fixes

### Critical (Must Fix Before Running)
1. ✅ Add `type` field to database insert
2. ✅ Add missing npm dependencies
3. ✅ Implement multi-chain RPC support
4. ✅ Add `.env.example` and documentation

### High (Should Fix Soon)
5. Extract hardcoded config to environment
6. Implement handler dispatch system
7. Add proper error alerting

### Medium (Nice to Have)
8. Add metrics and observability
9. Add tests
10. Add handler examples

---

## 📝 Comparison with Reference Implementation

| Feature | Reference (`point-event.collector.ts`) | Current Implementation | Status |
|---------|---------------------------------------|----------------------|--------|
| Idempotent upsert | ✅ | ✅ | ✅ |
| Confirmed blocks | ✅ | ✅ | ✅ |
| Batch syncing | ✅ | ✅ | ✅ |
| Retry logic | ✅ | ✅ | ✅ |
| Jitter/delay | ✅ | ✅ | ✅ |
| Processing guards | ✅ | ✅ | ✅ |
| Multi-contract support | ✅ | ✅ | ✅ |
| Event handlers | ✅ | ⚠️ (TODO) | ⚠️ |
| Type field in storage | ✅ | ❌ | ❌ |
| Multi-chain RPC | ✅ (via `getNetwork`) | ⚠️ (hardcoded mainnet) | ⚠️ |
| Config from env | ✅ | ⚠️ (hardcoded) | ⚠️ |

---

## ✨ Summary

The implementation follows best practices and closely matches the reference implementation. The main gaps are:

1. **Missing `type` field** in event storage
2. **Multi-chain RPC configuration** needs implementation
3. **Handler dispatch system** is a TODO
4. **Configuration management** could be improved

The core collector logic is solid and production-ready once these items are addressed.

