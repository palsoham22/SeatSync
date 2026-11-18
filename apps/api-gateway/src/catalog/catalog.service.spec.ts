import { NotFoundException } from '@nestjs/common';
import { MoviesService } from './movies.service';
import { TheatresService } from './theatres.service';
import { ShowsService } from './shows.service';
import { MovieStatus } from '@seatsync/database';

describe('Catalog Services', () => {
  let prisma: any;
  let moviesService: MoviesService;
  let theatresService: TheatresService;
  let showsService: ShowsService;

  beforeEach(() => {
    prisma = {
      movie: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
      },
      theatre: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
      },
      screen: {
        findMany: jest.fn(),
      },
      show: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
      },
      seat: {
        findMany: jest.fn(),
      },
      showSeat: {
        findMany: jest.fn(),
      },
    };

    moviesService = new MoviesService(prisma);
    theatresService = new TheatresService(prisma);
    showsService = new ShowsService(prisma);
  });

  describe('MoviesService', () => {
    it('should list movies with pagination and filters', async () => {
      const mockMovies = [
        { id: 'm1', title: 'Interstellar: Beyond Time', status: MovieStatus.NOW_SHOWING },
        { id: 'm2', title: 'Cyber City 2099', status: MovieStatus.NOW_SHOWING },
      ];
      prisma.movie.findMany.mockResolvedValue(mockMovies);
      prisma.movie.count.mockResolvedValue(2);

      const result = await moviesService.findAll({ page: 1, limit: 10 });

      expect(result.items).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
      expect(result.totalPages).toBe(1);
    });

    it('should return movie details when ID exists', async () => {
      const mockMovie = { id: 'm1', title: 'Interstellar', duration: 169 };
      prisma.movie.findUnique.mockResolvedValue(mockMovie);

      const result = await moviesService.findById('m1');

      expect(result.id).toBe('m1');
      expect(result.title).toBe('Interstellar');
    });

    it('should throw NotFoundException when movie ID does not exist', async () => {
      prisma.movie.findUnique.mockResolvedValue(null);

      await expect(moviesService.findById('unknown-id')).rejects.toThrow(NotFoundException);
    });

    it('should return shows for an existing movie', async () => {
      const mockMovie = { id: 'm1', title: 'Interstellar' };
      const mockShows = [{ id: 's1', movieId: 'm1', startTime: new Date() }];
      prisma.movie.findUnique.mockResolvedValue(mockMovie);
      prisma.show.findMany.mockResolvedValue(mockShows);

      const result = await moviesService.findShowsForMovie('m1');

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('s1');
    });
  });

  describe('TheatresService', () => {
    it('should list theatres with city filter', async () => {
      const mockTheatres = [{ id: 't1', name: 'PVR Luxe', city: 'Bengaluru' }];
      prisma.theatre.findMany.mockResolvedValue(mockTheatres);
      prisma.theatre.count.mockResolvedValue(1);

      const result = await theatresService.findAll({ city: 'Bengaluru', page: 1, limit: 10 });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].city).toBe('Bengaluru');
    });

    it('should return theatre details by ID', async () => {
      const mockTheatre = { id: 't1', name: 'PVR Luxe', city: 'Bengaluru' };
      prisma.theatre.findUnique.mockResolvedValue(mockTheatre);

      const result = await theatresService.findById('t1');

      expect(result.name).toBe('PVR Luxe');
    });

    it('should throw NotFoundException for invalid theatre ID', async () => {
      prisma.theatre.findUnique.mockResolvedValue(null);

      await expect(theatresService.findById('non-existent')).rejects.toThrow(NotFoundException);
    });

    it('should return screens for an existing theatre', async () => {
      prisma.theatre.findUnique.mockResolvedValue({ id: 't1' });
      prisma.screen.findMany.mockResolvedValue([
        { id: 'sc1', theatreId: 't1', name: 'Audi 1', totalSeats: 50 },
      ]);

      const result = await theatresService.findScreensByTheatreId('t1');

      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Audi 1');
    });
  });

  describe('ShowsService', () => {
    it('should list shows with relations without N+1 queries', async () => {
      const mockShows = [
        {
          id: 'sh1',
          movieId: 'm1',
          startTime: new Date(),
          movie: { id: 'm1', title: 'Interstellar' },
          screen: { id: 'sc1', theatre: { name: 'PVR' } },
        },
      ];
      prisma.show.findMany.mockResolvedValue(mockShows);
      prisma.show.count.mockResolvedValue(1);

      const result = await showsService.findAll({ page: 1, limit: 10 });

      expect(result.items).toHaveLength(1);
      expect(prisma.show.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            movie: expect.anything(),
            screen: expect.anything(),
          }),
        }),
      );
    });

    it('should throw NotFoundException when show ID does not exist', async () => {
      prisma.show.findUnique.mockResolvedValue(null);

      await expect(showsService.findById('invalid-show-id')).rejects.toThrow(NotFoundException);
    });
  });
});
