-- Create non-unique index on payments(bookingId) first to satisfy foreign key constraint
CREATE INDEX `payments_bookingId_idx` ON `payments`(`bookingId`);

-- Drop unique index on payments(bookingId) to allow multiple payment attempts
DROP INDEX `payments_bookingId_key` ON `payments`;

-- AlterTable payments: add method, errorMessage, idempotencyKey, and default provider
ALTER TABLE `payments`
    ADD COLUMN `method` ENUM('UPI', 'CARD', 'WALLET') NOT NULL DEFAULT 'CARD',
    ADD COLUMN `errorMessage` VARCHAR(191) NULL,
    ADD COLUMN `idempotencyKey` VARCHAR(191) NULL,
    MODIFY COLUMN `provider` VARCHAR(191) NOT NULL DEFAULT 'SIMULATOR';

CREATE INDEX `payments_createdAt_idx` ON `payments`(`createdAt`);

-- AlterTable idempotency_keys: expand status enum and add index
ALTER TABLE `idempotency_keys`
    MODIFY COLUMN `status` ENUM('STARTED', 'PROCESSING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'PROCESSING';

CREATE INDEX `idempotency_keys_status_idx` ON `idempotency_keys`(`status`);
