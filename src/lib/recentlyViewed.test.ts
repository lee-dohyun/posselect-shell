import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  RECENTLY_VIEWED_CHANGE_EVENT,
  RECENTLY_VIEWED_COOKIE_NAME,
  RECENTLY_VIEWED_STORAGE_KEY,
  recentlyViewedCookieDomain,
  syncRecentlyViewedCookie,
  parseRecentlyViewedCookie,
  clearRecentlyViewedCookie,
  hydrateRecentlyViewedByIds,
  addRecentlyViewed,
  clearRecentlyViewed,
  getRecentlyViewed,
  type RecentlyViewedItem,
} from './recentlyViewed';

function makeItem(overrides: Partial<Omit<RecentlyViewedItem, 'viewedAt'>> = {}) {
  return {
    id: 1,
    name: '테스트 상품',
    price: 10000,
    imageUrl: 'https://cdn.posselect.com/1.jpg',
    href: '/products/1',
    ...overrides,
  };
}

describe('recentlyViewed', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.cookie = `${RECENTLY_VIEWED_COOKIE_NAME}=; path=/; max-age=0`;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts empty', () => {
    expect(getRecentlyViewed()).toEqual([]);
  });

  it('adds an item and makes it retrievable', () => {
    addRecentlyViewed(makeItem({ id: 1, name: '상품 A' }));

    const items = getRecentlyViewed();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 1, name: '상품 A' });
    expect(typeof items[0].viewedAt).toBe('number');
  });

  it('prepends newly viewed items (most recent first)', () => {
    addRecentlyViewed(makeItem({ id: 1, name: '상품 A' }));
    addRecentlyViewed(makeItem({ id: 2, name: '상품 B' }));

    const items = getRecentlyViewed();
    expect(items.map((item) => item.id)).toEqual([2, 1]);
  });

  it('de-dupes by id, moving the re-viewed item back to the front', () => {
    addRecentlyViewed(makeItem({ id: 1, name: '상품 A' }));
    addRecentlyViewed(makeItem({ id: 2, name: '상품 B' }));
    addRecentlyViewed(makeItem({ id: 1, name: '상품 A (재조회)' }));

    const items = getRecentlyViewed();
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ id: 1, name: '상품 A (재조회)' });
    expect(items[1]).toMatchObject({ id: 2 });
  });

  it('caps the list at 20 items, dropping the oldest', () => {
    for (let id = 1; id <= 21; id += 1) {
      addRecentlyViewed(makeItem({ id, name: `상품 ${id}` }));
    }

    const items = getRecentlyViewed();
    expect(items).toHaveLength(20);
    // Most recently added (id 21) is first; the oldest (id 1) was evicted.
    expect(items[0].id).toBe(21);
    expect(items.map((item) => item.id)).not.toContain(1);
  });

  it('clears all items', () => {
    addRecentlyViewed(makeItem({ id: 1 }));
    addRecentlyViewed(makeItem({ id: 2 }));

    clearRecentlyViewed();

    expect(getRecentlyViewed()).toEqual([]);
  });

  it('persists to localStorage under the documented key', () => {
    addRecentlyViewed(makeItem({ id: 1 }));

    const raw = window.localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw as string);
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed).toHaveLength(1);
  });

  it('dispatches a same-tab change event on write so mounted headers can react', () => {
    const handler = vi.fn();
    window.addEventListener(RECENTLY_VIEWED_CHANGE_EVENT, handler);

    addRecentlyViewed(makeItem({ id: 1 }));

    expect(handler).toHaveBeenCalledTimes(1);

    clearRecentlyViewed();

    expect(handler).toHaveBeenCalledTimes(2);

    window.removeEventListener(RECENTLY_VIEWED_CHANGE_EVENT, handler);
  });

  it('treats corrupted JSON in storage as an empty list instead of throwing', () => {
    window.localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, '{not valid json');

    expect(() => getRecentlyViewed()).not.toThrow();
    expect(getRecentlyViewed()).toEqual([]);
  });

  it('treats a non-array JSON value in storage as an empty list', () => {
    window.localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify({ not: 'an array' }));

    expect(getRecentlyViewed()).toEqual([]);
  });

  describe('cross-subdomain cookie mirror (store.front#37)', () => {
    function cookieValue(): string | undefined {
      return document.cookie
        .split('; ')
        .find((part) => part.startsWith(`${RECENTLY_VIEWED_COOKIE_NAME}=`))
        ?.slice(RECENTLY_VIEWED_COOKIE_NAME.length + 1);
    }

    it('mirrors product ids (most recent first) into a cookie on add', () => {
      addRecentlyViewed(makeItem({ id: 7 }));
      addRecentlyViewed(makeItem({ id: 3 }));

      expect(cookieValue()).toBe('3.7');
    });

    it('removes the cookie on clear', () => {
      addRecentlyViewed(makeItem({ id: 7 }));
      clearRecentlyViewed();

      expect(cookieValue()).toBeUndefined();
    });

    it('drops non-integer ids rather than writing them into the cookie', () => {
      window.localStorage.setItem(
        RECENTLY_VIEWED_STORAGE_KEY,
        JSON.stringify([{ id: 'x;y' }, { id: 5 }, { id: 2.5 }]),
      );

      syncRecentlyViewedCookie();

      expect(cookieValue()).toBe('5');
    });

    it('syncs existing localStorage history into the cookie (history recorded before the mirror existed)', () => {
      window.localStorage.setItem(
        RECENTLY_VIEWED_STORAGE_KEY,
        JSON.stringify([makeItem({ id: 9 }), makeItem({ id: 4 })]),
      );

      syncRecentlyViewedCookie();

      expect(cookieValue()).toBe('9.4');
    });

    it('scopes the cookie to .posselect.com only on posselect hosts', () => {
      expect(recentlyViewedCookieDomain('product.posselect.com')).toBe('.posselect.com');
      expect(recentlyViewedCookieDomain('posselect.com')).toBe('.posselect.com');
      expect(recentlyViewedCookieDomain('localhost')).toBeUndefined();
      expect(recentlyViewedCookieDomain('evilposselect.com')).toBeUndefined();
    });

    it('parses valid deduplicated positive integer IDs from posselect_rv cookie', () => {
      expect(parseRecentlyViewedCookie(`foo=bar; ${RECENTLY_VIEWED_COOKIE_NAME}=7.3.7.abc.0.-1.12`)).toEqual([7, 3, 12]);
      expect(parseRecentlyViewedCookie('')).toEqual([]);
    });

    it('clears the cookie via clearRecentlyViewedCookie', () => {
      document.cookie = `${RECENTLY_VIEWED_COOKIE_NAME}=11.22; path=/; max-age=3600`;
      clearRecentlyViewedCookie();
      expect(cookieValue()).toBeUndefined();
    });

    it('hydrates from /api/products/summaries preserving cookie order', async () => {
      const fetchMock = vi.fn(async () => ({
        ok: true,
        json: async () => [
          { id: 2, name: '상품 2', price: 2000, thumbnailUrl: 'https://img/2.jpg' },
          { id: 1, name: '상품 1', price: 1000, thumbnailUrl: null },
        ],
      })) as unknown as typeof fetch;
      vi.stubGlobal('fetch', fetchMock);

      const result = await hydrateRecentlyViewedByIds('https://product.posselect.com', [1, 2]);
      expect(fetchMock).toHaveBeenCalledWith('https://product.posselect.com/api/products/summaries?ids=1,2');
      expect(result.map((i) => i.id)).toEqual([1, 2]);
      expect(result[0]).toMatchObject({ name: '상품 1', price: 1000, imageUrl: null, href: 'https://product.posselect.com/products/1' });
      expect(result[1]).toMatchObject({ name: '상품 2', price: 2000, imageUrl: 'https://img/2.jpg', href: 'https://product.posselect.com/products/2' });
      vi.unstubAllGlobals();
    });

    it('falls back to per-ID /api/products/{id} when batch summaries returns 404', async () => {
      const fetchMock = vi.fn(async (url: string) => {
        if (url.includes('/summaries')) return { ok: false, status: 404 };
        if (url.endsWith('/api/products/9')) {
          return {
            ok: true,
            json: async () => ({ id: 9, name: '상품 9', price: 9000, images: [{ imageUrl: 'https://img/9.jpg' }] }),
          };
        }
        return { ok: false, status: 404 };
      }) as unknown as typeof fetch;
      vi.stubGlobal('fetch', fetchMock);

      const result = await hydrateRecentlyViewedByIds('https://product.posselect.com', [9, 8]);
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 9,
        name: '상품 9',
        price: 9000,
        imageUrl: 'https://img/9.jpg',
        href: 'https://product.posselect.com/products/9',
      });
      vi.unstubAllGlobals();
    });
  });
});
