// 헤더 내비게이션 활성 상태 및 검색 URL 파싱 순수 함수.
//
// `posselect-header` 는 서로 다른 4개 서브도메인(www/product/customer/admin)에 동시에 마운트되므로,
// origin 과 `?category=` 쿼리를 모두 비교해야 현재 페이지와 무관한 링크에 `aria-current="page"` 가
// 잘못 붙는 문제를 막을 수 있다.

function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

function parseUrl(raw: string, base?: string): URL | null {
  try {
    return base ? new URL(raw, base) : new URL(raw);
  } catch {
    return null;
  }
}

/**
 * 현재 URL 이 "전체카테고리" 링크의 origin/경로와 일치하고 `?category=` 필터가 없을 때 true 를 반환한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function isAllCategoriesActive(searchHref: string, currentHref: string): boolean {
  const current = parseUrl(currentHref);
  if (!current) return false;
  const target = parseUrl(searchHref, current.origin);
  if (!target) return false;
  return (
    current.origin === target.origin &&
    normalizePathname(current.pathname) === normalizePathname(target.pathname) &&
    !current.searchParams.get('category')
  );
}

/**
 * 현재 URL 의 origin/경로와 `?category=` 쿼리가 특정 카테고리 링크와 정확히 일치하는지 판정한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function isCategoryActive(categoryHref: string, currentHref: string): boolean {
  const current = parseUrl(currentHref);
  if (!current) return false;
  const target = parseUrl(categoryHref, current.origin);
  if (!target) return false;
  const targetCategory = target.searchParams.get('category');
  if (!targetCategory) return false;
  return (
    current.origin === target.origin &&
    normalizePathname(current.pathname) === normalizePathname(target.pathname) &&
    current.searchParams.get('category') === targetCategory
  );
}

/**
 * 현재 URL 의 `?q=` 검색어를 읽어 검색 입력창 초기값으로 돌려준다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function readInitialSearchQuery(currentHref?: string): string {
  const href = currentHref ?? (typeof window !== 'undefined' ? window.location.href : '');
  const parsed = parseUrl(href);
  return parsed?.searchParams.get('q') ?? '';
}

/**
 * 검색 제출 시 이동할 최종 URL 을 만든다.
 *
 * 빈/공백 검색어 제출 시 `?q=` 빈 쿼리를 남기지 않고 전체 목록 URL(`searchHref`)로 깔끔하게 이동한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function buildSearchUrl(searchHref: string, rawQuery: string): string {
  const trimmed = rawQuery.trim();
  if (!trimmed) return searchHref;
  const sep = searchHref.includes('?') ? '&' : '?';
  return `${searchHref}${sep}q=${encodeURIComponent(trimmed)}`;
}
