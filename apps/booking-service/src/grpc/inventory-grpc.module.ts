import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import {
  INVENTORY_PACKAGE_NAME,
  INVENTORY_PROTO_PATH,
} from '@seatsync/proto';
import { InventoryGrpcService } from './inventory-grpc.service';

@Module({
  imports: [
    ClientsModule.register([
      {
        name: 'INVENTORY_PACKAGE',
        transport: Transport.GRPC,
        options: {
          package: INVENTORY_PACKAGE_NAME,
          protoPath: INVENTORY_PROTO_PATH,
          url:
            process.env.INVENTORY_GRPC_URL ||
            `127.0.0.1:${process.env.INVENTORY_GRPC_PORT || '50053'}`,
        },
      },
    ]),
  ],
  providers: [InventoryGrpcService],
  exports: [InventoryGrpcService, ClientsModule],
})
export class InventoryGrpcModule {}
