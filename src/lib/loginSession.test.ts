import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOGIN_ENDED_EVENT, headerLoginUrl, installLoginSession, isLoginEnded } from './loginSession';

// 5분을 기다리는 대신 LOGIN_FRESH 쿠키를 지워 "액세스 토큰이 만료된 브라우저"를 만든다. 실제 브라우저에서도
// 만료는 이 쿠키가 사라지는 것으로만 드러난다.
const setCookie = (name: string) => { document.cookie = `${name}=1; path=/`; };
const dropCookie = (name: string) => { document.cookie = `${name}=; path=/; max-age=0`; };

declare const jsdom: { reconfigure(options: { url: string }): void };

describe('로그인 유지(gateway#445)', () => {
  let refreshStatus: number;
  let calls: string[];
  let navigate: ReturnType<typeof vi.fn<(url: string) => void>>;
  let uninstall: () => void;

  const install = (url: string) => {
    uninstall();
    jsdom.reconfigure({ url });
    dropCookie('LOGIN_SESSION');
    dropCookie('LOGIN_FRESH');
    uninstall = installLoginSession(navigate);
  };
  const count = (path: string) => calls.filter((c) => c.endsWith(path)).length;

  beforeEach(() => {
    refreshStatus = 200;
    calls = [];
    navigate = vi.fn<(url: string) => void>();
    uninstall = () => {};
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (!url.endsWith('/api/auth/refresh')) return new Response('{}');
      await Promise.resolve();
      if (refreshStatus === 200) setCookie('LOGIN_FRESH');
      if (refreshStatus === 401) dropCookie('LOGIN_SESSION');
      return new Response(null, { status: refreshStatus });
    }));
    install('https://product.posselect.com/cart');
  });

  afterEach(() => {
    uninstall();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('만료된 상태에서 장바구니를 부르면 먼저 갱신하고 보낸다', async () => {
    setCookie('LOGIN_SESSION');

    await fetch('/api/cart');

    expect(calls).toEqual(['/api/auth/refresh', '/api/cart']);
  });

  it('다른 쇼핑 호스트의 API 를 절대 주소로 불러도 갱신한다', async () => {
    setCookie('LOGIN_SESSION');

    await fetch('https://customer.posselect.com/api/auth/me');

    expect(calls[0]).toBe('/api/auth/refresh');
  });

  it('토큰이 유효하거나 비로그인이면 갱신하지 않는다', async () => {
    await fetch('/api/cart');
    setCookie('LOGIN_SESSION');
    setCookie('LOGIN_FRESH');
    await fetch('/api/cart');

    expect(count('/api/auth/refresh')).toBe(0);
  });

  it('화면 여러 곳이 동시에 불러도 갱신은 한 번이고 모두 갱신 뒤에 나간다', async () => {
    setCookie('LOGIN_SESSION');

    await Promise.all([fetch('/api/cart'), fetch('/api/auth/addresses'), fetch('/api/auth/me/grade')]);

    expect(calls[0]).toBe('/api/auth/refresh');
    expect(calls).toHaveLength(4);
  });

  it('API 가 아니거나 다른 사이트로 가는 요청은 건드리지 않는다', async () => {
    setCookie('LOGIN_SESSION');

    await fetch('/products/1?_rsc=abc');
    await fetch('https://image.posselect.com/api/x');

    expect(count('/api/auth/refresh')).toBe(0);
  });

  it('클릭하면 갱신하지만, 화면을 열어 두기만 하면 갱신하지 않는다', async () => {
    vi.useFakeTimers();
    setCookie('LOGIN_SESSION');

    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(calls).toHaveLength(0);

    window.dispatchEvent(new Event('pointerdown'));
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toEqual(['/api/auth/refresh']);
  });

  it('유지 기간이 지났으면 상품 화면에서는 알리고 요청은 그대로 보낸다', async () => {
    const onEnded = vi.fn();
    window.addEventListener(LOGIN_ENDED_EVENT, onEnded, { once: true });
    refreshStatus = 401;
    setCookie('LOGIN_SESSION');

    await fetch('/api/cart');

    expect(onEnded).toHaveBeenCalledOnce();
    expect(isLoginEnded()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(count('/api/cart')).toBe(1);
  });

  it('회원 전용 화면에서는 보던 주소를 들고 로그인 화면으로 보낸다', async () => {
    install('https://customer.posselect.com/mypage?tab=orders');
    refreshStatus = 401;
    setCookie('LOGIN_SESSION');

    await fetch('/api/orders/mine');

    expect(navigate).toHaveBeenCalledExactlyOnceWith(
      'https://customer.posselect.com/login?redirect_uri=https%3A%2F%2Fcustomer.posselect.com%2Fmypage%3Ftab%3Dorders',
    );
  });

  it('다른 탭에서 로그아웃해 쿠키가 사라진 것도 다음 사용 때 알아챈다', async () => {
    install('https://customer.posselect.com/mypage');
    setCookie('LOGIN_SESSION');
    setCookie('LOGIN_FRESH');
    await fetch('/api/auth/me');

    dropCookie('LOGIN_SESSION');
    await fetch('/api/auth/me');

    expect(navigate).toHaveBeenCalledOnce();
    expect(count('/api/auth/refresh')).toBe(0);
  });

  it('로그아웃은 진행 중인 갱신이 끝난 뒤에 보내고, 끝났다고 알리지 않는다', async () => {
    setCookie('LOGIN_SESSION');

    await Promise.all([fetch('/api/cart'), fetch('/api/auth/logout')]);
    dropCookie('LOGIN_SESSION');
    await fetch('/api/cart');

    expect(calls[0]).toBe('/api/auth/refresh');
    expect(isLoginEnded()).toBe(false);
  });

  it('갱신이 서버 오류로 실패하면 로그인을 끝내지 않고, 잠시 뒤에 다시 시도한다', async () => {
    vi.useFakeTimers();
    refreshStatus = 503;
    setCookie('LOGIN_SESSION');

    await fetch('/api/cart');
    await fetch('/api/cart');
    expect(count('/api/auth/refresh')).toBe(1);
    expect(count('/api/cart')).toBe(2);
    expect(isLoginEnded()).toBe(false);

    vi.advanceTimersByTime(10_000);
    refreshStatus = 200;
    await fetch('/api/cart');
    expect(count('/api/auth/refresh')).toBe(2);
  });

  it('쇼핑 호스트가 아니면 설치하지 않는다', async () => {
    install('https://storybook.posselect.com/');
    setCookie('LOGIN_SESSION');

    await fetch('/api/cart');

    expect(count('/api/auth/refresh')).toBe(0);
  });

  describe('headerLoginUrl(posselect-shell#175)', () => {
    it('상품 상세 등 일반 화면에서는 현재 주소를 redirect_uri 로 붙인다', () => {
      jsdom.reconfigure({ url: 'https://product.posselect.com/products/42?tab=review' });

      expect(headerLoginUrl()).toBe(
        'https://customer.posselect.com/login?redirect_uri=https%3A%2F%2Fproduct.posselect.com%2Fproducts%2F42%3Ftab%3Dreview',
      );
    });

    it('로그인·회원가입 화면에서는 redirect_uri 루프를 피하려고 기본 로그인 주소를 돌려준다', () => {
      jsdom.reconfigure({ url: 'https://customer.posselect.com/login' });
      expect(headerLoginUrl()).toBe('https://customer.posselect.com/login');

      jsdom.reconfigure({ url: 'https://customer.posselect.com/login/' });
      expect(headerLoginUrl()).toBe('https://customer.posselect.com/login');

      jsdom.reconfigure({ url: 'https://customer.posselect.com/signup?redirect_uri=%2Fmypage' });
      expect(headerLoginUrl()).toBe('https://customer.posselect.com/login');
    });

    it('customer 호스트여도 /login·/signup 이 아닌 화면에서는 redirect_uri 를 붙인다', () => {
      jsdom.reconfigure({ url: 'https://customer.posselect.com/inquiries' });

      expect(headerLoginUrl()).toBe(
        'https://customer.posselect.com/login?redirect_uri=https%3A%2F%2Fcustomer.posselect.com%2Finquiries',
      );
    });
  });
});
