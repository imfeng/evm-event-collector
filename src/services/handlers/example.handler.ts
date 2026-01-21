import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventHandler } from './base.handler';

/**
 * Example event handler demonstrating idempotent domain logic
 * 
 * This handler processes "Claimed" events and updates a hypothetical
 * claim tracking table. Key principles:
 * 
 * 1. Idempotent: Safe to run multiple times on same event
 * 2. Specific: Handles one event type or small set of related events
 * 3. Isolated: Independent from other handlers
 */
@Injectable()
export class ExampleClaimHandler implements EventHandler {
  private readonly logger = new Logger(ExampleClaimHandler.name);

  constructor(private readonly prisma: PrismaService) {}

  async handleEvent(event: any): Promise<void> {
    // Only handle "Claimed" events
    if (event.eventName !== 'Claimed') {
      return;
    }

    try {
      const args = event.args as {
        account: string;
        amount: bigint;
        round?: bigint;
      };

      this.logger.log(
        `Processing Claimed event: account=${args.account}, amount=${args.amount}`
      );

      // Example: Update claim status in domain table
      // Using updateMany with specific filters for idempotency
      
      // Option 1: Update by unique identifier
      // await this.prisma.userClaim.updateMany({
      //   where: {
      //     userAddress: {
      //       equals: args.account,
      //       mode: 'insensitive',
      //     },
      //     round: args.round ? Number(args.round) : undefined,
      //     isClaimed: false, // Only update if not already claimed
      //   },
      //   data: {
      //     isClaimed: true,
      //     claimedAt: new Date(),
      //     claimedAmount: args.amount.toString(),
      //   },
      // });

      // Option 2: Upsert for guaranteed idempotency
      // const claimId = `${args.account}_${args.round}`;
      // await this.prisma.userClaim.upsert({
      //   where: { id: claimId },
      //   create: {
      //     id: claimId,
      //     userAddress: args.account,
      //     round: Number(args.round),
      //     isClaimed: true,
      //     claimedAmount: args.amount.toString(),
      //   },
      //   update: {
      //     isClaimed: true,
      //     claimedAmount: args.amount.toString(),
      //   },
      // });

      this.logger.log(`Successfully processed Claimed event for ${args.account}`);
    } catch (error) {
      this.logger.error(`Error handling Claimed event`, error);
      // Don't throw - allows other handlers to continue
      // Consider adding alerting here for critical handlers
    }
  }
}

/**
 * Example: Multi-event handler
 * 
 * Handles multiple related events from the same contract
 */
@Injectable()
export class ExampleStakingHandler implements EventHandler {
  private readonly logger = new Logger(ExampleStakingHandler.name);

  constructor(private readonly prisma: PrismaService) {}

  async handleEvent(event: any): Promise<void> {
    switch (event.eventName) {
      case 'Staked':
        await this.handleStaked(event);
        break;
      case 'Unstaked':
        await this.handleUnstaked(event);
        break;
      case 'RewardClaimed':
        await this.handleRewardClaimed(event);
        break;
      default:
        // Ignore unknown events
        return;
    }
  }

  private async handleStaked(event: any): Promise<void> {
    const args = event.args as {
      user: string;
      amount: bigint;
    };

    // Idempotent update logic
    this.logger.log(`User ${args.user} staked ${args.amount}`);
    
    // Example: Increment user stake balance
    // await this.prisma.userStake.upsert({
    //   where: { userAddress: args.user },
    //   create: {
    //     userAddress: args.user,
    //     stakedAmount: args.amount.toString(),
    //   },
    //   update: {
    //     stakedAmount: {
    //       increment: args.amount.toString(),
    //     },
    //   },
    // });
  }

  private async handleUnstaked(event: any): Promise<void> {
    const args = event.args as {
      user: string;
      amount: bigint;
    };

    this.logger.log(`User ${args.user} unstaked ${args.amount}`);
    
    // Example: Decrement user stake balance
    // await this.prisma.userStake.update({
    //   where: { userAddress: args.user },
    //   data: {
    //     stakedAmount: {
    //       decrement: args.amount.toString(),
    //     },
    //   },
    // });
  }

  private async handleRewardClaimed(event: any): Promise<void> {
    const args = event.args as {
      user: string;
      amount: bigint;
    };

    this.logger.log(`User ${args.user} claimed reward ${args.amount}`);
    
    // Example: Record reward claim
    // await this.prisma.rewardClaim.create({
    //   data: {
    //     userAddress: args.user,
    //     amount: args.amount.toString(),
    //     claimedAt: new Date(),
    //   },
    // });
  }
}

/**
 * How to register handlers in the collector:
 * 
 * 1. Create a HandlerRegistry service
 * 2. Register handlers by ContractType
 * 3. Call handler in collector after event insert
 * 
 * Example in collector:
 * 
 * // After event upsert
 * const handler = this.handlerRegistry.get(config.type);
 * if (handler) {
 *   await handler.handleEvent(event);
 * }
 */

