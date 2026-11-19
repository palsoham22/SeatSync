import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService, Prisma } from '@seatsync/database';
import { QueryTheatresDto } from './dto/query-theatres.dto';

@Injectable()
export class TheatresService {
  private readonly logger = new Logger(TheatresService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryTheatresDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 10));
    const skip = (page - 1) * limit;

    const where: Prisma.TheatreWhereInput = {};

    if (query.city) {
      where.city = { contains: query.city };
    }

    try {
      const [items, total] = await Promise.all([
        this.prisma.theatre.findMany({
          where,
          skip,
          take: limit,
          include: {
            screens: {
              select: {
                id: true,
                name: true,
                totalSeats: true,
              },
            },
          },
          orderBy: { name: 'asc' },
        }),
        this.prisma.theatre.count({ where }),
      ]);

      return {
        items,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to retrieve theatres from database (query: ${JSON.stringify(query)}): ${error?.message}`,
        error?.stack,
      );
      throw error;
    }
  }

  async findById(id: string) {
    try {
      const theatre = await this.prisma.theatre.findUnique({
        where: { id },
        include: {
          screens: {
            select: {
              id: true,
              name: true,
              totalSeats: true,
            },
          },
        },
      });

      if (!theatre) {
        throw new NotFoundException(`Theatre with ID "${id}" not found.`);
      }

      return theatre;
    } catch (error: any) {
      if (error instanceof NotFoundException) throw error;
      this.logger.error(`Failed to find theatre "${id}": ${error?.message}`, error?.stack);
      throw error;
    }
  }

  async findScreensByTheatreId(theatreId: string) {
    // Verify theatre exists
    await this.findById(theatreId);

    try {
      return await this.prisma.screen.findMany({
        where: { theatreId },
        orderBy: { name: 'asc' },
      });
    } catch (error: any) {
      this.logger.error(
        `Failed to find screens for theatre "${theatreId}": ${error?.message}`,
        error?.stack,
      );
      throw error;
    }
  }
}
