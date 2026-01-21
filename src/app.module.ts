import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { EvmEventCollector } from './collector/evm-event.collector';
import { PrismaService } from './prisma/prisma.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
  ],
  providers: [
    PrismaService,
    EvmEventCollector,
  ],
})
export class AppModule {}
