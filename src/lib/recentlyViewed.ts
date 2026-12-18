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

/** posselect 호스트에서만 `.posselect.com` 으로 넓힌다. 그 밖(localhost 등)은 호스트 전용 쿠키. */
export function recentlyViewedCookieDomain(hostname: string): string | undefined {
  return hostname === 'posselect.com' || hostname.endsWith('.posselect.com') ? '.posselect.com' : undefined;
}

function writeCookie(items: ReadonlyArray<{ id: unknown }>): void {
  if (typeof document === 'undefined') return;
  // 쿠키 값에 쓸 수 있는 문자만 남긴다 — 정수 ID 만 통과시켜 ';' 등으로 다른 속성을 끼워 넣지 못하게.
  const ids = items
    .map((item) => item.id)
    .filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    .slice(0, MAX_ITEMS);
  const domain = recentlyViewedCookieDomain(window.location.hostname);
  const attrs = [
    'path=/',
    domain ? `domain=${domain}` : null,
    'SameSite=Lax',
    window.location.protocol === 'https:' ? 'Secure' : null,
  ].filter(Boolean);
  const value = ids.join('.');
  const maxAge = value ? COOKIE_MAX_AGE_SECONDS : 0;
  try {
    document.cookie = [`${RECENTLY_VIEWED_COOKIE_NAME}=${value}`, `max-age=${maxAge}`, ...attrs].join('; ');
  } catch {
    // 쿠키 차단 환경 — 부가 기능이라 무시한다.
  }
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

export function clearRecentlyViewed(): void {
  writeAll([]);
}
