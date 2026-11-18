import { ConflictException, UnauthorizedException, NotFoundException } from '@nestjs/common';
import { UserRole } from '@seatsync/database';
import * as bcrypt from 'bcryptjs';

// Mock @nestjs/jwt before importing AuthService to avoid Jest CommonJS/ESM node_modules conflict
jest.mock('@nestjs/jwt', () => ({
  JwtService: class MockJwtService {
    signAsync = jest.fn().mockResolvedValue('mock-jwt-token');
  },
}));

import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: any;
  let jwtService: any;

  const mockUser = {
    id: 'user-uuid-1',
    name: 'Test Customer',
    email: 'test@seatsync.local',
    passwordHash: '',
    role: UserRole.USER,
    createdAt: new Date('2026-11-18T00:00:00.000Z'),
    updatedAt: new Date('2026-11-18T00:00:00.000Z'),
  };

  beforeAll(() => {
    mockUser.passwordHash = bcrypt.hashSync('Password123!', 10);
  });

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    };

    jwtService = {
      signAsync: jest.fn().mockResolvedValue('mock-jwt-token'),
    };

    service = new AuthService(prisma, jwtService);
  });

  describe('register', () => {
    it('should successfully register a new user and return JWT with safe user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(mockUser);

      const result = await service.register({
        name: 'Test Customer',
        email: 'test@seatsync.local',
        password: 'Password123!',
      });

      expect(result).toHaveProperty('accessToken', 'mock-jwt-token');
      expect(result.user).toEqual({
        id: mockUser.id,
        name: mockUser.name,
        email: mockUser.email,
        role: mockUser.role,
        createdAt: mockUser.createdAt,
      });
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(prisma.user.create).toHaveBeenCalled();
    });

    it('should reject registration with duplicate email (ConflictException)', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      await expect(
        service.register({
          name: 'Another User',
          email: 'test@seatsync.local',
          password: 'Password123!',
        }),
      ).rejects.toThrow(ConflictException);

      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('should allow assigning ADMIN role when explicitly requested', async () => {
      const adminUser = { ...mockUser, id: 'admin-uuid', role: UserRole.ADMIN };
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(adminUser);

      const result = await service.register({
        name: 'Admin User',
        email: 'admin@seatsync.local',
        password: 'Password123!',
        role: 'ADMIN',
      });

      expect(result.user.role).toBe(UserRole.ADMIN);
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ role: UserRole.ADMIN }),
      });
    });
  });

  describe('login', () => {
    it('should successfully login and return JWT token', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.login({
        email: 'test@seatsync.local',
        password: 'Password123!',
      });

      expect(result).toHaveProperty('accessToken', 'mock-jwt-token');
      expect(result.user.email).toBe(mockUser.email);
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('should reject login with incorrect password (UnauthorizedException)', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      await expect(
        service.login({
          email: 'test@seatsync.local',
          password: 'WrongPassword!',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should reject login for non-existent email (UnauthorizedException)', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({
          email: 'nonexistent@seatsync.local',
          password: 'Password123!',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('getMe', () => {
    it('should return safe user profile for valid ID', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.getMe(mockUser.id);

      expect(result.id).toBe(mockUser.id);
      expect(result.email).toBe(mockUser.email);
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('should throw NotFoundException if user ID does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getMe('non-existent-id')).rejects.toThrow(NotFoundException);
    });
  });
});
