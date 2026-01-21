import { createPublicClient, http, PublicClient, Chain } from 'viem';
import { mainnet, bsc } from 'viem/chains';

// Simple retry helper
export async function retry<T>(
  fn: () => Promise<T>,
  retries = 3,
  delay = 1000
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (retries <= 0) throw error;
    await new Promise((resolve) => setTimeout(resolve, delay));
    return retry(fn, retries - 1, delay * 2);
  }
}

// Helper to serialize BigInts for JSON storage
export function serializeEventArgs(args: any): any {
  return JSON.parse(
    JSON.stringify(args, (_, value) =>
      typeof value === 'bigint' ? value.toString() : value
    )
  );
}

// Chain configuration mapping
interface ChainConfig {
  chain: Chain;
  rpcUrl?: string;
}

const CHAIN_CONFIGS: Record<number, ChainConfig> = {
  1: { chain: mainnet, rpcUrl: process.env.ETH_RPC_URL },
  56: { chain: bsc, rpcUrl: process.env.BSC_RPC_URL },
};

// Multi-chain client factory
export function getPublicClient(chainId: number): PublicClient {
  const config = CHAIN_CONFIGS[chainId];
  if (!config) {
    throw new Error(`Unsupported chainId: ${chainId}. Only Ethereum (1) and BSC (56) are supported.`);
  }
  
  return createPublicClient({
    chain: config.chain,
    transport: http(config.rpcUrl),
  }) as PublicClient;
}
