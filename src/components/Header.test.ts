import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Header } from './Header';
import { LOGIN_ENDED_EVENT } from '../lib/loginSession';
import { RECENTLY_VIEWED_COOKIE_NAME, RECENTLY_VIEWED_STORAGE_KEY } from '../lib/recentlyViewed';
import { SHELL_CSS } from '../styles';

declare const jsdom: { reconfigure(options: { url: string }): void };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const BASE_PROPS = {
  searchHref: 'https://product.posselect.com',
  categoriesApiBase: 'https://product.posselect.com',
  authApiBase: 'https://customer.posselect.com',
  cartApiBase: 'https://product.posselect.com',
};

async function flushPromises() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('Header interactive UX (posselect-shell#180)', () => {
  let host: HTMLElement;
  let shadow: ShadowRoot;
  let root: Root;

  beforeEach(() => {
    window.localStorage.clear();
    document.cookie = `${RECENTLY_VIEWED_COOKIE_NAME}=; path=/; max-age=0`;
    delete window.posselect;
    host = document.body.appendChild(document.createElement('div'));
    shadow = host.attachShadow({ mode: 'open' });
    root = createRoot(shadow.appendChild(document.createElement('div')));
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    delete window.posselect;
  });

  it('보던 중에 로그인이 끝나면 비회원 표시로 바꾸고 다시 로그인할 링크를 보여 준다(gateway#445)', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/api/auth/me')) return { ok: true, json: async () => ({ email: 'user@example.com' }) };
      return { ok: true, json: async () => [] };
    }));
    act(() => root.render(createElement(Header, BASE_PROPS)));
    await flushPromises();
    expect(shadow.querySelector('[role=status]')).toBeNull();

    act(() => { window.dispatchEvent(new Event(LOGIN_ENDED_EVENT)); });

    expect(shadow.textContent).not.toContain('로그아웃');
    const notice = shadow.querySelector('[role=status]');
    expect(notice?.textContent).toContain('로그인이 해제되었습니다.');
    expect(notice?.querySelector('a')?.href).toContain('https://customer.posselect.com/login?redirect_uri=');
  });

  it('이메일만 있는 로그인 사용자도 로그아웃 UI 와 주문조회 마이페이지 링크를 표시한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/api/categories')) return { ok: true, json: async () => [] };
      if (url.includes('/api/auth/me')) return { ok: true, json: async () => ({ email: 'user@example.com' }) };
      if (url.includes('/api/cart')) return { ok: true, json: async () => ({ items: [{ quantity: 105 }] }) };
      if (url.includes('/unread-count')) return { ok: true, json: async () => ({ unreadCount: 0 }) };
      return { ok: false, status: 404 };
    }));

    act(() => root.render(createElement(Header, BASE_PROPS)));
    await flushPromises();

    expect(shadow.textContent).toContain('user@example.com님');
    expect(shadow.textContent).toContain('로그아웃');
    const orderLink = Array.from(shadow.querySelectorAll('a')).find((a) => a.textContent === '주문조회');
    expect(orderLink?.getAttribute('href')).toBe('https://customer.posselect.com/mypage');
    expect(shadow.querySelector('a[aria-label="찜"]')?.getAttribute('href')).toBe('https://customer.posselect.com/mypage#wishlist');
    const cartLink = Array.from(shadow.querySelectorAll('a')).find((a) => a.getAttribute('href')?.endsWith('/cart'));
    expect(cartLink?.querySelector('.site-header-action-badge')?.textContent).toBe('99+');
  });

  it('카테고리 조회 실패 시 무한 로딩 대신 오류 문구를 표시한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/api/categories')) return { ok: false, status: 500 };
      if (url.includes('/api/auth/me')) return { ok: false, status: 401 };
      if (url.includes('/api/cart')) return { ok: true, json: async () => ({ items: [] }) };
      return { ok: false, status: 404 };
    }));

    act(() => root.render(createElement(Header, BASE_PROPS)));
    await flushPromises();

    const toggle = shadow.querySelector<HTMLButtonElement>('.site-header-category-toggle');
    act(() => toggle?.click());

    expect(shadow.textContent).toContain('카테고리를 불러오지 못했습니다');
    expect(shadow.textContent).not.toContain('카테고리를 불러오는 중입니다');
  });

  it('posselect:cart-change 와 window.posselect.cart.refresh 로 장바구니 배지를 실시간 갱신한다', async () => {
    let cartQty = 1;
    const rvApi = { add: vi.fn(), get: vi.fn(() => []), clear: vi.fn() };
    window.posselect = { recentlyViewed: rvApi };

    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/api/categories')) return { ok: true, json: async () => [] };
      if (url.includes('/api/auth/me')) return { ok: false, status: 401 };
      if (url.includes('/api/cart')) return { ok: true, json: async () => ({ items: [{ quantity: cartQty }] }) };
      return { ok: false, status: 404 };
    }));

    act(() => root.render(createElement(Header, BASE_PROPS)));
    await flushPromises();

    const getBadge = () =>
      Array.from(shadow.querySelectorAll('a'))
        .find((a) => a.getAttribute('href')?.endsWith('/cart'))
        ?.querySelector('.site-header-action-badge')?.textContent;

    expect(getBadge()).toBe('1');
    expect(window.posselect?.recentlyViewed).toBe(rvApi);

    cartQty = 4;
    act(() => {
      window.dispatchEvent(new Event('posselect:cart-change'));
    });
    await flushPromises();
    expect(getBadge()).toBe('4');

    cartQty = 7;
    await act(async () => {
      await window.posselect?.cart?.refresh();
    });
    await flushPromises();
    expect(getBadge()).toBe('7');
  });

  it('localStorage 가 비어 있을 때 posselect_rv 쿠키로 최근 본 상품을 하이드레이트하고 전체 삭제 시 쿠키를 지운다', async () => {
    document.cookie = `${RECENTLY_VIEWED_COOKIE_NAME}=42; path=/; max-age=3600`;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/api/categories')) return { ok: true, json: async () => [] };
      if (url.includes('/api/auth/me')) return { ok: false, status: 401 };
      if (url.includes('/api/cart')) return { ok: true, json: async () => ({ items: [] }) };
      if (url.includes('/api/products/summaries?ids=42')) {
        return {
          ok: true,
          json: async () => [{ id: 42, name: '크로스 도메인 상품', price: 32000, thumbnailUrl: null }],
        };
      }
      return { ok: false, status: 404 };
    }));

    act(() => root.render(createElement(Header, BASE_PROPS)));
    await flushPromises();

    const recentBtn = Array.from(shadow.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('최근 본 상품'),
    );
    act(() => recentBtn?.click());
    await flushPromises();

    expect(shadow.textContent).toContain('크로스 도메인 상품');

    const clearBtn = Array.from(shadow.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === '전체 삭제');
    act(() => clearBtn?.click());

    expect(document.cookie).not.toContain(`${RECENTLY_VIEWED_COOKIE_NAME}=42`);
    expect(window.localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY)).toBe('[]');
  });

  it('알림함 조회 실패 시 재시도 UI 를 표시하고, 한글 유형 배지·안 읽음 필터·중복 클릭 방지가 동작한다', async () => {
    let inboxCall = 0;
    let markAllCall = 0;
    let resolveMarkAll!: (val: { ok: boolean }) => void;

    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/api/categories')) return { ok: true, json: async () => [] };
      if (url.includes('/api/auth/me')) return { ok: true, json: async () => ({ name: '홍길동' }) };
      if (url.includes('/api/cart')) return { ok: true, json: async () => ({ items: [] }) };
      if (url.includes('/unread-count')) return { ok: true, json: async () => ({ unreadCount: 1 }) };
      if (url.includes('/read-all')) {
        markAllCall += 1;
        return new Promise((resolve) => {
          resolveMarkAll = resolve;
        });
      }
      if (url.includes('/api/auth/notifications?size=20')) {
        inboxCall += 1;
        if (inboxCall === 1) return { ok: false, status: 500 };
        return {
          ok: true,
          json: async () => ({
            unreadCount: 1,
            items: [
              { id: '1', type: 'ORDER_PAID', title: '결제 완료 안내', body: null, linkUrl: null, read: false, createdAt: '2026-12-25T10:00:00Z' },
              { id: '2', type: 'ORDER_SHIPPED', title: '이미 읽은 배송 안내', body: null, linkUrl: null, read: true, createdAt: '2026-12-24T10:00:00Z' },
              { id: '3', type: 'RESTOCK_ALERT', title: '재입고 안내', body: null, linkUrl: null, read: false, createdAt: '2026-12-25T11:00:00Z' },
              { id: '4', type: 'PRODUCT_QUESTION_ANSWERED', title: 'Q&A 답변 안내', body: null, linkUrl: null, read: false, createdAt: '2026-12-25T11:30:00Z' },
            ],
          }),
        };
      }
      return { ok: false, status: 404 };
    }));

    act(() => root.render(createElement(Header, BASE_PROPS)));
    await flushPromises();

    const notifyBtn = Array.from(shadow.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.querySelector('.label')?.textContent === '알림',
    );
    act(() => notifyBtn?.click());
    await flushPromises();

    expect(shadow.textContent).toContain('알림을 불러오지 못했습니다');
    expect(shadow.textContent).not.toContain('새 알림이 없습니다');

    const retryBtn = Array.from(shadow.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === '다시 시도');
    act(() => retryBtn?.click());
    await flushPromises();

    expect(shadow.textContent).toContain('결제완료');
    expect(shadow.textContent).toContain('배송시작');
    expect(shadow.textContent).toContain('재입고 알림');
    expect(shadow.textContent).toContain('상품 Q&A 답변');

    const footerLink = shadow.querySelector<HTMLAnchorElement>('.site-header-notify-footer a');
    expect(footerLink).not.toBeNull();
    expect(footerLink?.textContent).toBe('전체 알림 보기');
    expect(footerLink?.getAttribute('href')).toBe('https://customer.posselect.com/mypage/notifications');

    const filterCheckbox = shadow.querySelector<HTMLInputElement>('.site-header-notify-filter input[type="checkbox"]');
    act(() => filterCheckbox?.click());
    expect(shadow.textContent).toContain('결제 완료 안내');
    expect(shadow.textContent).not.toContain('이미 읽은 배송 안내');

    const markAllBtn = Array.from(shadow.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === '모두 읽음');
    act(() => {
      markAllBtn?.click();
      markAllBtn?.click();
    });
    expect(markAllCall).toBe(1);
    expect(markAllBtn?.disabled).toBe(true);

    await act(async () => {
      resolveMarkAll({ ok: true });
      await Promise.resolve();
    });
    await flushPromises();
  });

  it('검색바 지우기 버튼 및 250ms 디바운스 자동완성과 키보드 탐색이 동작한다', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/api/categories')) {
        return { ok: true, json: async () => [{ id: 1, name: '무선 기기', parentId: null }] };
      }
      if (url.includes('/api/auth/me')) return { ok: false, status: 401 };
      if (url.includes('/api/cart')) return { ok: true, json: async () => ({ items: [] }) };
      if (url.includes('/api/products?q=')) {
        return {
          ok: true,
          json: async () => [{ id: 77, name: '무선 마우스 프로', price: 45000, thumbnailUrl: null }],
        };
      }
      return { ok: false, status: 404 };
    });
    vi.stubGlobal('fetch', fetchMock);

    act(() => root.render(createElement(Header, BASE_PROPS)));
    await flushPromises();

    const input = shadow.querySelector<HTMLInputElement>('input[name="q"]');
    expect(input).not.toBeNull();
    act(() => {
      input?.focus();
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, '무선');
      input?.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(shadow.querySelector('.site-header-search-clear')).not.toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    await flushPromises();

    expect(shadow.textContent).toContain('무선 기기');
    expect(shadow.textContent).toContain('무선 마우스 프로');

    act(() => {
      input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    expect(input?.getAttribute('aria-activedescendant')).toBe('site-header-search-option-0');

    act(() => {
      input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(shadow.querySelector('.site-header-search-dropdown')).toBeNull();

    const clearBtn = shadow.querySelector<HTMLButtonElement>('.site-header-search-clear');
    act(() => clearBtn?.click());
    expect(input?.value).toBe('');
  });

  it('헤더 로그인 링크는 현재 화면을 redirect_uri 로 담고 /login·/signup 에서는 루프를 피한다(posselect-shell#175)', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/api/categories')) return { ok: true, json: async () => [] };
      if (url.includes('/api/auth/me')) return { ok: false, status: 401 };
      if (url.includes('/api/cart')) return { ok: true, json: async () => ({ items: [] }) };
      return { ok: false, status: 404 };
    }));

    const prevUrl = window.location.href;
    try {
      jsdom.reconfigure({ url: 'https://product.posselect.com/products/123?view=detail' });
      act(() => root.render(createElement(Header, BASE_PROPS)));
      await flushPromises();

      const getLoginHref = () =>
        Array.from(shadow.querySelectorAll('a')).find((a) => a.textContent === '로그인')?.getAttribute('href');

      expect(getLoginHref()).toBe(
        'https://customer.posselect.com/login?redirect_uri=https%3A%2F%2Fproduct.posselect.com%2Fproducts%2F123%3Fview%3Ddetail',
      );

      act(() => root.unmount());
      root = createRoot(shadow.appendChild(document.createElement('div')));
      jsdom.reconfigure({ url: 'https://customer.posselect.com/login' });
      act(() => root.render(createElement(Header, BASE_PROPS)));
      await flushPromises();

      expect(getLoginHref()).toBe('https://customer.posselect.com/login');

      act(() => root.unmount());
      root = createRoot(shadow.appendChild(document.createElement('div')));
      jsdom.reconfigure({ url: 'https://customer.posselect.com/signup' });
      act(() => root.render(createElement(Header, BASE_PROPS)));
      await flushPromises();

      expect(getLoginHref()).toBe('https://customer.posselect.com/login');
    } finally {
      jsdom.reconfigure({ url: prevUrl });
    }
  });

  it('알림·장바구니 배지는 아이콘 래퍼 안에 배치되고 모바일 터치 영역·줄바꿈 방어 규칙을 갖춘다(posselect-shell#177)', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/api/categories')) return { ok: true, json: async () => [] };
      if (url.includes('/api/auth/me')) return { ok: true, json: async () => ({ name: '홍길동' }) };
      if (url.includes('/api/cart')) return { ok: true, json: async () => ({ items: [{ quantity: 12 }] }) };
      if (url.includes('/unread-count')) return { ok: true, json: async () => ({ unreadCount: 12 }) };
      return { ok: false, status: 404 };
    }));

    act(() => root.render(createElement(Header, BASE_PROPS)));
    await flushPromises();

    const notifyBadge = Array.from(shadow.querySelectorAll('button'))
      .find((b) => b.querySelector('.label')?.textContent === '알림')
      ?.querySelector('.site-header-action-badge');
    const cartBadge = Array.from(shadow.querySelectorAll('a'))
      .find((a) => a.getAttribute('href')?.endsWith('/cart'))
      ?.querySelector('.site-header-action-badge');

    expect(notifyBadge?.parentElement?.className).toBe('site-header-action-icon');
    expect(notifyBadge?.textContent).toBe('12');
    expect(cartBadge?.parentElement?.className).toBe('site-header-action-icon');
    expect(cartBadge?.textContent).toBe('12');

    expect(SHELL_CSS).toContain('min-width: 48px; min-height: 48px;');
    expect(SHELL_CSS).toContain('white-space: nowrap; word-break: keep-all;');
    expect(SHELL_CSS).toContain('pointer-events: none;');
    expect(SHELL_CSS).toContain('min-height: 24px;');
  });
});
