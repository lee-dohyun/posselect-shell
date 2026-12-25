// 헤더 검색바의 최근 검색어 저장소 및 자동완성 API/필터 유틸리티.
//
// 검색 히스토리는 서버 부하 없이 브라우저 localStorage 에만 보관한다(최대 10건, 중복 제거).
// 저장소 접근이 차단된 시크릿 모드나 손상된 JSON 상황에서도 헤더 전체가 깨지지 않도록 조용히 폴백한다.

export const RECENT_SEARCHES_STORAGE_KEY = 'posselect:recent-searches';
export const MAX_RECENT_SEARCHES = 10;
export const SEARCH_SUGGESTION_DEBOUNCE_MS = 250;
export const SEARCH_SUGGESTION_LIMIT = 5;

export interface SearchProductSuggestion {
  id: number;
  name: string;
  price: number;
  thumbnailUrl: string | null;
  href: string;
}

export interface SearchCategoryItem {
  id: number;
  name: string;
  href: string;
  children?: SearchCategoryItem[];
}

function writeRecentSearches(terms: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(terms));
  } catch {
    // 저장 공간 초과/차단 환경에서는 검색 이동을 막지 않기 위해 무시한다.
  }
}

/**
 * 저장된 최근 검색어 목록(최신순, 최대 10건)을 반환한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function getRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

/**
 * 검색어를 최근 검색어 최상단에 추가하고 중복 제거 및 최대 10건 상한을 유지한다.
 *
 * 공백만 입력된 검색어는 무의미한 기록으로 노이즈를 유발하므로 저장하지 않는다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function addRecentSearch(term: string): string[] {
  const trimmed = term.trim();
  const current = getRecentSearches();
  if (!trimmed) return current;
  const next = [trimmed, ...current.filter((item) => item !== trimmed)].slice(0, MAX_RECENT_SEARCHES);
  writeRecentSearches(next);
  return next;
}

/**
 * 최근 검색어에서 특정 항목 하나만 삭제하고 갱신된 목록을 반환한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function removeRecentSearch(term: string): string[] {
  const next = getRecentSearches().filter((item) => item !== term);
  writeRecentSearches(next);
  return next;
}

/**
 * 최근 검색어 전체를 삭제한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function clearRecentSearches(): void {
  writeRecentSearches([]);
}

/**
 * 이미 불러온 카테고리 트리(1·2뎁스)에서 검색어와 부분 일치하는 항목을 추출한다.
 *
 * 자동완성 드롭다운에서 별도 카테고리 검색 API 호출 없이 즉시 응답을 보여주기 위해 사용한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function matchCategories(
  categories: ReadonlyArray<SearchCategoryItem>,
  query: string,
  limit = SEARCH_SUGGESTION_LIMIT,
): { id: number; name: string; href: string }[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const flattened: { id: number; name: string; href: string }[] = [];
  for (const cat of categories) {
    flattened.push({ id: cat.id, name: cat.name, href: cat.href });
    if (cat.children) {
      for (const child of cat.children) {
        flattened.push({ id: child.id, name: child.name, href: child.href });
      }
    }
  }
  return flattened.filter((cat) => cat.name.toLowerCase().includes(needle)).slice(0, limit);
}

/**
 * 검색어에 대응하는 상위 상품 자동완성 목록(기본 5건)을 조회한다.
 *
 * 입력 도중 이전 요청이 늦게 도착해 드롭다운을 덮어쓰지 않도록 `AbortSignal` 을 그대로 전달한다.
 * 네트워크/서버 오류 시에도 헤더 검색 폼 제출 자체를 막지 않도록 빈 배열로 폴백한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export async function fetchSearchSuggestions(
  categoriesApiBase: string,
  query: string,
  signal?: AbortSignal,
): Promise<SearchProductSuggestion[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const base = categoriesApiBase.replace(/\/+$/, '');
  try {
    const res = await fetch(
      `${base}/api/products?q=${encodeURIComponent(trimmed)}&size=${SEARCH_SUGGESTION_LIMIT}`,
      { signal },
    );
    if (!res.ok) return [];
    const data: unknown = await res.json();
    if (!Array.isArray(data)) return [];
    const results: SearchProductSuggestion[] = [];
    for (const row of data as Array<{ id?: unknown; name?: unknown; price?: unknown; thumbnailUrl?: unknown }>) {
      if (typeof row.id !== 'number' || typeof row.name !== 'string') continue;
      const numericPrice = typeof row.price === 'number' ? row.price : Number(row.price);
      results.push({
        id: row.id,
        name: row.name,
        price: Number.isFinite(numericPrice) ? numericPrice : 0,
        thumbnailUrl: typeof row.thumbnailUrl === 'string' && row.thumbnailUrl ? row.thumbnailUrl : null,
        href: `${base}/products/${row.id}`,
      });
      if (results.length >= SEARCH_SUGGESTION_LIMIT) break;
    }
    return results;
  } catch {
    return [];
  }
}
