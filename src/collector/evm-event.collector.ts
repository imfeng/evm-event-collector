import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry, CronExpression } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { getAddress, parseEventLogs, Log } from 'viem';

import { ContractConfigs, EventContractConfig } from '../config/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { getPublicClient, retry, serializeEventArgs } from '../utils';

@Injectable()
export class EvmEventCollector implements OnModuleInit {
  private readonly logger = new Logger(EvmEventCollector.name);
  private isProcessing = false;
  private processingMap = new Map<string, boolean>();

  // Configuration constants
  private readonly BATCH_SYNC_BLOCK_SIZE = 1000;
  private readonly CONFIRMED_BLOCKS = 5;
  private readonly CRON_SCHEDULE = '*/30 * * * * *'; // Every 30 seconds

  constructor(
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit() {
    const job = new CronJob(
      this.CRON_SCHEDULE,
      async () => {
        await this.run();
      },
      null, // onComplete
      true, // start immediately
      'UTC', // timezone
      null, // context
      false // runOnInit
    );
    
    this.schedulerRegistry.addCronJob('EvmEventCollector', job as any);
    this.logger.log('EvmEventCollector started');
    
    // Initial run
    this.run();
  }

  async run() {
    if (this.isProcessing) {
      this.logger.warn('EvmEventCollector is already processing...');
      return;
    }
    this.isProcessing = true;

    try {
      for (const config of ContractConfigs) {
        // Run each contract sync in parallel-ish (async but waited) or sequential
        // Using sequential here to avoid overwhelming resources, but can be parallelized
        await this._syncContract(config);
      }
    } catch (error) {
      this.logger.error('Error in EvmEventCollector run loop', error);
    } finally {
      this.isProcessing = false;
    }
  }

  private async _syncContract(config: EventContractConfig) {
    const processKey = `${config.chainId}_${config.type}_${config.name}`;
    
    if (this.processingMap.get(processKey)) {
      this.logger.warn(`Skipping ${processKey} - already processing`);
      return;
    }

    try {
      this.processingMap.set(processKey, true);
      
      const publicClient = getPublicClient(config.chainId);
      
      // Determine contract address(es)
      const addresses = config.contractAddress 
        ? [config.contractAddress] 
        : config.contractAddressList || [];
        
      if (addresses.length === 0) {
        this.logger.warn(`No addresses found for ${processKey}`);
        return;
      }

      const key = config.contractAddress
        ? `${config.name}_${config.chainId}_${config.contractAddress}`
        : `${config.name}_${config.chainId}_MULTI`;

      // 1. Get Sync State
      let syncState = await this.prisma.evmSyncState.findUnique({
        where: { chainId_key: { chainId: config.chainId, key } },
      });

      let lastSyncedBlock: bigint;

      if (!syncState) {
        const start = BigInt(config.startBlock) - 1n;
        syncState = await this.prisma.evmSyncState.create({
          data: {
            chainId: config.chainId,
            key,
            startBlock: config.startBlock,
            lastSyncedBlockNumber: Number(start),
          },
        });
        lastSyncedBlock = start;
      } else {
        lastSyncedBlock = BigInt(syncState.lastSyncedBlockNumber);
      }

      // 2. Determine Range
      const currentBlock = await publicClient.getBlockNumber();
      const latestSafeBlock = currentBlock - BigInt(this.CONFIRMED_BLOCKS);
      
      let startBlock = lastSyncedBlock + 1n;
      
      // Loop through batches until we catch up
      while (startBlock <= latestSafeBlock) {
        let endBlock = startBlock + BigInt(this.BATCH_SYNC_BLOCK_SIZE);
        if (endBlock > latestSafeBlock) {
          endBlock = latestSafeBlock;
        }

        this.logger.log(`Syncing ${key}: ${startBlock} to ${endBlock} (latest: ${latestSafeBlock})`);

        // 3. Fetch Logs
        const logs = await retry(
          async () => publicClient.getLogs({
            address: addresses,
            fromBlock: startBlock,
            toBlock: endBlock,
          }),
          3,
          2000
        );

        if (logs.length > 0) {
          this.logger.log(`Found ${logs.length} logs for ${key}`);
          
          // 4. Parse & Save
          for (const log of logs) {
            const parsedEvents = parseEventLogs({
              abi: config.abi,
              logs: [log],
              strict: false, // Allow partial parsing if needed, or true for strict
            });

            for (const event of parsedEvents) {
              const eventWithName = event as Log & { eventName: string; args: any };
              
              const dbKey = {
                chainId: config.chainId,
                txHash: event.transactionHash,
                logIndex: Number(event.logIndex),
              };

              const data = {
                type: config.type,
                contract: getAddress(log.address),
                eventName: eventWithName.eventName,
                args: serializeEventArgs(eventWithName.args),
                blockNumber: Number(event.blockNumber),
                metadata: {}, // Can add more metadata here
              };

              // Idempotent upsert
              await this.prisma.evmEvent.upsert({
                where: {
                  chainId_txHash_logIndex: dbKey,
                },
                create: {
                  ...dbKey,
                  ...data,
                },
                update: data,
              });

              // TODO: Call handlers here
              // await this.dispatchToHandlers(config, event);
            }
          }
        }

        // 5. Update Sync State
        await this.prisma.evmSyncState.update({
          where: { id: syncState.id },
          data: { lastSyncedBlockNumber: Number(endBlock) },
        });

        // Prepare for next batch
        lastSyncedBlock = endBlock;
        startBlock = endBlock + 1n;

        // Jitter/Delay to be nice to RPC
        await new Promise(r => setTimeout(r, 200 + Math.random() * 300));
      }

    } catch (error) {
      this.logger.error(`Error syncing ${processKey}`, error);
    } finally {
      this.processingMap.set(processKey, false);
    }
  }
}
