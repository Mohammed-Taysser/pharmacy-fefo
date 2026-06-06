import { afterEach, describe, expect, it, vi } from 'vitest';

import { api, hasSession, setTokens } from './api';

afterEach(() => {
  setTokens(null, null);
  vi.unstubAllGlobals();
});

describe('api client', () => {
  it('tracks the session from stored tokens', () => {
    expect(hasSession()).toBe(false);
    setTokens('access', 'refresh');
    expect(hasSession()).toBe(true);
  });

  it('throws an ApiError carrying the backend problem code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: () =>
          Promise.resolve({ code: 'INSUFFICIENT_STOCK', message: 'no stock' }),
      })
    );

    await expect(
      api.dispense({ productId: 'p', quantity: 1 })
    ).rejects.toMatchObject({
      status: 409,
      code: 'INSUFFICIENT_STOCK',
      message: 'no stock',
    });
  });

  it('returns parsed JSON on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ id: 'p1', name: 'Amox' }),
      })
    );

    await expect(api.getProduct('p1')).resolves.toEqual({
      id: 'p1',
      name: 'Amox',
    });
  });

  it('encodes query params and omits empty ones', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ data: [], page: 1, limit: 20, total: 0 }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.listProducts({ q: 'amox', isActive: undefined, page: 2 });

    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toContain('/products?');
    expect(url).toContain('q=amox');
    expect(url).toContain('page=2');
    expect(url).not.toContain('isActive');
  });
});
