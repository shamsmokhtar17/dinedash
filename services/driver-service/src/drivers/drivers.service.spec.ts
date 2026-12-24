import { NotFoundException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { DriversService } from './drivers.service';

function makeService(overrides: Record<string, any> = {}) {
  const model = {
    find: jest.fn(() => ({ exec: (jest.fn() as any).mockResolvedValue([]) })),
    findById: jest.fn(() => ({ exec: (jest.fn() as any).mockResolvedValue(null) })),
    ...overrides,
  };
  return { service: new DriversService(model as any), model };
}

describe('DriversService', () => {
  it('only returns drivers who are free to take a delivery', async () => {
    const { service, model } = makeService();
    await service.findAvailable();
    expect((model.find as any).mock.calls[0][0]).toEqual({ isAvailable: true, currentDeliveryId: null });
  });

  it('rejects an id that is not a MongoDB ObjectId without querying the database', async () => {
    const { service, model } = makeService();
    await expect(service.findOne('not-an-id')).rejects.toBeInstanceOf(NotFoundException);
    expect(model.findById).not.toHaveBeenCalled();
  });

  it('throws when the driver does not exist', async () => {
    const { service } = makeService();
    await expect(service.findOne('6b28b54822cd3be52f2879ca')).rejects.toBeInstanceOf(NotFoundException);
  });
});
