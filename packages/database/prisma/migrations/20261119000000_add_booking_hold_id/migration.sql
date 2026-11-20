-- AlterTable
ALTER TABLE `bookings`
    ADD COLUMN `holdId` VARCHAR(191) NULL,
    MODIFY COLUMN `status` ENUM('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'PAYMENT_FAILED') NOT NULL DEFAULT 'PENDING';

-- CreateIndex
CREATE INDEX `bookings_holdId_idx` ON `bookings`(`holdId`);
