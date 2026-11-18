import { Module, Global } from '@nestjs/common';
import { PrismaService } from '@seatsync/database';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class DatabaseModule {}
