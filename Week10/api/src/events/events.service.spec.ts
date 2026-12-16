import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { EventsService } from './events.service.js';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { createPrismaMock, type PrismaMock } from '../testing/prisma-mock.js';
import { anEvent, club, organiser } from '../testing/fixtures.js';
import type { CreateEventDto } from './dto/create-event.dto.js';

describe('EventsService', () => {
  let service: EventsService;
  let prisma: PrismaMock;

  beforeEach(async () => {
    prisma = createPrismaMock();
    const moduleRef = await Test.createTestingModule({
      providers: [EventsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(EventsService);
  });

  describe('findAll', () => {
    it('without filters: all events, soonest first', async () => {
      prisma.event.findMany.mockResolvedValue([]);
      await service.findAll();
      expect(prisma.event.findMany).toHaveBeenCalledWith({
        where: { category: undefined },
        orderBy: { startsAt: 'asc' },
      });
    });

    it('search looks in the title and the location, ignoring case and spaces around it', async () => {
      prisma.event.findMany.mockResolvedValue([]);
      await service.findAll({ category: 'workshop', search: '  Lab ' });
      expect(prisma.event.findMany).toHaveBeenCalledWith({
        where: {
          category: 'workshop',
          OR: [
            { title: { contains: 'Lab', mode: 'insensitive' } },
            { location: { contains: 'Lab', mode: 'insensitive' } },
          ],
        },
        orderBy: { startsAt: 'asc' },
      });
    });

    it('an empty search is no search', async () => {
      prisma.event.findMany.mockResolvedValue([]);
      await service.findAll({ search: '   ' });
      const [args] = prisma.event.findMany.mock.calls[0]!;
      expect(args.where).not.toHaveProperty('OR');
    });
  });

  it('create sets the organiser from the logged-in user', async () => {
    const dto: CreateEventDto = {
      title: 'Docker Basics',
      category: 'workshop',
      startsAt: '2026-12-01T10:00:00.000Z',
      location: 'Lab 1',
      capacity: 20,
      description: '',
    };
    prisma.event.create.mockResolvedValue(anEvent());

    await service.create(dto, organiser);

    expect(prisma.event.create).toHaveBeenCalledWith({
      data: { ...dto, organiserId: organiser.id },
    });
  });

  it('findOne returns the event, or 404', async () => {
    prisma.event.findUnique.mockResolvedValueOnce(anEvent());
    await expect(service.findOne(2)).resolves.toEqual(anEvent());
    prisma.event.findUnique.mockResolvedValueOnce(null);
    await expect(service.findOne(99)).rejects.toThrow('Event 99 not found');
  });

  describe('update and remove: only the event’s own organiser', () => {
    it('the owner may update', async () => {
      prisma.event.findUnique.mockResolvedValue(
        anEvent({ organiserId: organiser.id }),
      );
      prisma.event.update.mockResolvedValue(anEvent({ capacity: 40 }));

      const updated = await service.update(2, { capacity: 40 }, organiser);

      expect(updated.capacity).toBe(40);
      expect(prisma.event.update).toHaveBeenCalledWith({
        where: { id: 2 },
        data: { capacity: 40 },
      });
    });

    it('the owner may remove', async () => {
      prisma.event.findUnique.mockResolvedValue(
        anEvent({ organiserId: organiser.id }),
      );
      await service.remove(2, organiser);
      expect(prisma.event.delete).toHaveBeenCalledWith({ where: { id: 2 } });
    });

    it('another organiser gets 403 and nothing is written', async () => {
      prisma.event.findUnique.mockResolvedValue(
        anEvent({ organiserId: organiser.id }),
      );

      await expect(service.update(2, { capacity: 40 }, club)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.remove(2, club)).rejects.toThrow(ForbiddenException);
      expect(prisma.event.update).not.toHaveBeenCalled();
      expect(prisma.event.delete).not.toHaveBeenCalled();
    });

    it('a missing event is 404 before any ownership check', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(service.update(99, { capacity: 40 }, club)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.remove(99, club)).rejects.toThrow(NotFoundException);
      expect(prisma.event.update).not.toHaveBeenCalled();
      expect(prisma.event.delete).not.toHaveBeenCalled();
    });
  });
});
