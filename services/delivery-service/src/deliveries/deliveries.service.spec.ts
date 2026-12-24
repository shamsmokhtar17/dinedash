import { NotFoundException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { DeliveriesService } from './deliveries.service';

function makeService(overrides: Record<string, any> = {}) {
  const model = {
    findById: jest.fn(() => ({ exec: (jest.fn() as any).mockResolvedValue(null) })),
    findOne: jest.fn(() => ({ exec: (jest.fn() as any).mockResolvedValue(null) })),
    find: jest.fn(() => ({ exec: (jest.fn() as any).mockResolvedValue([]) })),
    ...overrides,
  };
  const drivers = { assign: (jest.fn() as any) } as any;
  const events = { publish: (jest.fn() as any), stream: (jest.fn() as any) } as any;
  const orders = { notifyDeliveryStatus: (jest.fn() as any) } as any;
  return { service: new DeliveriesService(model as any, drivers, events, orders), model };
}

describe('DeliveriesService', () => {
  it('throws when a delivery does not exist', async () => {
    const { service } = makeService();
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('looks a delivery up by order id', async () => {
    const { service, model } = makeService();
    await expect(service.findByOrderId('o1')).rejects.toBeInstanceOf(NotFoundException);
    expect((model.findOne as any).mock.calls[0][0]).toEqual({ orderId: 'o1' });
  });
});
