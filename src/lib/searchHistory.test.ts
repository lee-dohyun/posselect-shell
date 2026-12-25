import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_RECENT_SEARCHES,
  RECENT_SEARCHES_STORAGE_KEY,
  addRecentSearch,
  clearRecentSearches,
  fetchSearchSuggestions,
  getRecentSearches,
  matchCategories,
  removeRecentSearch,
} from './searchHistory';

describe('searchHistory', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('최근 검색어 추가·중복 제거·공백 무시·10건 상한을 지킨다', () => {
    expect(addRecentSearch('   ')).toEqual([]);
    addRecentSearch('무선 마우스');
    addRecentSearch('키보드');
    addRecentSearch(' 무선 마우스 ');
    expect(getRecentSearches()).toEqual(['무선 마우스', '키보드']);

    for (let i = 1; i <= 12; i += 1) {
      addRecentSearch(`검색어 ${i}`);
    }
    const items = getRecentSearches();
    expect(items).toHaveLength(MAX_RECENT_SEARCHES);
    expect(items[0]).toBe('검색어 12');
  });

  it('개별 삭제와 전체 삭제가 동작한다', () => {
    addRecentSearch('A');
    addRecentSearch('B');
    addRecentSearch('C');
    expect(removeRecentSearch('B')).toEqual(['C', 'A']);
    clearRecentSearches();
    expect(getRecentSearches()).toEqual([]);
  });

  it('손상된 localStorage JSON 을 빈 목록으로 안전하게 처리한다', () => {
    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, '{bad-json');
    expect(getRecentSearches()).toEqual([]);
  });

  it('카테고리 트리(1·2뎁스)에서 대소문자 무관 부분 일치를 반환한다', () => {
    const categories = [
      {
        id: 1,
        name: 'Electronics',
        href: '/?category=1',
        children: [{ id: 2, name: 'Laptop Stand', href: '/?category=2' }],
      },
      { id: 3, name: '생활용품', href: '/?category=3', children: [] },
    ];
    expect(matchCategories(categories, 'lap').map((c) => c.id)).toEqual([2]);
    expect(matchCategories(categories, '생활').map((c) => c.id)).toEqual([3]);
    expect(matchCategories(categories, '  ')).toEqual([]);
  });

  it('fetchSearchSuggestions 는 size=5 로 조회하고 오류 시 빈 배열을 반환한다', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => [
        { id: 10, name: '텀블러', price: 15000, thumbnailUrl: 'https://img/10.jpg' },
      ],
    })) as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);

    const items = await fetchSearchSuggestions('https://product.posselect.com', ' 텀블러 ');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://product.posselect.com/api/products?q=%ED%85%80%EB%B8%94%EB%9F%AC&size=5',
      { signal: undefined },
    );
    expect(items).toEqual([
      {
        id: 10,
        name: '텀블러',
        price: 15000,
        thumbnailUrl: 'https://img/10.jpg',
        href: 'https://product.posselect.com/products/10',
      },
    ]);

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('network');
    }));
    await expect(fetchSearchSuggestions('https://product.posselect.com', '텀블러')).resolves.toEqual([]);
  });
});
