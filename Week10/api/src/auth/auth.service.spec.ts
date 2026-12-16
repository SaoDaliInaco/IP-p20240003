import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { createPrismaMock, type PrismaMock } from '../testing/prisma-mock.js';
import { aUser } from '../testing/fixtures.js';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: PrismaMock;
  // A fake JwtService: we test our code, not the jsonwebtoken library
  const jwt = { signAsync: vi.fn().mockResolvedValue('signed.token.here') };

  beforeEach(async () => {
    prisma = createPrismaMock();
    jwt.signAsync.mockClear();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwt },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  it('can be created', () => {
    expect(service).toBeDefined();
  });

  // One real hash for all login tests (hashing is slow on purpose)
  let passwordHash: string;
  beforeAll(async () => {
    passwordHash = await argon2.hash('student-pass');
  });

  describe('register', () => {
    it('stores a lower-case email and an argon2 hash, never the password', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(async ({ data }) =>
        aUser({ ...data, id: 7 }),
      );

      const user = await service.register({
        email: 'New.Student@Example.EDU',
        name: 'Vanna',
        password: 'student-pass',
      });

      const { data } = prisma.user.create.mock.calls[0]![0];
      expect(data.email).toBe('new.student@example.edu');
      expect(data).not.toHaveProperty('password');
      expect(data.passwordHash).not.toBe('student-pass');
      expect(data.passwordHash).toMatch(/^\$argon2id\$/);
      expect(await argon2.verify(data.passwordHash, 'student-pass')).toBe(true);
      expect(user).not.toHaveProperty('passwordHash');
      expect(user.email).toBe('new.student@example.edu');
    });

    it('409 if the email is taken, in any letter case', async () => {
      prisma.user.findUnique.mockResolvedValue(aUser());

      await expect(
        service.register({
          email: 'DARA@example.edu',
          name: 'Dara',
          password: 'student-pass',
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'dara@example.edu' },
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('signs a token with the user id as `sub`, and returns the user without the hash', async () => {
      prisma.user.findUnique.mockResolvedValue(aUser({ passwordHash }));

      const res = await service.login({
        email: 'Dara@Example.edu',
        password: 'student-pass',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'dara@example.edu' },
      });
      expect(jwt.signAsync).toHaveBeenCalledWith({
        sub: 3,
        email: 'dara@example.edu',
        role: 'STUDENT',
      });
      expect(res.accessToken).toBe('signed.token.here');
      expect(res.user).not.toHaveProperty('passwordHash');
      expect(res.user.id).toBe(3);
    });

    it('the same 401 for a wrong password and for an unknown email', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(aUser({ passwordHash }));
      const wrongPassword = await service
        .login({ email: 'dara@example.edu', password: 'wrong-pass' })
        .catch((e: unknown) => e);

      prisma.user.findUnique.mockResolvedValueOnce(null);
      const unknownEmail = await service
        .login({ email: 'nobody@example.edu', password: 'student-pass' })
        .catch((e: unknown) => e);

      expect(wrongPassword).toBeInstanceOf(UnauthorizedException);
      expect(unknownEmail).toBeInstanceOf(UnauthorizedException);
      expect((wrongPassword as Error).message).toBe(
        'Invalid email or password',
      );
      expect((unknownEmail as Error).message).toBe(
        (wrongPassword as Error).message,
      );
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });
  });

  describe('me', () => {
    it('returns the user without the hash', async () => {
      prisma.user.findUnique.mockResolvedValue(aUser());

      const me = await service.me(3);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 3 } });
      expect(me).not.toHaveProperty('passwordHash');
      expect(me).toMatchObject({ id: 3, email: 'dara@example.edu' });
    });

    it('401 if the account was deleted after the token was issued', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.me(3)).rejects.toThrow(UnauthorizedException);
    });
  });
});
