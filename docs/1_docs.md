## Best Practice: EVM Event Collector (Nest.js + TypeScript + Prisma)

This document defines a reusable, chain-agnostic event collector. It focuses on:
- **Safe and idempotent collection**
- **Scalable contract/event configuration**
- **Prisma-based storage/post-processing pipeline**

---

## 1. Architecture

### 1.1 Components
- **Collector**: pulls logs from RPC in batches, parses, saves raw events.
- **Sync State**: per-chain + per-contract cursor (last synced block).
- **Event Store**: generic event table with unique key.
- **Handlers**: domain-specific processing, triggered per event.
- **Scheduler**: cron-based incremental sync.

### 1.2 Data Flow
1. Load sync state from DB.
2. Fetch latest block minus confirmations.
3. Pull logs in batch ranges.
4. Parse logs with ABI.
5. Upsert to event store.
6. Dispatch to handlers.
7. Update sync state.

---

## 2. Prisma Schema (Core Tables)

### 2.1 Sync State
Minimal fields to track progress per contract key.

```prisma
model EvmSyncState {
  id                     Int      @id @default(autoincrement())
  chainId                Int
  key                    String   @db.VarChar(200)
  startBlock             Int
  lastSyncedBlockNumber  Int
  updatedAt              DateTime @updatedAt

  @@unique([chainId, key])
}
```

### 2.2 Event Store
Generic and idempotent storage for all events.

```prisma
model EvmEvent {
  id          Int      @id @default(autoincrement())
  chainId     Int
  txHash      String   @db.VarChar(66)
  blockNumber Int
  logIndex    Int

  contract    String   @db.VarChar(42)
  eventName   String   @db.VarChar(100)
  args        Json
  metadata    Json     @default("{}")
  createdAt   DateTime @default(now())

  @@unique([chainId, txHash, logIndex])
}
```

---

## 3. Contract Config

Define a config list for any chain + contract.

```ts
export enum ContractType {
  Custom = 'Custom',
}

export interface EventContractConfig {
  chainId: number;
  type: ContractType;
  name: string;
  contractAddress?: `0x${string}`;
  contractAddressList?: `0x${string}`[];
  startBlock: number;
  abi: any;
}
```

---

## 4. Collector Pattern (Nest.js)

### 4.1 High-level Rules
- **Idempotent**: use `upsert` with `(chainId, txHash, logIndex)` unique key.
- **Confirmed Blocks**: sync `latestBlock - confirmations`.
- **Batching**: configurable `BATCH_SYNC_BLOCK_SIZE`.
- **Concurrency Safe**: per-contract processing guard.
- **Retry**: retry RPC calls with backoff.
- **Delay**: jitter between batches to avoid RPC rate limits.

### 4.2 Reference Flow (Pseudocode)
```ts
for each contractConfig:
  if processingMap[contractKey]: skip
  load syncState
  startBlock = lastSynced + 1
  endBlock = min(startBlock + batchSize, latestBlock)
  while lastSynced < latestBlock:
    logs = getLogs(address, fromBlock, toBlock)
    for log in logs:
      event = parseEventLogs(abi, log)
      upsert into EvmEvent
      if handler exists: handle(event)
    update syncState to endBlock
    move to next range
```

---

## 5. Handler Pattern

Handlers are responsible for domain-specific updates and **must be safe to rerun**.

Example:
- Claim event → update `isClaimed = true`
- Payment event → update payment status

Rules:
- Use `updateMany` with idempotent filters.
- Avoid side-effects that cannot be repeated.
- Keep handler logic small and testable.

---

## 6. Error Handling & Observability

- Log start/end per batch.
- Log event counts per batch.
- Catch and report exceptions (e.g., Telegram or Sentry).
- Persist last synced block even if no logs found.
- Ensure processing flags reset in `finally`.

---

## 7. Best Practices Checklist

- [ ] Use `confirmedBlocks` to avoid reorg issues.
- [ ] Use unique index for de-duplication.
- [ ] Store raw event + parsed args.
- [ ] Keep sync state per contract key.
- [ ] Handle multi-contract address lists.
- [ ] Apply retries and backoff.
- [ ] Add jitter between batches.
- [ ] Split collector and handlers.
- [ ] Ensure handlers are idempotent.

---

## 8. Suggested Folder Structure

```
evm-event-collector/
  docs/
    1_docs.md
  src/
    collector/
      evm-event.collector.ts
    config/
      contracts.ts
    prisma/
      schema.prisma
    services/
      handlers/
```

---

## 9. Next Steps

1. Implement the collector service in `src/collector/evm-event.collector.ts`.
2. Add Prisma models for `EvmSyncState` and `EvmEvent`.
3. Create contract configs for the target chains.
4. Add handlers for domain-specific tables.
5. Add basic tests for handler idempotency.