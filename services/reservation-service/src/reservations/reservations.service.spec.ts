import { BadRequestException, ConflictException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { ReservationsService } from './reservations.service';

function makeModel(overrides: Record<string, any> = {}) {
  return { findOne: (jest.fn() as any).mockResolvedValue(null), create: (jest.fn() as any), ...overrides } as any;
}

function makeClients(opts: { restaurant?: boolean; order?: boolean; hold?: any } = {}) {
  return {
    restaurants: { exists: (jest.fn() as any).mockResolvedValue(opts.restaurant ?? true) } as any,
    tables: { hold: (jest.fn() as any).mockResolvedValue(opts.hold ?? { ok: true }), release: (jest.fn() as any) } as any,
    orders: { exists: (jest.fn() as any).mockResolvedValue(opts.order ?? true) } as any,
  };
}

const dto = {
  restaurantId: 'r1',
  tableId: 't1',
  date: '2026-12-25',
  time: '20:00',
  partySize: 2,
  customerName: 'Demo',
} as any;

describe('ReservationsService', () => {
  it('rejects a reservation for a restaurant that does not exist', async () => {
    const c = makeClients({ restaurant: false });
    const service = new ReservationsService(makeModel(), c.restaurants, c.tables, c.orders);
    await expect(service.create(dto)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a reservation whose pre-order does not exist', async () => {
    const c = makeClients({ order: false });
    const service = new ReservationsService(makeModel(), c.restaurants, c.tables, c.orders);
    await expect(service.create({ ...dto, orderId: 'o1' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a table that is already booked for the same date and time', async () => {
    const model = makeModel({ findOne: (jest.fn() as any).mockResolvedValue({ _id: 'existing' }) });
    const c = makeClients();
    const service = new ReservationsService(model, c.restaurants, c.tables, c.orders);
    await expect(service.create(dto)).rejects.toBeInstanceOf(ConflictException);
    expect(model.create).not.toHaveBeenCalled();
  });

  it('creates a pending reservation and holds its table', async () => {
    const created = { id: 'res1', status: 'pending', deleteOne: (jest.fn() as any) };
    const model = makeModel({ create: (jest.fn() as any).mockResolvedValue(created) });
    const c = makeClients();
    const service = new ReservationsService(model, c.restaurants, c.tables, c.orders);
    await expect(service.create(dto)).resolves.toBe(created);
    expect(model.create).toHaveBeenCalledWith(expect.objectContaining({ status: 'pending' }));
    expect(c.tables.hold).toHaveBeenCalledWith('t1', 'res1');
  });

  it('deletes the reservation and explains the fix when the service token is rejected', async () => {
    const created = { id: 'res1', status: 'pending', deleteOne: (jest.fn() as any) };
    const model = makeModel({ create: (jest.fn() as any).mockResolvedValue(created) });
    const c = makeClients({ hold: { ok: false, status: 401 } });
    const service = new ReservationsService(model, c.restaurants, c.tables, c.orders);
    await expect(service.create(dto)).rejects.toThrow(/SERVICE_TOKEN/);
    expect(created.deleteOne).toHaveBeenCalled();
  });

  it('deletes the reservation when another guest took the table first', async () => {
    const created = { id: 'res1', status: 'pending', deleteOne: (jest.fn() as any) };
    const model = makeModel({ create: (jest.fn() as any).mockResolvedValue(created) });
    const c = makeClients({ hold: { ok: false, status: 409 } });
    const service = new ReservationsService(model, c.restaurants, c.tables, c.orders);
    await expect(service.create(dto)).rejects.toBeInstanceOf(ConflictException);
    expect(created.deleteOne).toHaveBeenCalled();
  });
});
