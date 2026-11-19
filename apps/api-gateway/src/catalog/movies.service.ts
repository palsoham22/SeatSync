import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService, Prisma, ShowStatus } from '@seatsync/database';
import { QueryMoviesDto } from './dto/query-movies.dto';

@Injectable()
export class MoviesService {
  private readonly logger = new Logger(MoviesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryMoviesDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 10));
    const skip = (page - 1) * limit;

    const where: Prisma.MovieWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    if (query.genre) {
      where.genre = { contains: query.genre };
    }

    if (query.search) {
      where.title = { contains: query.search };
    }

    try {
      const [items, total] = await Promise.all([
        this.prisma.movie.findMany({
          where,
          skip,
          take: limit,
          orderBy: { releaseDate: 'desc' },
        }),
        this.prisma.movie.count({ where }),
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
        `Failed to retrieve movies from database (query: ${JSON.stringify(query)}): ${error?.message}`,
        error?.stack,
      );
      throw error;
    }
  }

  async findById(id: string) {
    try {
      const movie = await this.prisma.movie.findUnique({
        where: { id },
        include: {
          _count: {
            select: { shows: true },
          },
        },
      });

      if (!movie) {
        throw new NotFoundException(`Movie with ID "${id}" not found.`);
      }

      return movie;
    } catch (error: any) {
      if (error instanceof NotFoundException) throw error;
      this.logger.error(`Failed to find movie "${id}": ${error?.message}`, error?.stack);
      throw error;
    }
  }

  async findShowsForMovie(movieId: string, city?: string, date?: string) {
    // Verify movie exists
    await this.findById(movieId);

    const where: Prisma.ShowWhereInput = {
      movieId,
      status: ShowStatus.SCHEDULED,
    };

    if (city) {
      where.screen = {
        theatre: {
          city: { equals: city },
        },
      };
    }

    if (date) {
      const parsedDate = new Date(date);
      if (!isNaN(parsedDate.getTime())) {
        const startOfDay = new Date(parsedDate);
        startOfDay.setUTCHours(0, 0, 0, 0);

        const endOfDay = new Date(parsedDate);
        endOfDay.setUTCHours(23, 59, 59, 999);

        where.startTime = {
          gte: startOfDay,
          lte: endOfDay,
        };
      }
    }

    try {
      return await this.prisma.show.findMany({
        where,
        include: {
          screen: {
            include: {
              theatre: true,
            },
          },
        },
        orderBy: { startTime: 'asc' },
      });
    } catch (error: any) {
      this.logger.error(
        `Failed to find shows for movie "${movieId}": ${error?.message}`,
        error?.stack,
      );
      throw error;
    }
  }
}
