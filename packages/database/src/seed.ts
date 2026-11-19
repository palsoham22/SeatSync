import {
  PrismaClient,
  UserRole,
  MovieStatus,
  SeatType,
  ShowStatus,
  ShowSeatStatus,
  Prisma,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

export async function runSeed(existingPrisma?: PrismaClient) {
  const prisma = existingPrisma || new PrismaClient();
  const shouldDisconnect = !existingPrisma;

  try {
    console.log('🌱 Starting SeatSync database seeding...');

    // ----------------------------------------------------
    // 1. Seed Users (1 ADMIN, 1 USER)
    // ----------------------------------------------------
    console.log('👤 Seeding users...');
    const salt = bcrypt.genSaltSync(10);
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@SeatSync2026!';
    const userPassword = process.env.SEED_USER_PASSWORD || 'User@SeatSync2026!';
    const adminPasswordHash = bcrypt.hashSync(adminPassword, salt);
    const userPasswordHash = bcrypt.hashSync(userPassword, salt);

    const adminUser = await prisma.user.upsert({
      where: { email: 'admin@seatsync.local' },
      update: {}, // Preserve existing user data; never overwrite passwords
      create: {
        name: 'SeatSync Admin',
        email: 'admin@seatsync.local',
        passwordHash: adminPasswordHash,
        role: UserRole.ADMIN,
      },
    });

    const normalUser = await prisma.user.upsert({
      where: { email: 'user@seatsync.local' },
      update: {}, // Preserve existing user data; never overwrite passwords
      create: {
        name: 'John Doe',
        email: 'user@seatsync.local',
        passwordHash: userPasswordHash,
        role: UserRole.USER,
      },
    });

    console.log(`   ✓ Admin user: ${adminUser.email} (ID: ${adminUser.id})`);
    console.log(`   ✓ Standard user: ${normalUser.email} (ID: ${normalUser.id})`);

    // ----------------------------------------------------
    // 2. Seed Movies (3 movies)
    // ----------------------------------------------------
    console.log('🎬 Seeding movies...');
    const moviesData = [
      {
        title: 'Interstellar: Beyond Time',
        description:
          'A team of courageous explorers venture through a newly discovered wormhole in deep space to find a viable new home for humanity before Earth becomes uninhabitable.',
        language: 'English',
        genre: 'Sci-Fi / Adventure',
        duration: 169,
        releaseDate: new Date('2026-05-15T00:00:00Z'),
        posterUrl: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=800&auto=format&fit=crop&q=80',
        status: MovieStatus.NOW_SHOWING,
      },
      {
        title: 'Cyber City 2099',
        description:
          'In a neon-drenched futuristic metropolis, a cybernetically enhanced detective uncovers a massive conspiracy that threatens to shatter the fragile peace between humans and synthetic beings.',
        language: 'English',
        genre: 'Action / Cyberpunk',
        duration: 145,
        releaseDate: new Date('2026-06-01T00:00:00Z'),
        posterUrl: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=800&auto=format&fit=crop&q=80',
        status: MovieStatus.NOW_SHOWING,
      },
      {
        title: 'Shadows of the Past',
        description:
          'A gripping psychological thriller following an investigative journalist who returns to her secluded coastal hometown to uncover the truth behind a mysterious disappearance from thirty years ago.',
        language: 'English',
        genre: 'Thriller / Mystery',
        duration: 122,
        releaseDate: new Date('2026-07-10T00:00:00Z'),
        posterUrl: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=800&auto=format&fit=crop&q=80',
        status: MovieStatus.UPCOMING,
      },
    ];

    const seededMovies = [];
    for (const m of moviesData) {
      let movie = await prisma.movie.findFirst({ where: { title: m.title } });
      if (!movie) {
        movie = await prisma.movie.create({ data: m });
      }
      seededMovies.push(movie);
      console.log(`   ✓ Movie: ${movie.title} (Status: ${movie.status})`);
    }

    // ----------------------------------------------------
    // 3. Seed Theatres & Screens (2 theatres, multiple screens)
    // ----------------------------------------------------
    console.log('🏢 Seeding theatres and screens...');
    const theatresData = [
      {
        name: 'PVR Grand Luxe Cinema',
        address: 'Forum Tech Mall, Koramangala',
        city: 'Bengaluru',
        screens: [
          { name: 'Audi 1 (IMAX Laser)' },
          { name: 'Audi 2 (Dolby Atmos)' },
        ],
      },
      {
        name: 'INOX Mega Cineplex',
        address: 'CR2 Mall, Nariman Point',
        city: 'Mumbai',
        screens: [
          { name: 'Screen 1 (4DX Experience)' },
          { name: 'Screen 2 (VIP Premiere)' },
        ],
      },
    ];

    const seededScreens: Array<{ id: string; name: string; theatreId: string }> = [];

    for (const t of theatresData) {
      let theatre = await prisma.theatre.findFirst({
        where: { name: t.name, city: t.city },
      });

      if (!theatre) {
        theatre = await prisma.theatre.create({
          data: {
            name: t.name,
            address: t.address,
            city: t.city,
          },
        });
      }

      console.log(`   ✓ Theatre: ${theatre.name} in ${theatre.city}`);

      for (const s of t.screens) {
        const screen = await prisma.screen.upsert({
          where: {
            theatreId_name: {
              theatreId: theatre.id,
              name: s.name,
            },
          },
          update: {},
          create: {
            name: s.name,
            theatreId: theatre.id,
            totalSeats: 50,
          },
        });

        seededScreens.push(screen);
        console.log(`     - Screen: ${screen.name}`);
      }
    }

    // ----------------------------------------------------
    // 4. Seed Seats for each screen (5 rows x 10 seats = 50 seats)
    // ----------------------------------------------------
    console.log('🪑 Seeding seats for all screens...');
    const rows = [
      { row: 'A', type: SeatType.RECLINER },
      { row: 'B', type: SeatType.PREMIUM },
      { row: 'C', type: SeatType.PREMIUM },
      { row: 'D', type: SeatType.REGULAR },
      { row: 'E', type: SeatType.REGULAR },
    ];

    for (const screen of seededScreens) {
      for (const r of rows) {
        for (let seatNum = 1; seatNum <= 10; seatNum++) {
          const seatNumberStr = seatNum.toString();
          await prisma.seat.upsert({
            where: {
              screenId_row_seatNumber: {
                screenId: screen.id,
                row: r.row,
                seatNumber: seatNumberStr,
              },
            },
            update: {},
            create: {
              screenId: screen.id,
              row: r.row,
              seatNumber: seatNumberStr,
              seatType: r.type,
            },
          });
        }
      }
    }
    console.log(
      `   ✓ Seeded 50 seats across each of ${seededScreens.length} screens (${seededScreens.length * 50} total seats)`,
    );

    // ----------------------------------------------------
    // 5. Seed Shows
    // ----------------------------------------------------
    console.log('🕒 Seeding upcoming shows...');
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const dayAfter = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);

    const showsToSeed = [
      {
        movieIndex: 0, // Interstellar
        screenIndex: 0, // PVR Audi 1
        startTime: new Date(tomorrow.getTime() + 10 * 3600 * 1000), // 10:00 AM
        endTime: new Date(tomorrow.getTime() + 13 * 3600 * 1000), // 1:00 PM
        basePrice: new Prisma.Decimal('350.00'),
        status: ShowStatus.SCHEDULED,
      },
      {
        movieIndex: 0, // Interstellar
        screenIndex: 0, // PVR Audi 1
        startTime: new Date(tomorrow.getTime() + 14 * 3600 * 1000 + 30 * 60 * 1000), // 2:30 PM
        endTime: new Date(tomorrow.getTime() + 17 * 3600 * 1000 + 30 * 60 * 1000), // 5:30 PM
        basePrice: new Prisma.Decimal('400.00'),
        status: ShowStatus.SCHEDULED,
      },
      {
        movieIndex: 1, // Cyber City 2099
        screenIndex: 1, // PVR Audi 2
        startTime: new Date(tomorrow.getTime() + 18 * 3600 * 1000), // 6:00 PM
        endTime: new Date(tomorrow.getTime() + 20 * 3600 * 1000 + 30 * 60 * 1000), // 8:30 PM
        basePrice: new Prisma.Decimal('320.00'),
        status: ShowStatus.SCHEDULED,
      },
      {
        movieIndex: 1, // Cyber City 2099
        screenIndex: 2, // INOX Screen 1
        startTime: new Date(tomorrow.getTime() + 19 * 3600 * 1000 + 30 * 60 * 1000), // 7:30 PM
        endTime: new Date(tomorrow.getTime() + 22 * 3600 * 1000), // 10:00 PM
        basePrice: new Prisma.Decimal('380.00'),
        status: ShowStatus.SCHEDULED,
      },
      {
        movieIndex: 2, // Shadows of the Past (Premiere)
        screenIndex: 3, // INOX Audi 2
        startTime: new Date(dayAfter.getTime() + 16 * 3600 * 1000), // 4:00 PM
        endTime: new Date(dayAfter.getTime() + 18 * 3600 * 1000 + 15 * 60 * 1000), // 6:15 PM
        basePrice: new Prisma.Decimal('280.00'),
        status: ShowStatus.SCHEDULED,
      },
    ];

    const seededShows = [];
    for (const s of showsToSeed) {
      const movie = seededMovies[s.movieIndex];
      const screen = seededScreens[s.screenIndex];

      let show = await prisma.show.findFirst({
        where: {
          screenId: screen.id,
          startTime: s.startTime,
        },
      });

      if (!show) {
        show = await prisma.show.create({
          data: {
            movieId: movie.id,
            screenId: screen.id,
            startTime: s.startTime,
            endTime: s.endTime,
            basePrice: s.basePrice,
            status: s.status,
          },
        });
      }

      seededShows.push(show);
      console.log(
        `   ✓ Show: "${movie.title}" on ${screen.name} at ${s.startTime.toISOString()}`,
      );
    }

    // ----------------------------------------------------
    // 6. Seed ShowSeat inventory records for every seat in every show
    // ----------------------------------------------------
    console.log('🎟️ Seeding ShowSeat inventory for all shows and seats...');
    let totalShowSeats = 0;

    for (const show of seededShows) {
      const screenSeats = await prisma.seat.findMany({
        where: { screenId: show.screenId },
      });

      for (const seat of screenSeats) {
        await prisma.showSeat.upsert({
          where: {
            showId_seatId: {
              showId: show.id,
              seatId: seat.id,
            },
          },
          update: {},
          create: {
            showId: show.id,
            seatId: seat.id,
            status: ShowSeatStatus.AVAILABLE,
            version: 0,
          },
        });
        totalShowSeats++;
      }
    }

    console.log(
      `   ✓ Seeded ${totalShowSeats} ShowSeat inventory records across ${seededShows.length} shows (${totalShowSeats / seededShows.length} seats/show)`,
    );

    console.log('✅ SeatSync database seed completed successfully!');
  } finally {
    if (shouldDisconnect) {
      await prisma.$disconnect();
    }
  }
}
