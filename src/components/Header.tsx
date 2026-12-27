import React, { FocusEvent, FormEvent, KeyboardEvent, MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRecentlyViewed,
  clearRecentlyViewed,
  clearRecentlyViewedCookie,
  parseRecentlyViewedCookie,
  hydrateRecentlyViewedByIds,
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
  notificationTypeLabel,
  relativeTime,
  safeLink,
  settleWithin,
  type NotificationItem,
} from '../lib/notifications';
import {
  SEARCH_SUGGESTION_DEBOUNCE_MS,
  addRecentSearch,
  clearRecentSearches,
  fetchSearchSuggestions,
  getRecentSearches,
  matchCategories,
  removeRecentSearch,
  type SearchProductSuggestion,
} from '../lib/searchHistory';
import {
  buildSearchUrl,
  isAllCategoriesActive,
  isCategoryActive,
  readInitialSearchQuery,
} from '../lib/navigation';
import { LOGIN_ENDED_EVENT, headerLoginUrl, isLoginEnded, loginUrl, needsRefresh } from '../lib/loginSession';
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
const FAQ_URL = 'https://www.posselect.com/faq';
const MYPAGE_URL = 'https://customer.posselect.com/mypage';
const NOTIFICATIONS_URL = 'https://customer.posselect.com/mypage/notifications';
const GUEST_ORDER_URL = 'https://product.posselect.com/guest-order';
/** 비회원 찜 목록. 회원이 열면 product.front 가 마이페이지로 넘기므로 로그인 확인 전에 눌러도 된다(gateway#479). */
const GUEST_WISHLIST_URL = 'https://product.posselect.com/wishlist';
const CART_CHANGE_EVENT = 'posselect:cart-change';

// cdn 버킷(프로덕션 브랜드 자산)의 파일을 image.posselect.com/cdn/<key> 짧은 경로로 참조한다 —
// cdn-alias nginx(minio 네임스페이스)가 이 경로를 실제 imgproxy 서명 URL로 302 리다이렉트해준다
// (~/msa/imgproxy/cdn-alias/). 이전엔 shop-images 버킷에 직접 만든 서명 URL을 썼으나, 정식
// cdn 버킷/별칭 체계가 갖춰지면서 이쪽으로 통일함 — 로고 파일을 바꿀 때는 cdn 버킷의
// logos/posselect-logo-hires-no-r.webp를 교체하면 이 URL 그대로 새 이미지를 받아온다.
const LOGO_URL = 'https://image.posselect.com/cdn/logos/posselect-logo-hires-no-r.webp';
const SEARCH_DROPDOWN_ID = 'site-header-search-dropdown';

interface AuthMe {
  name?: string | null;
  email?: string | null;
}

interface Cart {
  items: { quantity: number }[];
}

type SearchDropdownItem =
  | { kind: 'recent'; key: string; term: string }
  | { kind: 'category'; key: string; id: number; name: string; href: string }
  | { kind: 'product'; key: string; item: SearchProductSuggestion };

function sameIdOrder(a: ReadonlyArray<number>, b: ReadonlyArray<number>): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * 독립 배포 런타임 셸의 Header 위젯.
 *
 * 호스트 앱(customer.front/store.front/product.front)의 서버 컴포넌트가 아니라
 * 이 컴포넌트 자신이 카테고리/로그인/장바구니를 전부 절대 URL로 직접 fetch한다 —
 * 빌드 타임 결합이 전혀 없어야 스크립트 태그 하나로 완결되는 배포가 된다.
 *
 * @author leedohyun
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/164}
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/175}
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/177}
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function Header({ searchHref, categoriesApiBase, authApiBase, cartApiBase }: HeaderProps) {
  const [categories, setCategories] = useState<HeaderCategory[]>([]);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [categoriesError, setCategoriesError] = useState(false);
  const [user, setUser] = useState<AuthMe | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [checked, setChecked] = useState(false);
  const [loginEnded, setLoginEnded] = useState(() => isLoginEnded());
  const [currentHref] = useState(() => (typeof window !== 'undefined' ? window.location.href : ''));

  // 쿠팡의 "카테고리" 버튼처럼 좌측 플라이아웃 패널을 여닫는 상태. 모바일/데스크톱 동일하게
  // 이 패널 하나로 처리한다 — 하위 카테고리(2뎁스)가 있으면 들여쓴 목록으로 펼쳐서 보여준다.
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [recentlyViewed, setRecentlyViewed] = useState<RecentlyViewedItem[]>(() => getRecentlyViewed());
  const [recentLoading, setRecentLoading] = useState(false);
  const [recentPanelOpen, setRecentPanelOpen] = useState(false);
  const recentRequestSeq = useRef(0);

  // 알림(posselect-shell#79, #180). 배지 숫자는 주기적으로, 목록은 패널을 열 때만 받아 온다.
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[] | null>(null);
  const [inboxError, setInboxError] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const markingAllReadRef = useRef(false);
  const [notifyPanelOpen, setNotifyPanelOpen] = useState(false);

  // 검색바 상태(posselect-shell#180). URL `?q=` 초기 동기화, 최근 검색어, 디바운스 자동완성을 지원한다.
  const [query, setQuery] = useState(() => readInitialSearchQuery());
  const [recentSearches, setRecentSearches] = useState<string[]>(() => getRecentSearches());
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [suggestedProducts, setSuggestedProducts] = useState<SearchProductSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [activeOptionIndex, setActiveOptionIndex] = useState(-1);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const loggedIn = checked && Boolean(user);
  const displayName = user?.name || user?.email || '회원';
  const orderLookupHref = loggedIn ? MYPAGE_URL : GUEST_ORDER_URL;
  const wishlistHref = loggedIn ? `${MYPAGE_URL}#wishlist` : GUEST_WISHLIST_URL;
  const categoryPanelRef = useModalFocus(categoryMenuOpen, () => setCategoryMenuOpen(false));
  const recentPanelRef = useModalFocus(recentPanelOpen, () => setRecentPanelOpen(false));
  const notifyPanelRef = useModalFocus(notifyPanelOpen, () => setNotifyPanelOpen(false));

  const refreshCartCount = useCallback(async () => {
    try {
      const res = await fetch(`${cartApiBase}/api/cart`, { credentials: 'include' });
      if (!res.ok) {
        setCartCount(0);
        return;
      }
      const data: Cart | null = await res.json();
      const count = data?.items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
      setCartCount(count);
    } catch {
      setCartCount(0);
    }
  }, [cartApiBase]);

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
    let cancelled = false;
    setCategoriesLoaded(false);
    setCategoriesError(false);

    fetch(`${categoriesApiBase}/api/categories`)
      .then((res) => {
        if (!res.ok) throw new Error(`categories fetch failed: ${res.status}`);
        return res.json();
      })
      .then((data: { id: number; name: string; parentId: number | null }[]) => {
        if (cancelled) return;
        const rows = Array.isArray(data) ? data : [];
        const toHref = (id: number) => `${categoriesApiBase}/?category=${id}`;
        const topLevel = rows.filter((c) => c.parentId == null);
        setCategories(
          topLevel.map((c) => ({
            id: c.id,
            name: c.name,
            href: toHref(c.id),
            children: rows
              .filter((child) => child.parentId === c.id)
              .map((child) => ({ id: child.id, name: child.name, href: toHref(child.id), children: [] })),
          })),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setCategories([]);
          setCategoriesError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setCategoriesLoaded(true);
      });

    fetch(`${authApiBase}/api/auth/me`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setUser(data);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setChecked(true);
      });

    void refreshCartCount();

    return () => {
      cancelled = true;
    };
  }, [categoriesApiBase, authApiBase, refreshCartCount]);

  // 보던 중에 로그인이 끝나면 조용히 비회원으로 바꾸지 않고 알린다(gateway#445).
  useEffect(() => {
    const onEnded = () => {
      setUser(null);
      setLoginEnded(true);
    };
    window.addEventListener(LOGIN_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(LOGIN_ENDED_EVENT, onEnded);
  }, []);

  // 장바구니 실시간 배지 동기화(posselect-shell#180): 커스텀 이벤트, 탭 복귀, 전역 API 를 모두 지원한다.
  useEffect(() => {
    const onCartChange = () => {
      void refreshCartCount();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshCartCount();
    };
    window.addEventListener(CART_CHANGE_EVENT, onCartChange);
    document.addEventListener('visibilitychange', onVisibilityChange);

    window.posselect = {
      ...window.posselect,
      cart: { refresh: refreshCartCount },
    };

    return () => {
      window.removeEventListener(CART_CHANGE_EVENT, onCartChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (window.posselect?.cart?.refresh === refreshCartCount) {
        delete window.posselect.cart;
      }
    };
  }, [refreshCartCount]);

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
    // 주기 조회는 고객이 쓴 것이 아니므로 로그인을 연장하지 않는다(gateway#445). 다음에 쓸 때 다시 조회한다.
    const poll = () => {
      if (!needsRefresh()) refresh();
    };
    const timer = window.setInterval(poll, UNREAD_POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loggedIn, authApiBase]);

  // 검색 자동완성 디바운스 조회(250ms). 이전 요청은 AbortController 로 취소해 최신 입력 결과만 노출한다.
  useEffect(() => {
    const trimmed = query.trim();
    if (!searchDropdownOpen || !trimmed) {
      setSuggestedProducts([]);
      setSuggestionsLoading(false);
      return;
    }
    const controller = new AbortController();
    setSuggestionsLoading(true);
    const timer = window.setTimeout(() => {
      fetchSearchSuggestions(categoriesApiBase, trimmed, controller.signal).then((items) => {
        if (controller.signal.aborted) return;
        setSuggestedProducts(items);
        setSuggestionsLoading(false);
      });
    }, SEARCH_SUGGESTION_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [categoriesApiBase, query, searchDropdownOpen]);

  const trimmedQuery = query.trim();
  const matchedCategories = useMemo(
    () => (trimmedQuery ? matchCategories(categories, trimmedQuery) : []),
    [categories, trimmedQuery],
  );

  const dropdownItems = useMemo<SearchDropdownItem[]>(() => {
    if (!trimmedQuery) {
      return recentSearches.map((term) => ({ kind: 'recent', key: `recent-${term}`, term }));
    }
    return [
      ...matchedCategories.map((cat) => ({
        kind: 'category' as const,
        key: `cat-${cat.id}`,
        id: cat.id,
        name: cat.name,
        href: cat.href,
      })),
      ...suggestedProducts.map((item) => ({
        kind: 'product' as const,
        key: `prod-${item.id}`,
        item,
      })),
    ];
  }, [trimmedQuery, recentSearches, matchedCategories, suggestedProducts]);

  const hasDropdownContent = trimmedQuery
    ? matchedCategories.length > 0 || suggestedProducts.length > 0 || suggestionsLoading
    : recentSearches.length > 0;
  const showDropdown = searchDropdownOpen && hasDropdownContent;

  const loadInbox = useCallback(() => {
    setInboxError(false);
    setNotifications(null);
    fetchInbox(authApiBase).then((inbox) => {
      if (inbox === null) {
        setInboxError(true);
        setNotifications([]);
        return;
      }
      setInboxError(false);
      setNotifications(inbox.items);
      setUnreadCount(inbox.unreadCount);
    });
  }, [authApiBase]);

  const toggleNotifyPanel = () => {
    if (!loggedIn) {
      window.location.href = headerLoginUrl();
      return;
    }
    const opening = !notifyPanelOpen;
    setNotifyPanelOpen(opening);
    if (opening) {
      loadInbox();
    }
  };

  // 최근 본 상품 패널을 열 때 localStorage 와 `.posselect.com` 쿠키(`posselect_rv`)가 다르면
  // 서버에서 최신 상품 정보를 하이드레이트해 다른 서브도메인에서 본 상품도 바로 보여준다.
  const toggleRecentPanel = () => {
    const opening = !recentPanelOpen;
    setRecentPanelOpen(opening);
    if (!opening) return;

    const localItems = getRecentlyViewed();
    const localIds = localItems.map((item) => item.id);
    const cookieIds = parseRecentlyViewedCookie();
    if (cookieIds.length === 0) return;
    if (localItems.length > 0 && sameIdOrder(localIds, cookieIds)) return;

    const seq = ++recentRequestSeq.current;
    setRecentLoading(true);
    hydrateRecentlyViewedByIds(categoriesApiBase, cookieIds)
      .then((hydrated) => {
        if (recentRequestSeq.current !== seq) return;
        if (hydrated.length > 0 || localItems.length === 0) {
          setRecentlyViewed(hydrated);
        }
      })
      .finally(() => {
        if (recentRequestSeq.current === seq) setRecentLoading(false);
      });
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
    if (markingAllReadRef.current) return;
    markingAllReadRef.current = true;
    setMarkingAllRead(true);
    try {
      if (await markAllRead(authApiBase)) {
        setNotifications((prev) => prev?.map((n) => ({ ...n, read: true })) ?? prev);
        setUnreadCount(0);
      }
    } finally {
      markingAllReadRef.current = false;
      setMarkingAllRead(false);
    }
  };

  const submitQuery = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed) {
      setRecentSearches(addRecentSearch(trimmed));
    }
    setSearchDropdownOpen(false);
    setActiveOptionIndex(-1);
    window.location.href = buildSearchUrl(searchHref, trimmed);
  };

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    submitQuery(query);
  };

  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (searchDropdownOpen) {
        e.preventDefault();
        setSearchDropdownOpen(false);
        setActiveOptionIndex(-1);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      if (!hasDropdownContent) return;
      e.preventDefault();
      if (!searchDropdownOpen) {
        setSearchDropdownOpen(true);
        setActiveOptionIndex(0);
        return;
      }
      setActiveOptionIndex((prev) => (prev + 1 >= dropdownItems.length ? 0 : prev + 1));
      return;
    }
    if (e.key === 'ArrowUp') {
      if (!hasDropdownContent) return;
      e.preventDefault();
      if (!searchDropdownOpen) {
        setSearchDropdownOpen(true);
        setActiveOptionIndex(dropdownItems.length - 1);
        return;
      }
      setActiveOptionIndex((prev) => (prev - 1 < 0 ? dropdownItems.length - 1 : prev - 1));
      return;
    }
    if (e.key === 'Enter' && searchDropdownOpen && activeOptionIndex >= 0) {
      const selected = dropdownItems[activeOptionIndex];
      if (!selected) return;
      e.preventDefault();
      if (selected.kind === 'recent') {
        submitQuery(selected.term);
      } else if (selected.kind === 'category') {
        window.location.href = selected.href;
      } else {
        window.location.href = selected.item.href;
      }
    }
  };

  const handleSearchBlur = (e: FocusEvent<HTMLDivElement>) => {
    const nextTarget = e.relatedTarget as Node | null;
    if (nextTarget && searchContainerRef.current?.contains(nextTarget)) return;
    setSearchDropdownOpen(false);
    setActiveOptionIndex(-1);
  };

  const displayedNotifications = useMemo(() => {
    if (notifications === null) return null;
    return unreadOnly ? notifications.filter((item) => !item.read) : notifications;
  }, [notifications, unreadOnly]);

  const activeDescendantId =
    showDropdown && activeOptionIndex >= 0 && dropdownItems[activeOptionIndex]
      ? `site-header-search-option-${activeOptionIndex}`
      : undefined;

  let optionCursor = 0;

  return (
    <header className="site-header">
      {loginEnded && !loggedIn && (
        <p className="site-header-login-ended" role="status">
          로그인이 해제되었습니다. <a href={loginUrl()}>다시 로그인</a>
        </p>
      )}
      <div className="site-header-utility">
        {loggedIn ? (
          <>
            <span>{displayName}님</span>
            <a href={`${authApiBase}/mypage`}>마이페이지</a>
            <button
              type="button"
              className="link"
              onClick={async () => {
                await fetch(`${authApiBase}/api/auth/logout`, { method: 'POST', credentials: 'include' });
                window.location.reload();
              }}
            >
              로그아웃
            </button>
          </>
        ) : (
          <>
            <a href={headerLoginUrl()}>로그인</a>
            <a href="https://customer.posselect.com/signup">회원가입</a>
          </>
        )}
        <a href={orderLookupHref}>주문조회</a>
        <a href={FAQ_URL}>고객센터</a>
        <span className="site-header-recent">
          <button
            type="button"
            className="link"
            aria-expanded={recentPanelOpen}
            onClick={toggleRecentPanel}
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
                        recentRequestSeq.current += 1;
                        clearRecentlyViewed();
                        clearRecentlyViewedCookie();
                        setRecentlyViewed([]);
                        setRecentLoading(false);
                      }}
                    >
                      전체 삭제
                    </button>
                  )}
                </div>
                {recentLoading && recentlyViewed.length === 0 ? (
                  <p className="site-header-recent-empty">불러오는 중…</p>
                ) : recentlyViewed.length === 0 ? (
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

        <div className="site-header-search" ref={searchContainerRef} onBlur={handleSearchBlur}>
          <form className="site-header-search-box" onSubmit={handleSearch}>
            <input
              ref={searchInputRef}
              name="q"
              value={query}
              role="combobox"
              aria-label="상품 검색"
              aria-autocomplete="list"
              aria-expanded={showDropdown}
              aria-controls={showDropdown ? SEARCH_DROPDOWN_ID : undefined}
              aria-activedescendant={activeDescendantId}
              autoComplete="off"
              placeholder="상품, 브랜드 검색"
              onFocus={() => setSearchDropdownOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchDropdownOpen(true);
                setActiveOptionIndex(-1);
              }}
              onKeyDown={handleSearchKeyDown}
            />
            {query.length > 0 && (
              <button
                type="button"
                className="site-header-search-clear"
                aria-label="검색어 지우기"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuery('');
                  setSuggestedProducts([]);
                  setActiveOptionIndex(-1);
                  searchInputRef.current?.focus();
                }}
              >
                ×
              </button>
            )}
            <button type="submit" className="site-header-search-submit" aria-label="검색">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="7"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
            </button>
          </form>

          {showDropdown && (
            <div
              id={SEARCH_DROPDOWN_ID}
              className="site-header-search-dropdown"
              role="listbox"
              aria-label={trimmedQuery ? '검색 자동완성' : '최근 검색어'}
              onMouseDown={(e) => e.preventDefault()}
            >
              {!trimmedQuery ? (
                <>
                  <div className="site-header-search-dropdown-head">
                    <span>최근 검색어</span>
                    <button
                      type="button"
                      onClick={() => {
                        clearRecentSearches();
                        setRecentSearches([]);
                        setActiveOptionIndex(-1);
                      }}
                    >
                      전체 삭제
                    </button>
                  </div>
                  <ul className="site-header-search-dropdown-list">
                    {recentSearches.map((term) => {
                      const idx = optionCursor++;
                      const active = idx === activeOptionIndex;
                      return (
                        <li
                          key={term}
                          id={`site-header-search-option-${idx}`}
                          role="option"
                          aria-selected={active}
                          className={active ? 'active' : undefined}
                        >
                          <button type="button" className="site-header-search-recent-term" onClick={() => submitQuery(term)}>
                            {term}
                          </button>
                          <button
                            type="button"
                            className="site-header-search-recent-remove"
                            aria-label={`${term} 삭제`}
                            onClick={() => {
                              setRecentSearches(removeRecentSearch(term));
                              setActiveOptionIndex(-1);
                            }}
                          >
                            ×
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <>
                  {matchedCategories.length > 0 && (
                    <div className="site-header-search-section">
                      <div className="site-header-search-dropdown-head">
                        <span>카테고리</span>
                      </div>
                      <ul className="site-header-search-dropdown-list">
                        {matchedCategories.map((cat) => {
                          const idx = optionCursor++;
                          const active = idx === activeOptionIndex;
                          return (
                            <li
                              key={cat.id}
                              id={`site-header-search-option-${idx}`}
                              role="option"
                              aria-selected={active}
                              className={active ? 'active' : undefined}
                            >
                              <a href={cat.href} className="site-header-search-suggestion">
                                <span className="site-header-search-suggestion-badge">카테고리</span>
                                <span className="site-header-search-suggestion-name">{cat.name}</span>
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                  {suggestedProducts.length > 0 && (
                    <div className="site-header-search-section">
                      <div className="site-header-search-dropdown-head">
                        <span>상품</span>
                      </div>
                      <ul className="site-header-search-dropdown-list">
                        {suggestedProducts.map((item) => {
                          const idx = optionCursor++;
                          const active = idx === activeOptionIndex;
                          return (
                            <li
                              key={item.id}
                              id={`site-header-search-option-${idx}`}
                              role="option"
                              aria-selected={active}
                              className={active ? 'active' : undefined}
                            >
                              <a href={item.href} className="site-header-search-suggestion">
                                {item.thumbnailUrl ? (
                                  <img src={item.thumbnailUrl} alt="" className="site-header-search-suggestion-thumb" />
                                ) : (
                                  <span className="site-header-search-suggestion-thumb-empty" aria-hidden="true" />
                                )}
                                <span className="site-header-search-suggestion-name">{item.name}</span>
                                <span className="site-header-search-suggestion-price">{item.price.toLocaleString()}원</span>
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                  {suggestionsLoading && matchedCategories.length === 0 && suggestedProducts.length === 0 && (
                    <p className="site-header-search-empty">검색 중…</p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="site-header-actions">
          <a className="site-header-action" href={wishlistHref} aria-label="찜">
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
              <span className="site-header-action-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path>
                  <path d="M13.7 21a2 2 0 0 1-3.4 0"></path>
                </svg>
                {unreadCount > 0 && (
                  <>
                    <span className="sr-only">안 읽은 알림</span>
                    <span className="site-header-action-badge">{badgeLabel(unreadCount)}</span>
                    <span className="sr-only">개</span>
                  </>
                )}
              </span>
              <span className="label">알림</span>
            </button>
            {notifyPanelOpen && (
              <>
                <div className="site-header-recent-overlay" onClick={() => setNotifyPanelOpen(false)} />
                <div ref={notifyPanelRef} tabIndex={-1} className="site-header-notify-panel" role="dialog" aria-modal="true" aria-label="알림">
                  <div className="site-header-recent-panel-head">
                    <span>알림</span>
                    {unreadCount > 0 && (
                      <button type="button" disabled={markingAllRead} onClick={handleMarkAllRead}>
                        모두 읽음
                      </button>
                    )}
                  </div>
                  <div className="site-header-notify-toolbar">
                    <label className="site-header-notify-filter">
                      <input
                        type="checkbox"
                        checked={unreadOnly}
                        onChange={(e) => setUnreadOnly(e.target.checked)}
                      />
                      안 읽은 알림만 보기
                    </label>
                  </div>
                  {inboxError ? (
                    <div className="site-header-notify-error">
                      <p className="site-header-recent-empty">알림을 불러오지 못했습니다</p>
                      <button type="button" className="site-header-notify-retry" onClick={loadInbox}>
                        다시 시도
                      </button>
                    </div>
                  ) : displayedNotifications === null ? (
                    <p className="site-header-recent-empty">불러오는 중…</p>
                  ) : displayedNotifications.length === 0 ? (
                    <p className="site-header-recent-empty">
                      {unreadOnly && (notifications?.length ?? 0) > 0
                        ? '안 읽은 알림이 없습니다'
                        : '새 알림이 없습니다'}
                    </p>
                  ) : (
                    <ul className="site-header-notify-list">
                      {displayedNotifications.map((item) => {
                        const href = safeLink(item.linkUrl);
                        const content = (
                          <>
                            <span className="site-header-notify-meta">
                              <span className="site-header-notify-type">{notificationTypeLabel(item.type)}</span>
                              <span className="site-header-notify-time">{relativeTime(item.createdAt)}</span>
                            </span>
                            <span className="site-header-notify-title">
                              {!item.read && <span className="site-header-notify-dot" role="img" aria-label="안 읽음" />}
                              {item.title}
                            </span>
                            {item.body && <span className="site-header-notify-body">{item.body}</span>}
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
                  <div className="site-header-notify-footer">
                    <a href={NOTIFICATIONS_URL}>전체 알림 보기</a>
                  </div>
                </div>
              </>
            )}
          </span>
          <a className="site-header-action" href={MYPAGE_URL} aria-label="마이페이지">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4"></circle>
              <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"></path>
            </svg>
            <span className="label">마이페이지</span>
          </a>
          <a className="site-header-action" href="https://product.posselect.com/cart">
            <span className="site-header-action-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="21" r="1"></circle>
                <circle cx="20" cy="21" r="1"></circle>
                <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"></path>
              </svg>
              {cartCount > 0 && (
                <>
                  <span className="sr-only">담은 수량</span>
                  <span className="site-header-action-badge">{badgeLabel(cartCount)}</span>
                  <span className="sr-only">개</span>
                </>
              )}
            </span>
            <span className="label">장바구니</span>
          </a>
        </div>
      </div>

      <nav className="site-header-categories" aria-label="카테고리">
        <a href={searchHref} aria-current={isAllCategoriesActive(searchHref, currentHref) ? 'page' : undefined}>
          전체카테고리
        </a>
        {categories.map((c) => (
          <a
            key={c.id}
            href={c.href}
            aria-current={isCategoryActive(c.href, currentHref) ? 'page' : undefined}
            className={c.highlight ? 'highlight' : ''}
          >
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
              {!categoriesLoaded ? (
                <li className="empty">카테고리를 불러오는 중입니다</li>
              ) : categoriesError ? (
                <li className="empty">카테고리를 불러오지 못했습니다</li>
              ) : categories.length === 0 ? (
                <li className="empty">등록된 카테고리가 없습니다</li>
              ) : null}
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
