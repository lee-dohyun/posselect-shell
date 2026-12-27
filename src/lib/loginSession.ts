/**
 * 쇼핑하는 동안 로그인을 유지한다(gateway#445).
 *
 * <p>액세스 토큰은 5분이면 만료된다. 화면마다 갱신 코드를 두면 한 곳만 빠져도 그 요청이 조용히 비회원으로
 * 처리되므로, 세 쇼핑 호스트가 모두 하이드레이션 전에 읽는 이 번들에서 `window.fetch` 를 한 번 감싼다.
 * API 요청을 보내기 전에 토큰이 만료됐거나 곧 만료되면 먼저 갱신하고 보낸다.
 *
 * <p>토큰은 HttpOnly 라 여기서 읽을 수 없다. 대신 auth.api 가 같이 주는 표시용 쿠키 두 개를 본다.
 * - `LOGIN_SESSION`: 로그인한 브라우저다. 유지 기간(브라우저를 닫을 때까지 또는 14일)만큼 산다.
 * - `LOGIN_FRESH`: 액세스 토큰이 아직 유효하다. 토큰 만료 1분 전에 사라진다.
 *
 * <p>유지 기간은 마지막 사용부터 센다. 그래서 타이머로 갱신하지 않고, API 요청·클릭·키 입력·탭 복귀가 있을
 * 때만 갱신한다. 화면을 열어 두기만 하면 기간이 지나 로그인이 끝난다.
 */

const SHOP_HOSTS = ['www.posselect.com', 'product.posselect.com', 'customer.posselect.com'];
const CUSTOMER_HOST = 'customer.posselect.com';
/** customer 호스트에서 셸을 쓰는 화면 중 로그인 없이 여는 것. */
const CUSTOMER_PUBLIC_PATHS = ['/verify'];
/** 로그인·회원가입 화면 자체에서는 redirect_uri 로 자기 자신을 넘겨 생기는 루프를 막는다. */
const AUTH_ENTRY_PATHS = ['/login', '/signup'];
const REFRESH_PATH = '/api/auth/refresh';
const LOGOUT_PATH = '/api/auth/logout';
/** 갱신이 응답하지 않아도 상품 조회까지 멈추지 않게 한다. */
const REFRESH_TIMEOUT_MS = 5_000;
/** 갱신이 오류로 실패하면 이 시간 동안은 다시 시도하지 않고 요청을 그대로 보낸다. */
const RETRY_AFTER_ERROR_MS = 10_000;

export const LOGIN_ENDED_EVENT = 'posselect:login-ended';

let inFlight: Promise<void> | null = null;
let retryAt = 0;
let sawLogin = false;
let ended = false;

function hasCookie(name: string): boolean {
  return document.cookie.split('; ').includes(`${name}=1`);
}

/** 로그인한 브라우저인데 액세스 토큰이 만료됐거나 곧 만료된다. */
export function needsRefresh(): boolean {
  return hasCookie('LOGIN_SESSION') && !hasCookie('LOGIN_FRESH');
}

/** 이 화면을 보는 동안 로그인이 끝났는지. 헤더가 이벤트보다 늦게 붙어도 안내할 수 있게 남겨 둔다. */
export function isLoginEnded(): boolean {
  return ended;
}

export function loginUrl(): string {
  return `https://${CUSTOMER_HOST}/login?redirect_uri=${encodeURIComponent(window.location.href)}`;
}

/**
 * 헤더 「로그인」 링크와 비로그인 알림 버튼이 쓰는 로그인 주소를 반환한다.
 *
 * 상품 상세 등 일반 화면에서 로그인했을 때 보던 화면으로 돌아오게 `redirect_uri` 를 붙인다.
 * 다만 `/login`·`/signup` 화면에서는 자기 자신을 가리키는 리다이렉트 루프를 피하려고 기본 로그인 주소를 돌려준다.
 *
 * @author leedohyun
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/175}
 */
export function headerLoginUrl(): string {
  const loginBase = `https://${CUSTOMER_HOST}/login`;
  if (typeof window === 'undefined') return loginBase;
  const { hostname, pathname } = window.location;
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (hostname === CUSTOMER_HOST && AUTH_ENTRY_PATHS.includes(normalizedPath)) {
    return loginBase;
  }
  return loginUrl();
}

function endLogin(navigate: (url: string) => void): void {
  sawLogin = false;
  ended = true;
  window.dispatchEvent(new Event(LOGIN_ENDED_EVENT));
  const { hostname, pathname } = window.location;
  if (hostname === CUSTOMER_HOST && !CUSTOMER_PUBLIC_PATHS.includes(pathname)) {
    navigate(loginUrl());
  }
}

async function refresh(nativeFetch: typeof fetch, navigate: (url: string) => void): Promise<void> {
  try {
    const res = await nativeFetch(REFRESH_PATH, {
      method: 'POST',
      credentials: 'include',
      signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
    });
    if (res.status === 401) {
      endLogin(navigate);
    } else if (!res.ok) {
      retryAt = Date.now() + RETRY_AFTER_ERROR_MS;
    }
  } catch {
    retryAt = Date.now() + RETRY_AFTER_ERROR_MS;
  }
}

function shopApiPath(input: RequestInfo | URL): string | null {
  const raw = input instanceof Request ? input.url : String(input);
  const url = new URL(raw, window.location.href);
  return SHOP_HOSTS.includes(url.hostname) && url.pathname.startsWith('/api/') ? url.pathname : null;
}

/**
 * @param navigate 로그인 화면으로 보내는 함수. jsdom 이 주소 이동을 지원하지 않아 테스트에서 바꿔 넣는다.
 * @returns 되돌리는 함수(테스트용)
 */
export function installLoginSession(
  navigate: (url: string) => void = (url) => window.location.replace(url),
): () => void {
  if (!SHOP_HOSTS.includes(window.location.hostname)) return () => {};
  const originalFetch = window.fetch;
  const nativeFetch = originalFetch.bind(window);

  const ensureLogin = async (): Promise<void> => {
    if (hasCookie('LOGIN_SESSION')) {
      sawLogin = true;
      ended = false;
      if (!needsRefresh() || Date.now() < retryAt) return;
      inFlight ??= refresh(nativeFetch, navigate).finally(() => {
        inFlight = null;
      });
      await inFlight;
    } else if (sawLogin) {
      // 다른 탭에서 로그아웃했거나 유지 기간이 지나 쿠키가 사라졌다.
      endLogin(navigate);
    }
  };

  const wrappedFetch: typeof fetch = async (input, init) => {
    const path = shopApiPath(input);
    if (path === LOGOUT_PATH) {
      // 진행 중인 갱신의 응답이 로그아웃 뒤에 도착해 쿠키를 되살리지 않게 기다린다.
      await inFlight;
      sawLogin = false;
    } else if (path && path !== REFRESH_PATH) {
      await ensureLogin();
    }
    return nativeFetch(input, init);
  };
  window.fetch = wrappedFetch;

  const onUse = () => {
    if (document.visibilityState === 'visible') void ensureLogin();
  };
  const passiveCapture = { capture: true, passive: true };
  window.addEventListener('pointerdown', onUse, passiveCapture);
  window.addEventListener('keydown', onUse, passiveCapture);
  document.addEventListener('visibilitychange', onUse);

  return () => {
    if (window.fetch === wrappedFetch) window.fetch = originalFetch;
    window.removeEventListener('pointerdown', onUse, passiveCapture);
    window.removeEventListener('keydown', onUse, passiveCapture);
    document.removeEventListener('visibilitychange', onUse);
    inFlight = null;
    retryAt = 0;
    sawLogin = false;
    ended = false;
  };
}
