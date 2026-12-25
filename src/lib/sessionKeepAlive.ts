/**
 * 공통 런타임 셸의 고객 세션 갱신(keep-alive) 유틸리티(gateway#445).
 *
 * 액세스 토큰 수명이 5분이므로 로그인 상태에서 3분 간격 및 탭 복귀 시 같은 오리진의
 * `POST /api/auth/refresh` 를 호출해 로그인 상태를 유지한다.
 * 여러 탭이 동시에 갱신 요청을 보내지 않도록 localStorage 타임스탬프로 조율하고,
 * 같은 탭 안에서는 단일 in-flight 프로미스로 요청을 병합한다.
 */

export const REFRESH_INTERVAL_MS = 180_000;
export const REFRESH_COOLDOWN_MS = 150_000;
export const REFRESHED_AT_STORAGE_KEY = 'posselect_auth_refreshed_at';

export type RefreshResult = 'ok' | 'unauthorized' | 'skipped' | 'error';

const CUSTOMER_PUBLIC_PATHS = [
  '/login',
  '/signup',
  '/find-id',
  '/find-password',
  '/reset-password',
  '/terms',
  '/privacy',
  '/verify',
  '/auth/error',
];

let inFlightRefresh: Promise<RefreshResult> | null = null;

function readRefreshedAt(): number {
  try {
    const raw = window.localStorage.getItem(REFRESHED_AT_STORAGE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function recordRefreshedAt(now: number = Date.now()): void {
  try {
    window.localStorage.setItem(REFRESHED_AT_STORAGE_KEY, String(now));
  } catch {
    // private mode 등 localStorage 사용 불가 환경은 무시
  }
}

export function clearRefreshedAt(): void {
  try {
    window.localStorage.removeItem(REFRESHED_AT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function shouldSkipRefresh(now: number = Date.now(), cooldownMs: number = REFRESH_COOLDOWN_MS): boolean {
  const last = readRefreshedAt();
  return last > 0 && now - last < cooldownMs;
}

export function isCustomerProtectedLocation(hostname: string, pathname: string): boolean {
  if (hostname !== 'customer.posselect.com') return false;
  return !CUSTOMER_PUBLIC_PATHS.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export async function refreshSession(options: { force?: boolean } = {}): Promise<RefreshResult> {
  if (!options.force && shouldSkipRefresh()) {
    return 'skipped';
  }
  if (inFlightRefresh) {
    return inFlightRefresh;
  }
  inFlightRefresh = (async (): Promise<RefreshResult> => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      });
      if (res.ok) {
        recordRefreshedAt();
        return 'ok';
      }
      if (res.status === 401) {
        return 'unauthorized';
      }
      return 'error';
    } catch {
      return 'error';
    } finally {
      inFlightRefresh = null;
    }
  })();
  return inFlightRefresh;
}

export function startSessionKeepAlive(options: { onExpired: () => void }): () => void {
  const attempt = async () => {
    if (document.visibilityState === 'hidden') return;
    const result = await refreshSession();
    if (result === 'unauthorized') {
      options.onExpired();
    }
  };

  const timer = window.setInterval(() => {
    void attempt();
  }, REFRESH_INTERVAL_MS);

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void attempt();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
