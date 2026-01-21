## EVM Event Collector

Nest.js + TypeScript + Prisma reference implementation for collecting EVM events
in a safe, idempotent, and reusable way.

### Goals
- Collect any EVM contract events (single or multiple contracts).
- Store raw + parsed event data with de-duplication.
- Support backfill + incremental sync with confirmations.
- Provide hooks to process events into domain tables.

### Quick Start

1. **Install dependencies**
```bash
npm install
```

2. **Configure environment**
```bash
cp env.example .env
# Edit .env with your DATABASE_URL and RPC URLs
```

3. **Setup database**
```bash
npm run prisma:generate
npx prisma migrate dev --name init
```

4. **Configure contracts**
Edit `src/config/contracts.ts` and add your contract configs:
```typescript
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

5. **Run the collector**
```bash
npm start
```

### Documentation
- `docs/1_docs.md` - Full plan and best practices
- `REVIEW.md` - Code review and improvement suggestions

### Architecture
See `docs/1_docs.md` for the complete architecture documentation.