import React, { FormEvent, MouseEvent, useEffect, useState } from 'react';
import {
  getRecentlyViewed,
  clearRecentlyViewed,
  RECENTLY_VIEWED_STORAGE_KEY,
  RECENTLY_VIEWED_CHANGE_EVENT,
  type RecentlyViewedItem,
} from '../lib/recentlyViewed';
import {
  READ_BEFORE_NAVIGATE_TIMEOUT_MS,
  UNREAD_POLL_INTERVAL_MS,
  badgeLabel,
  fetchInbox,
  fetchUnreadCount,
  markAllRead,
  markRead,
  relativeTime,
  safeLink,
  settleWithin,
  type NotificationItem,
} from '../lib/notifications';
import {
  clearRefreshedAt,
  isCustomerProtectedLocation,
  refreshSession,
  startSessionKeepAlive,
} from '../lib/sessionKeepAlive';
import { useModalFocus } from '../lib/useModalFocus';

interface HeaderCategory {
  id: number;
  name: string;
  href: string;
  highlight?: boolean;
  children: HeaderCategory[];
}

interface HeaderProps {
  searchHref: string;
  categoriesApiBase: string;
  authApiBase: string;
  cartApiBase: string;
}

// 로고는 어느 호스트 앱(customer/product/admin/store.front)에 박혀있든 항상 쇼핑몰 대표 호스트로
// 보내야 하므로 호스트가 넘기는 속성이 아니라 상수로 고정한다 — 예전엔 product.front/store.front가
// 각자 home-href="/"를 넘겨서 로고를 누르면 자기 자신의 루트로만 갔었다(의도와 다른 동작).
// gateway#369에서 대표 호스트가 www.posselect.com으로 확정됨에 따라 비대표 호스트(home.posselect.com)
// 301 리다이렉트(RTT +1)를 제거하기 위해 www.posselect.com을 직접 가리킨다(posselect-shell#164).
const HOME_URL = 'https://www.posselect.com';

// cdn 버킷(프로덕션 브랜드 자산)의 파일을 image.posselect.com/cdn/<key> 짧은 경로로 참조한다 —
// cdn-alias nginx(minio 네임스페이스)가 이 경로를 실제 imgproxy 서명 URL로 302 리다이렉트해준다
// (~/msa/imgproxy/cdn-alias/). 이전엔 shop-images 버킷에 직접 만든 서명 URL을 썼으나, 정식
// cdn 버킷/별칭 체계가 갖춰지면서 이쪽으로 통일함 — 로고 파일을 바꿀 때는 cdn 버킷의
// logos/posselect-logo-hires-no-r.webp를 교체하면 이 URL 그대로 새 이미지를 받아온다.
const LOGO_URL = 'https://image.posselect.com/cdn/logos/posselect-logo-hires-no-r.webp';

interface AuthMe {
  name?: string | null;
  email?: string | null;
}

interface Cart {
  items: { quantity: number }[];
}

/**
 * 독립 배포 런타임 셸의 Header 위젯.
 *
 * 호스트 앱(customer.front/store.front/product.front)의 서버 컴포넌트가 아니라
 * 이 컴포넌트 자신이 카테고리/로그인/장바구니를 전부 절대 URL로 직접 fetch한다 —
 * 빌드 타임 결합이 전혀 없어야 스크립트 태그 하나로 완결되는 배포가 된다.
 *
 * @author leedohyun
 * @since 2026-12-22
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/164}
 */
export function Header({ searchHref, categoriesApiBase, authApiBase, cartApiBase }: HeaderProps) {
  const [categories, setCategories] = useState<HeaderCategory[]>([]);
  const [user, setUser] = useState<AuthMe | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [checked, setChecked] = useState(false);
  // 쿠팡의 "카테고리" 버튼처럼 좌측 플라이아웃 패널을 여닫는 상태. 모바일/데스크톱 동일하게
  // 이 패널 하나로 처리한다 — 하위 카테고리(2뎁스) 데이터가 아직 없어서(product-api의
  // /api/categories가 평면 목록만 반환) 패널 안에서는 1뎁스 목록만 보여준다.
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [recentlyViewed, setRecentlyViewed] = useState<RecentlyViewedItem[]>(() => getRecentlyViewed());
  const [recentPanelOpen, setRecentPanelOpen] = useState(false);
  // 알림(posselect-shell#79). 배지 숫자는 주기적으로, 목록은 패널을 열 때만 받아 온다.
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[] | null>(null);
  const [notifyPanelOpen, setNotifyPanelOpen] = useState(false);
  const loggedIn = checked && Boolean(user);
  const categoryPanelRef = useModalFocus(categoryMenuOpen, () => setCategoryMenuOpen(false));
  const recentPanelRef = useModalFocus(recentPanelOpen, () => setRecentPanelOpen(false));
  const notifyPanelRef = useModalFocus(notifyPanelOpen, () => setNotifyPanelOpen(false));

  useEffect(() => {
    // 같은 탭에서 상품 상세 페이지가 방금 기록한 항목(커스텀 이벤트)과, 다른 탭에서의 변경
    // (표준 storage 이벤트, 이 탭 자신에게는 발화하지 않음)을 모두 반영해 패널을 최신 상태로
    // 유지한다.
    const sync = () => setRecentlyViewed(getRecentlyViewed());
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === RECENTLY_VIEWED_STORAGE_KEY) sync();
    };
    window.addEventListener(RECENTLY_VIEWED_CHANGE_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(RECENTLY_VIEWED_CHANGE_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    fetch(`${categoriesApiBase}/api/categories`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: { id: number; name: string; parentId: number | null }[]) => {
        const toHref = (id: number) => `${categoriesApiBase}/?category=${id}`;
        const topLevel = data.filter((c) => c.parentId == null);
        setCategories(
          topLevel.map((c) => ({
            id: c.id,
            name: c.name,
            href: toHref(c.id),
            children: data
              .filter((child) => child.parentId === c.id)
              .map((child) => ({ id: child.id, name: child.name, href: toHref(child.id), children: [] })),
          }))
        );
      })
      .catch(() => setCategories([]));

    let cancelled = false;
    const fetchCart = () => {
      fetch(`${cartApiBase}/api/cart`, { credentials: 'include' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: Cart | null) => {
          if (cancelled) return;
          const count = data?.items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
          setCartCount(count);
        })
        .catch(() => {
          if (!cancelled) setCartCount(0);
        });
    };

    const loadAuthAndCart = async () => {
      let meRes: Response | null = null;
      try {
        meRes = await fetch(`${authApiBase}/api/auth/me`, { credentials: 'include' });
      } catch {
        if (!cancelled) {
          setUser(null);
          setChecked(true);
        }
        fetchCart();
        return;
      }

      if (meRes.status === 401) {
        const refreshed = await refreshSession({ force: true });
        if (refreshed === 'ok' && !cancelled) {
          try {
            meRes = await fetch(`${authApiBase}/api/auth/me`, { credentials: 'include' });
          } catch {
            meRes = null;
          }
        }
      }

      if (!cancelled) {
        if (meRes && meRes.ok) {
          const data = await meRes.json().catch(() => null);
          setUser(data);
        } else {
          setUser(null);
        }
        setChecked(true);
      }
      fetchCart();
    };

    void loadAuthAndCart();
    return () => {
      cancelled = true;
    };
  }, [categoriesApiBase, authApiBase, cartApiBase]);

  // 로그인 세션 자동 갱신(gateway#445). ACCESS_TOKEN 만료(5분) 전 3분 간격 및 탭 복귀 시
  // same-origin POST /api/auth/refresh 를 호출한다. 만료(401) 확정 시 사용자 상태를 비우고,
  // customer.posselect.com 보호 페이지에서는 로그인 화면으로 보낸다.
  useEffect(() => {
    if (!loggedIn) return;
    return startSessionKeepAlive({
      onExpired: () => {
        setUser(null);
        if (isCustomerProtectedLocation(window.location.hostname, window.location.pathname)) {
          window.location.href = `https://customer.posselect.com/login?redirect_uri=${encodeURIComponent(window.location.href)}`;
        }
      },
    });
  }, [loggedIn]);

  // 안 읽은 알림 개수. 로그인 확인이 끝난 뒤에만 부른다 — customer 호스트는 로그인 강제 호스트라
  // 비로그인으로 부르면 로그인 페이지로 302 가 나간다. 탭이 가려져 있는 동안은 폴링을 쉰다.
  useEffect(() => {
    if (!loggedIn) return;
    let cancelled = false;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      fetchUnreadCount(authApiBase).then((count) => {
        if (!cancelled) setUnreadCount(count);
      });
    };
    refresh();
    const timer = window.setInterval(refresh, UNREAD_POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loggedIn, authApiBase]);

  const toggleNotifyPanel = () => {
    if (!loggedIn) {
      window.location.href = 'https://customer.posselect.com/login';
      return;
    }
    const opening = !notifyPanelOpen;
    setNotifyPanelOpen(opening);
    if (opening) {
      fetchInbox(authApiBase).then((inbox) => {
        setNotifications(inbox?.items ?? []);
        if (inbox) setUnreadCount(inbox.unreadCount);
      });
    }
  };

  // 화면을 먼저 바꾸고 서버에 알린다. 링크가 있는 알림은 읽음 요청이 끝난 뒤에 이동한다 — 바로 이동하면
  // 도착한 화면의 헤더가 읽음 반영 전에 개수를 조회해 배지가 남는다(운영에서 확인). 새 탭으로 여는
  // 클릭(Ctrl/⌘/Shift/가운데 버튼)은 이 화면이 그대로 남으므로 브라우저에 맡긴다.
  const handleNotificationClick = (e: MouseEvent<HTMLElement>, item: NotificationItem, href: string | null) => {
    if (item.read) return;
    setNotifications((prev) => prev?.map((n) => (n.id === item.id ? { ...n, read: true } : n)) ?? prev);
    setUnreadCount((count) => Math.max(0, count - 1));
    const reading = markRead(authApiBase, item.id);
    const opensInThisTab = e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
    if (!href || !opensInThisTab) return;
    e.preventDefault();
    void settleWithin(reading, READ_BEFORE_NAVIGATE_TIMEOUT_MS).then(() => {
      window.location.href = href;
    });
  };

  const handleMarkAllRead = async () => {
    if (await markAllRead(authApiBase)) {
      setNotifications((prev) => prev?.map((n) => ({ ...n, read: true })) ?? prev);
      setUnreadCount(0);
    }
  };

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const q = (form.elements.namedItem('q') as HTMLInputElement)?.value ?? '';
    window.location.href = `${searchHref}?q=${encodeURIComponent(q)}`;
  };

  return (
    <header className="site-header">
      <div className="site-header-utility">
        {checked && user?.name ? (
          <>
            <span>{user.name}님</span>
            <a href={`${authApiBase}/mypage`}>마이페이지</a>
            <button
              type="button"
              className="link"
              onClick={async () => {
                clearRefreshedAt();
                await fetch(`${authApiBase}/api/auth/logout`, { method: 'POST', credentials: 'include' });
                if (window.location.hostname === 'customer.posselect.com') {
                  window.location.href = '/login?logged_out=1';
                } else {
                  window.location.reload();
                }
              }}
            >
              로그아웃
            </button>
          </>
        ) : (
          <>
            <a href="https://customer.posselect.com/login">로그인</a>
            <a href="https://customer.posselect.com/signup">회원가입</a>
          </>
        )}
        <a href="https://customer.posselect.com/mypage">주문조회</a>
        <a href="https://customer.posselect.com/mypage">고객센터</a>
        <span className="site-header-recent">
          <button
            type="button"
            className="link"
            aria-expanded={recentPanelOpen}
            onClick={() => setRecentPanelOpen((v) => !v)}
          >
            최근 본 상품{recentlyViewed.length > 0 ? ` (${recentlyViewed.length})` : ''}
          </button>
          {recentPanelOpen && (
            <>
              <div className="site-header-recent-overlay" onClick={() => setRecentPanelOpen(false)} />
              <div ref={recentPanelRef} tabIndex={-1} className="site-header-recent-panel" role="dialog" aria-modal="true" aria-label="최근 본 상품">
                <div className="site-header-recent-panel-head">
                  <span>최근 본 상품</span>
                  {recentlyViewed.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearRecentlyViewed();
                        setRecentlyViewed([]);
                      }}
                    >
                      전체 삭제
                    </button>
                  )}
                </div>
                {recentlyViewed.length === 0 ? (
                  <p className="site-header-recent-empty">최근 본 상품이 없습니다</p>
                ) : (
                  <ul className="site-header-recent-list">
                    {recentlyViewed.map((item) => (
                      <li key={item.id}>
                        <a href={item.href}>
                          {item.imageUrl ? (
                            <img src={item.imageUrl} alt="" />
                          ) : (
                            <span className="site-header-recent-thumb-empty" aria-hidden="true" />
                          )}
                          <span className="site-header-recent-name">{item.name}</span>
                          <span className="site-header-recent-price">{item.price.toLocaleString()}원</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </span>
      </div>

      <div className="site-header-main">
        <button
          type="button"
          className="site-header-category-toggle"
          aria-label="전체 카테고리"
          aria-expanded={categoryMenuOpen}
          onClick={() => setCategoryMenuOpen((v) => !v)}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <line x1="3" y1="12" x2="21" y2="12"></line>
            <line x1="3" y1="18" x2="21" y2="18"></line>
          </svg>
          <span className="site-header-category-toggle-label">카테고리</span>
        </button>

        <a href={HOME_URL} className="site-header-logo-link" aria-label="PosSelect 홈">
          <img src={LOGO_URL} alt="PosSelect" className="site-header-logo" />
        </a>

        <div className="site-header-search">
          <form className="site-header-search-box" onSubmit={handleSearch}>
            <input name="q" aria-label="상품 검색" placeholder="상품, 브랜드 검색" />
            <button type="submit" aria-label="검색">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="7"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
            </button>
          </form>
        </div>

        <div className="site-header-actions">
          <a className="site-header-action" href="https://customer.posselect.com/mypage#wishlist" aria-label="찜">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path>
            </svg>
            <span className="label">찜</span>
          </a>
          {/* 알림: 비로그인이면 로그인으로 보내고, 로그인 상태면 알림함 패널을 연다(posselect-shell#79). */}
          <span className="site-header-notify">
            <button
              type="button"
              className="site-header-action"
              aria-expanded={notifyPanelOpen}
              onClick={toggleNotifyPanel}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.7 21a2 2 0 0 1-3.4 0"></path>
              </svg>
              <span className="label">알림</span>
              {unreadCount > 0 && (
                <>
                  <span className="sr-only">안 읽은 알림</span>
                  <span className="site-header-action-badge">{badgeLabel(unreadCount)}</span>
                  <span className="sr-only">개</span>
                </>
              )}
            </button>
            {notifyPanelOpen && (
              <>
                <div className="site-header-recent-overlay" onClick={() => setNotifyPanelOpen(false)} />
                <div ref={notifyPanelRef} tabIndex={-1} className="site-header-notify-panel" role="dialog" aria-modal="true" aria-label="알림">
                  <div className="site-header-recent-panel-head">
                    <span>알림</span>
                    {unreadCount > 0 && (
                      <button type="button" onClick={handleMarkAllRead}>
                        모두 읽음
                      </button>
                    )}
                  </div>
                  {notifications === null ? (
                    <p className="site-header-recent-empty">불러오는 중…</p>
                  ) : notifications.length === 0 ? (
                    <p className="site-header-recent-empty">새 알림이 없습니다</p>
                  ) : (
                    <ul className="site-header-notify-list">
                      {notifications.map((item) => {
                        const href = safeLink(item.linkUrl);
                        const content = (
                          <>
                            <span className="site-header-notify-title">
                              {!item.read && <span className="site-header-notify-dot" role="img" aria-label="안 읽음" />}
                              {item.title}
                            </span>
                            {item.body && <span className="site-header-notify-body">{item.body}</span>}
                            <span className="site-header-notify-time">{relativeTime(item.createdAt)}</span>
                          </>
                        );
                        return (
                          <li key={item.id} className={item.read ? 'read' : undefined}>
                            {href ? (
                              <a href={href} onClick={(e) => handleNotificationClick(e, item, href)}>
                                {content}
                              </a>
                            ) : (
                              <button type="button" onClick={(e) => handleNotificationClick(e, item, null)}>
                                {content}
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </>
            )}
          </span>
          <a className="site-header-action" href="https://customer.posselect.com/mypage" aria-label="마이페이지">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4"></circle>
              <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"></path>
            </svg>
            <span className="label">마이페이지</span>
          </a>
          <a className="site-header-action" href="https://product.posselect.com/cart">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="21" r="1"></circle>
              <circle cx="20" cy="21" r="1"></circle>
              <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"></path>
            </svg>
            <span className="label">장바구니</span>
            {cartCount > 0 && (
              <>
                <span className="sr-only">담은 수량</span>
                <span className="site-header-action-badge">{cartCount}</span>
                <span className="sr-only">개</span>
              </>
            )}
          </a>
        </div>
      </div>

      <nav className="site-header-categories" aria-label="카테고리">
        <a href={searchHref} aria-current="page">
          전체카테고리
        </a>
        {categories.map((c) => (
          <a key={c.id} href={c.href} className={c.highlight ? 'highlight' : ''}>
            {c.name}
          </a>
        ))}
      </nav>

      {categoryMenuOpen && (
        <>
          <div className="site-header-category-overlay" onClick={() => setCategoryMenuOpen(false)} />
          <div ref={categoryPanelRef} tabIndex={-1} className="site-header-category-panel" role="dialog" aria-modal="true" aria-label="전체 카테고리">
            <div className="site-header-category-panel-head">
              <span>전체 카테고리</span>
              <button type="button" aria-label="닫기" onClick={() => setCategoryMenuOpen(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>
            {/* 2뎁스: 하위 카테고리가 있으면 상위 항목 바로 아래 들여쓴 목록으로 항상 펼쳐서
                보여준다(쿠팡처럼 호버 플라이아웃은 아니지만, 모바일에서도 동일하게 동작하는
                단순한 구조를 우선). */}
            <ul className="site-header-category-panel-list">
              {categories.length === 0 && <li className="empty">카테고리를 불러오는 중입니다</li>}
              {categories.map((c) => (
                <li key={c.id}>
                  <a href={c.href}>
                    <span>{c.name}</span>
                    {c.children.length === 0 && <span aria-hidden="true">›</span>}
                  </a>
                  {c.children.length > 0 && (
                    <ul className="site-header-category-panel-children">
                      {c.children.map((child) => (
                        <li key={child.id}>
                          <a href={child.href}>{child.name}</a>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </header>
  );
}
