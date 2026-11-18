-- AlterTable
ALTER TABLE `show_seats` ADD COLUMN `heldByUserId` VARCHAR(191) NULL,
    ADD COLUMN `holdId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `seat_holds` (
    `id` VARCHAR(191) NOT NULL,
    `showId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `status` ENUM('ACTIVE', 'RELEASED', 'EXPIRED', 'BOOKED') NOT NULL DEFAULT 'ACTIVE',
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `seat_holds_userId_idx`(`userId`),
    INDEX `seat_holds_showId_idx`(`showId`),
    INDEX `seat_holds_status_idx`(`status`),
    INDEX `seat_holds_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `show_seats_holdId_idx` ON `show_seats`(`holdId`);

-- CreateIndex
CREATE INDEX `show_seats_heldByUserId_idx` ON `show_seats`(`heldByUserId`);

-- AddForeignKey
ALTER TABLE `show_seats` ADD CONSTRAINT `show_seats_holdId_fkey` FOREIGN KEY (`holdId`) REFERENCES `seat_holds`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `seat_holds` ADD CONSTRAINT `seat_holds_showId_fkey` FOREIGN KEY (`showId`) REFERENCES `shows`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `seat_holds` ADD CONSTRAINT `seat_holds_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
