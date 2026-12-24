import { NotFoundException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { RestaurantsService } from './restaurants.service';

function makeModel(overrides: Record<string, any> = {}) {
  const chain = { sort: (jest.fn() as any).mockReturnThis(), exec: (jest.fn() as any).mockResolvedValue([]) };
  return { find: jest.fn(() => chain), findById: jest.fn(() => chain), ...overrides } as any;
}

describe('RestaurantsService', () => {
  it('filters by the since timestamp so short polling only returns changes', async () => {
    const model = makeModel();
    const service = new RestaurantsService(model);
    await service.findAll('2026-12-20T10:00:00.000Z');
    const filter = (model.find as any).mock.calls[0][0];
    expect(filter.updatedAt.$gt).toBeInstanceOf(Date);
    expect(filter.updatedAt.$gt.toISOString()).toBe('2026-12-20T10:00:00.000Z');
  });

  it('filters by cuisine when one is given', async () => {
    const model = makeModel();
    const service = new RestaurantsService(model);
    await service.findAll(undefined, 'italian');
    expect((model.find as any).mock.calls[0][0]).toEqual({ cuisine: 'italian' });
  });

  it('throws when a restaurant does not exist', async () => {
    const model = makeModel({ findById: jest.fn(() => ({ exec: (jest.fn() as any).mockResolvedValue(null) })) });
    const service = new RestaurantsService(model);
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});
