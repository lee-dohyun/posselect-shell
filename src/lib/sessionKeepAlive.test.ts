import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REFRESH_COOLDOWN_MS,
  REFRESH_INTERVAL_MS,
  REFRESHED_AT_STORAGE_KEY,
  clearRefreshedAt,
  isCustomerProtectedLocation,
  recordRefreshedAt,
  refreshSession,
  shouldSkipRefresh,
  startSessionKeepAlive,
} from './sessionKeepAlive';

describe('sessionKeepAlive', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-24T05:00:00Z'));
    window.localStorage.clear();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('같은 탭의 동시 refreshSession 호출을 1건으로 병합하고 타임스탬프를 기록한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const [r1, r2] = await Promise.all([refreshSession(), refreshSession()]);

    expect(r1).toBe('ok');
    expect(r2).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    });
    expect(window.localStorage.getItem(REFRESHED_AT_STORAGE_KEY)).toBe(String(Date.now()));
  });

  it('다른 탭에서 150초 이내에 갱신했으면 중복 갱신을 건너뛴다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    recordRefreshedAt(Date.now() - (REFRESH_COOLDOWN_MS - 1_000));
    expect(shouldSkipRefresh()).toBe(true);
    expect(await refreshSession()).toBe('skipped');
    expect(fetchMock).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2_000);
    expect(shouldSkipRefresh()).toBe(false);
    expect(await refreshSession()).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('3분 간격과 visibilitychange 복귀 시 갱신하고 401 이면 onExpired 를 호출한다', async () => {
    const onExpired = vi.fn();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    const stop = startSessionKeepAlive({ onExpired });

    // 3분 경과: 첫 갱신 성공
    await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onExpired).not.toHaveBeenCalled();

    // 60초 경과(쿨다운 150초 미만): visibilitychange 로 호출하지 않음
    vi.advanceTimersByTime(60_000);
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 추가 90초 경과(총 150초, 다음 180초 interval 전): visibilitychange 로 2번째 호출 -> 401 -> onExpired
    vi.advanceTimersByTime(90_000);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(onExpired).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    stop();
  });

  it('clearRefreshedAt 는 저장된 타임스탬프를 제거한다', () => {
    recordRefreshedAt();
    clearRefreshedAt();
    expect(window.localStorage.getItem(REFRESHED_AT_STORAGE_KEY)).toBeNull();
  });

  it('customer.posselect.com 보호 경로를 정확히 판별한다', () => {
    expect(isCustomerProtectedLocation('customer.posselect.com', '/mypage')).toBe(true);
    expect(isCustomerProtectedLocation('customer.posselect.com', '/login')).toBe(false);
    expect(isCustomerProtectedLocation('customer.posselect.com', '/signup')).toBe(false);
    expect(isCustomerProtectedLocation('product.posselect.com', '/cart')).toBe(false);
  });
});
