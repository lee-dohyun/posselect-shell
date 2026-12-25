// 최근 본 상품: 서버 저장 없이 클라이언트 localStorage에만 기록한다(posselect-shell#80 1단계
// 범위 — 로그인 사용자용 서버 저장은 선택 사항으로 별도 이슈로 남겨둠).
//
// 알려진 한계: localStorage는 origin 단위로 격리되므로, product.posselect.com에서 기록한
// 항목은 customer.posselect.com/home.posselect.com 등 다른 origin에 마운트된 Header에서는
// 보이지 않는다. 상품 상세 페이지가 실제로 서비스되는 origin(product.posselect.com)에서는
// 정상 동작하므로 1단계로는 충분하다고 판단.
//
// 위 한계는 store.front#37 에서 보완했다: 상품 ID 목록만 `.posselect.com` 쿠키
// (RECENTLY_VIEWED_COOKIE_NAME)에도 같이 적어, 다른 서브도메인(www/home)의 서버가 쿠키를 읽고
// 상품 정보는 product-api 에서 새로 조회해 그린다. 이름·가격·이미지를 쿠키에 넣지 않는 이유는
// 크기(쿠키는 모든 *.posselect.com 요청에 실린다)와 신선도(가격이 바뀌면 낡은 값이 보인다) 때문이다.
// 원본은 여전히 localStorage 다 — 쿠키는 ID 미러일 뿐이다.
export interface RecentlyViewedItem {
  id: number;
  name: string;
  price: number;
  imageUrl: string | null;
  href: string;
  viewedAt: number;
}

export const RECENTLY_VIEWED_STORAGE_KEY = 'posselect:recently-viewed';
// localStorage의 'storage' 이벤트는 변경을 발생시킨 탭 자신에게는 발화하지 않는다(다른 탭에만
// 전파되는 브라우저 표준 동작) — 상품 상세 페이지가 자기 페이지 상단의 Header에 방금 본 상품을
// 즉시 반영하려면 같은 탭 안에서도 감지 가능한 커스텀 이벤트가 따로 필요하다.
export const RECENTLY_VIEWED_CHANGE_EVENT = 'posselect:recently-viewed-change';
const MAX_ITEMS = 20;

export const RECENTLY_VIEWED_COOKIE_NAME = 'posselect_rv';
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/**
 * posselect 호스트에서만 `.posselect.com` 으로 넓힌다. 그 밖(localhost 등)은 호스트 전용 쿠키.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function recentlyViewedCookieDomain(hostname: string): string | undefined {
  return hostname === 'posselect.com' || hostname.endsWith('.posselect.com') ? '.posselect.com' : undefined;
}

function cookieAttributes(): string[] {
  const domain = recentlyViewedCookieDomain(window.location.hostname);
  return [
    'path=/',
    domain ? `domain=${domain}` : null,
    'SameSite=Lax',
    window.location.protocol === 'https:' ? 'Secure' : null,
  ].filter((part): part is string => Boolean(part));
}

function writeCookie(items: ReadonlyArray<{ id: unknown }>): void {
  if (typeof document === 'undefined') return;
  // 쿠키 값에 쓸 수 있는 문자만 남긴다 — 정수 ID 만 통과시켜 ';' 등으로 다른 속성을 끼워 넣지 못하게.
  const ids = items
    .map((item) => item.id)
    .filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    .slice(0, MAX_ITEMS);
  const value = ids.join('.');
  const maxAge = value ? COOKIE_MAX_AGE_SECONDS : 0;
  try {
    document.cookie = [`${RECENTLY_VIEWED_COOKIE_NAME}=${value}`, `max-age=${maxAge}`, ...cookieAttributes()].join('; ');
  } catch {
    // 쿠키 차단 환경 — 부가 기능이라 무시한다.
  }
}

/**
 * `.posselect.com` 공유 쿠키(`posselect_rv`)에서 최근 본 상품 ID 목록을 파싱한다.
 *
 * `localStorage` 는 origin 단위 격리라 다른 서브도메인(`www`/`customer`)에서는 비어 있을 수 있다.
 * 이때 쿠키에 미러된 정수 ID 목록을 읽어 서버에서 최신 상품 정보를 하이드레이트하기 위해 사용한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function parseRecentlyViewedCookie(cookieString?: string): number[] {
  const source = cookieString ?? (typeof document !== 'undefined' ? document.cookie : '');
  if (!source) return [];
  const raw = source
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${RECENTLY_VIEWED_COOKIE_NAME}=`))
    ?.slice(RECENTLY_VIEWED_COOKIE_NAME.length + 1);
  if (!raw) return [];
  const seen = new Set<number>();
  const ids: number[] = [];
  for (const token of raw.split('.')) {
    if (!/^\d+$/.test(token)) continue;
    const id = Number(token);
    if (!Number.isSafeInteger(id) || id <= 0 || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    if (ids.length >= MAX_ITEMS) break;
  }
  return ids;
}

/**
 * 크로스 서브도메인 최근 본 상품 쿠키(`posselect_rv`)를 즉시 만료시켜 삭제한다.
 *
 * `*.posselect.com` 호스트에서는 `domain=.posselect.com` 을 명시해야 다른 서브도메인에서
 * 기록된 쿠키가 브라우저에서 실제로 제거된다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function clearRecentlyViewedCookie(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  try {
    document.cookie = [`${RECENTLY_VIEWED_COOKIE_NAME}=`, 'max-age=0', ...cookieAttributes()].join('; ');
  } catch {
    // 쿠키 차단 환경 — 부가 기능이라 무시한다.
  }
}

interface ProductApiRecord {
  id?: unknown;
  name?: unknown;
  price?: unknown;
  thumbnailUrl?: unknown;
  images?: Array<{ imageUrl?: unknown }>;
}

function toRecentlyViewedItem(raw: ProductApiRecord, categoriesApiBase: string, viewedAt: number): RecentlyViewedItem | null {
  if (typeof raw.id !== 'number' || !Number.isSafeInteger(raw.id) || raw.id <= 0) return null;
  if (typeof raw.name !== 'string' || raw.name.trim() === '') return null;
  const numericPrice = typeof raw.price === 'number' ? raw.price : Number(raw.price);
  const price = Number.isFinite(numericPrice) ? numericPrice : 0;
  const imageFromThumb = typeof raw.thumbnailUrl === 'string' && raw.thumbnailUrl ? raw.thumbnailUrl : null;
  const imageFromList =
    Array.isArray(raw.images) && typeof raw.images[0]?.imageUrl === 'string' && raw.images[0].imageUrl
      ? raw.images[0].imageUrl
      : null;
  const base = categoriesApiBase.replace(/\/+$/, '');
  return {
    id: raw.id,
    name: raw.name,
    price,
    imageUrl: imageFromThumb ?? imageFromList,
    href: `${base}/products/${raw.id}`,
    viewedAt,
  };
}

/**
 * 쿠키에 저장된 상품 ID 목록으로 최신 상품 요약을 일괄 조회한다.
 *
 * 롤아웃 과도기에 배치 엔드포인트(`/api/products/summaries`)가 아직 배포되지 않았거나 404/오류를
 * 반환하더라도 다른 서브도메인에서 최근 본 상품이 비어 보이지 않도록 단건 `/api/products/{id}`
 * 조회로 우아하게 폴백한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export async function hydrateRecentlyViewedByIds(
  categoriesApiBase: string,
  ids: ReadonlyArray<number>,
): Promise<RecentlyViewedItem[]> {
  const validIds = ids.filter((id) => Number.isSafeInteger(id) && id > 0).slice(0, MAX_ITEMS);
  if (validIds.length === 0) return [];
  const base = categoriesApiBase.replace(/\/+$/, '');
  const now = Date.now();

  try {
    const res = await fetch(`${base}/api/products/summaries?ids=${validIds.join(',')}`);
    if (res.ok) {
      const data: unknown = await res.json();
      if (Array.isArray(data)) {
        const byId = new Map<number, RecentlyViewedItem>();
        for (const row of data as ProductApiRecord[]) {
          const item = toRecentlyViewedItem(row, base, now);
          if (item) byId.set(item.id, item);
        }
        return validIds.map((id) => byId.get(id)).filter((item): item is RecentlyViewedItem => Boolean(item));
      }
    }
  } catch {
    // 배치 조회 실패 시 아래 단건 폴백으로 계속 진행한다.
  }

  const settled = await Promise.allSettled(
    validIds.map(async (id) => {
      const res = await fetch(`${base}/api/products/${id}`);
      if (!res.ok) return null;
      const row = (await res.json()) as ProductApiRecord;
      return toRecentlyViewedItem(row, base, now);
    }),
  );

  return settled
    .map((result) => (result.status === 'fulfilled' ? result.value : null))
    .filter((item): item is RecentlyViewedItem => Boolean(item));
}

function readAll(): RecentlyViewedItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // 시크릿 모드 저장 공간 초과, 손상된 JSON 등 — 최근 본 상품은 부가 기능이므로 조용히 빈
    // 목록으로 취급하고 페이지 나머지 동작에는 영향을 주지 않는다.
    return [];
  }
}

function writeAll(items: RecentlyViewedItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(items));
  } catch {
    return;
  }
  writeCookie(items);
  window.dispatchEvent(new CustomEvent(RECENTLY_VIEWED_CHANGE_EVENT));
}

export function getRecentlyViewed(): RecentlyViewedItem[] {
  return readAll();
}

export function addRecentlyViewed(item: Omit<RecentlyViewedItem, 'viewedAt'>): void {
  const deduped = readAll().filter((existing) => existing.id !== item.id);
  const next = [{ ...item, viewedAt: Date.now() }, ...deduped].slice(0, MAX_ITEMS);
  writeAll(next);
}

/**
 * localStorage 기록을 쿠키로 옮겨 적는다. 셸이 뜰 때 한 번 부른다 — 쿠키 미러가 생기기 전에
 * 쌓인 기록도 다음 상품 조회를 기다리지 않고 다른 서브도메인에서 보이게 하기 위해서다.
 */
export function syncRecentlyViewedCookie(): void {
  if (typeof window === 'undefined') return;
  const items = readAll();
  if (items.length === 0) return;
  writeCookie(items);
}

/**
 * 최근 본 상품 기록(localStorage + `.posselect.com` 쿠키)을 모두 삭제한다.
 *
 * `localStorage` 쓰기가 실패하는 환경에서도 크로스 서브도메인 쿠키는 확실히 만료시킨다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function clearRecentlyViewed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify([]));
  } catch {
    // 저장소 차단 환경이어도 아래 쿠키 삭제는 계속 진행한다.
  }
  clearRecentlyViewedCookie();
  window.dispatchEvent(new CustomEvent(RECENTLY_VIEWED_CHANGE_EVENT));
}
