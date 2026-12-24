import { ConflictException, NotFoundException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { TablesService } from './tables.service';
import { TableEventsService } from './table-events.service';

// The model is replaced by an object with only the methods the service calls,
// so these tests describe behaviour without a database.
function makeModel(overrides: Record<string, any> = {}) {
  return {
    findOne: (jest.fn() as any),
    create: (jest.fn() as any),
    findOneAndUpdate: (jest.fn() as any),
    findByIdAndUpdate: (jest.fn() as any),
    find: (jest.fn() as any),
    ...overrides,
  } as any;
}

function makeEvents() {
  // subscribe() has to return a subscription, because the service unsubscribes
  // as soon as the wait ends.
  const subscribe = jest.fn(() => ({ unsubscribe: (jest.fn() as any) }));
  return { publish: (jest.fn() as any), changes$: { subscribe } } as unknown as TableEventsService;
}

describe('TablesService', () => {
  it('rejects a second table with the same number in the same restaurant', async () => {
    const model = makeModel({ findOne: (jest.fn() as any).mockResolvedValue({ _id: 'existing' }) });
    const service = new TablesService(model, makeEvents());

    await expect(
      service.create({ restaurantId: 'r1', tableNumber: 7, capacity: 4 } as any),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(model.create).not.toHaveBeenCalled();
  });

  it('creates a table as free and publishes the new version', async () => {
    const created = { _id: 't1', status: 'free', version: 111 };
    const model = makeModel({
      findOne: (jest.fn() as any).mockResolvedValue(null),
      create: (jest.fn() as any).mockResolvedValue(created),
    });
    const events = makeEvents();
    const service = new TablesService(model, events);

    const table = await service.create({ restaurantId: 'r1', tableNumber: 7, capacity: 4 } as any);

    expect(table).toBe(created);
    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'free', tableNumber: 7 }),
    );
    expect(events.publish).toHaveBeenCalledWith(111);
  });

  it('holds a free table for a reservation', async () => {
    const held = { _id: 't1', status: 'reserved', currentReservationId: 'res1', version: 222 };
    const model = makeModel({ findOneAndUpdate: (jest.fn() as any).mockResolvedValue(held) });
    const events = makeEvents();
    const service = new TablesService(model, events);

    await expect(service.hold('t1', 'res1')).resolves.toBe(held);
    // The status check must be part of the query, otherwise two reservations
    // racing for the same table could both succeed.
    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 't1', status: 'free' },
      expect.objectContaining({ $set: expect.objectContaining({ status: 'reserved' }) }),
      { new: true },
    );
    expect(events.publish).toHaveBeenCalledWith(222);
  });

  it('refuses to hold a table that is no longer free', async () => {
    const model = makeModel({ findOneAndUpdate: (jest.fn() as any).mockResolvedValue(null) });
    const service = new TablesService(model, makeEvents());

    await expect(service.hold('t1', 'res1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('releases a table back to free', async () => {
    const freed = { _id: 't1', status: 'free', currentReservationId: null, version: 333 };
    const model = makeModel({ findByIdAndUpdate: (jest.fn() as any).mockResolvedValue(freed) });
    const events = makeEvents();
    const service = new TablesService(model, events);

    await expect(service.release('t1')).resolves.toBe(freed);
    expect(events.publish).toHaveBeenCalledWith(333);
  });

  it('throws when releasing a table that does not exist', async () => {
    const model = makeModel({ findByIdAndUpdate: (jest.fn() as any).mockResolvedValue(null) });
    const service = new TablesService(model, makeEvents());

    await expect(service.release('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('long polling answers immediately when the caller is behind', async () => {
    const newest = {
      sort: (jest.fn() as any).mockReturnThis(),
      select: (jest.fn() as any).mockReturnThis(),
      lean: (jest.fn() as any).mockResolvedValue({ version: 500 }),
    };
    const list = { sort: (jest.fn() as any).mockReturnThis(), lean: (jest.fn() as any).mockResolvedValue([{ _id: 't1' }]) };
    const model = makeModel({
      findOne: (jest.fn() as any).mockReturnValue(newest),
      find: (jest.fn() as any).mockReturnValue(list),
    });
    const service = new TablesService(model, makeEvents());

    const result: any = await service.waitForUpdates({ since: 100, timeout: 5 } as any);

    expect(result.changed).toBe(true);
    expect(result.version).toBe(500);
    expect(result.waitedMs).toBe(0);
  });

  it('long polling holds the request and answers changed:false when nothing happens', async () => {
    const newest = {
      sort: (jest.fn() as any).mockReturnThis(),
      select: (jest.fn() as any).mockReturnThis(),
      lean: (jest.fn() as any).mockResolvedValue({ version: 500 }),
    };
    const model = makeModel({ findOne: (jest.fn() as any).mockReturnValue(newest) });
    const service = new TablesService(model, makeEvents());

    const started = Date.now();
    const result: any = await service.waitForUpdates({ since: 500, timeout: 1 } as any);
    const elapsed = Date.now() - started;

    expect(result.changed).toBe(false);
    // It has to actually wait, otherwise this would be short polling.
    expect(elapsed).toBeGreaterThanOrEqual(900);
    expect(result.waitedMs).toBeGreaterThanOrEqual(900);
  });
});
