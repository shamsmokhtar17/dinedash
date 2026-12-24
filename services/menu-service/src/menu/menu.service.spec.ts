import { NotFoundException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { MenuService } from './menu.service';

function makeModel(overrides: Record<string, any> = {}) {
  const chain = { sort: (jest.fn() as any).mockReturnThis(), exec: (jest.fn() as any).mockResolvedValue([]) };
  return { find: jest.fn(() => chain), findById: jest.fn(() => chain), ...overrides } as any;
}

describe('MenuService', () => {
  it('looks up many items at once by id, which is how the cart and order services price a basket', async () => {
    const model = makeModel();
    const service = new MenuService(model);
    await service.findMany(['a', 'b']);
    expect((model.find as any).mock.calls[0][0]).toEqual({ _id: { $in: ['a', 'b'] } });
  });

  it('filters the menu of one restaurant by category', async () => {
    const model = makeModel();
    const service = new MenuService(model);
    await service.findByRestaurant('r1', undefined, 'dessert');
    expect((model.find as any).mock.calls[0][0]).toEqual({ restaurantId: 'r1', category: 'dessert' });
  });

  it('throws when a menu item does not exist', async () => {
    const model = makeModel({ findById: jest.fn(() => ({ exec: (jest.fn() as any).mockResolvedValue(null) })) });
    const service = new MenuService(model);
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});
