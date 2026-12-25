// 회원 알림함(auth.api /api/auth/notifications) 호출과 표시용 순수 함수 (posselect-shell#79, gateway#180).
//
// 헤더는 로그인 전 화면에도 떠 있지만 알림 API 는 로그인 상태에서만 부른다 — 호출부(Header)가
// /api/auth/me 성공 뒤에만 이 함수들을 쓴다. customer 호스트는 로그인 강제 호스트라, 쿠키 없이 부르면
// 401 이 아니라 로그인 페이지로 302 가 나가고 교차 출처 fetch 는 그걸 실패로 본다. 그래서 여기 함수들은
// 어떤 실패든 "알림 없음"으로 조용히 떨어진다 — 알림 때문에 헤더가 깨져선 안 된다.

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  linkUrl: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationInbox {
  unreadCount: number;
  items: NotificationItem[];
}

/**
 * 알림 유형 코드를 사용자에게 노출할 한글 배지 문구로 변환하는 매핑.
 *
 * 서버의 내부 이벤트 코드(`ORDER_PAID` 등)를 그대로 출력하지 않고, 신규 유형이 추가되더라도
 * 깨진 영문 상수가 아닌 깔끔한 기본 문구로 표시하기 위해 중앙 관리한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export const NOTIFICATION_TYPE_LABELS: Readonly<Record<string, string>> = {
  ORDER_PAID: '결제완료',
  ORDER_SHIPPED: '배송시작',
  ORDER_DELIVERED: '배송완료',
  ORDER_REFUNDED: '환불완료',
  CLAIM_REJECTED: '클레임반려',
  EXCHANGE_SHIPPED: '교환배송',
  ORDER_EXPIRED: '주문만료',
  INQUIRY_ANSWERED: '문의답변',
  RESTOCK_ALERT: '재입고 알림',
  PRODUCT_QUESTION_ANSWERED: '상품 Q&A 답변',
};

/**
 * 알림 유형 코드에 대응하는 한글 배지 레이블을 반환한다.
 *
 * 미등록 유형 코드가 내려와도 사용자 화면에 원시 enum 문자열이 노출되지 않도록 `'알림'`으로 폴백한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/180}
 */
export function notificationTypeLabel(type: string): string {
  return NOTIFICATION_TYPE_LABELS[type] ?? '알림';
}

/** 배지에 그대로 찍으면 버튼을 넘치므로 두 자리까지만 보여 준다. */
export const BADGE_MAX = 99;

/** 안 읽은 개수를 다시 확인하는 주기. 실시간 채널(SSE/WebSocket) 없이 폴링으로 갱신한다. */
export const UNREAD_POLL_INTERVAL_MS = 60_000;

/**
 * 알림을 눌러 다른 화면으로 넘어갈 때 읽음 요청을 기다려 주는 최대 시간.
 * 기다리지 않고 바로 이동하면, 도착한 화면의 헤더가 읽음이 반영되기 전에 개수를 조회해 배지가 그대로 남는다.
 */
export const READ_BEFORE_NAVIGATE_TIMEOUT_MS = 1_500;

/** 요청이 끝나거나(성공·실패 무관) 제한 시간이 지나면 풀린다 — 느린 응답이 화면 이동을 막지 않게 한다. */
export function settleWithin(request: Promise<unknown>, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    request.then(done, done);
  });
}

export function badgeLabel(unreadCount: number): string {
  return unreadCount > BADGE_MAX ? `${BADGE_MAX}+` : String(unreadCount);
}

/**
 * 알림의 링크를 href 에 넣어도 되는지 본다. 서버가 https 만 받지만, 이 번들은 네 개 사이트에 그대로
 * 실리므로 여기서도 한 번 더 막는다 — posselect.com 계열 https 주소만 통과시키고 나머지는 링크 없이 보여 준다.
 */
export function safeLink(linkUrl: string | null | undefined): string | null {
  if (!linkUrl) return null;
  try {
    const url = new URL(linkUrl);
    const host = url.hostname;
    const ours = host === 'posselect.com' || host.endsWith('.posselect.com');
    return url.protocol === 'https:' && ours ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * "방금 전 / n분 전 / n시간 전 / n일 전", 일주일이 넘으면 날짜.
 * 서버는 오프셋이 붙은 시각(예: 2026-10-04T06:50:00Z)을 준다 — 서버(UTC)와 브라우저의 시간대가 달라도 맞는다.
 */
export function relativeTime(createdAt: string, now: Date = new Date()): string {
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return '';
  const minutes = Math.floor((now.getTime() - created.getTime()) / 60_000);
  if (minutes < 1) return '방금 전';
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}일 전`;
  return `${created.getFullYear()}.${created.getMonth() + 1}.${created.getDate()}`;
}

export async function fetchUnreadCount(authApiBase: string): Promise<number> {
  try {
    const res = await fetch(`${authApiBase}/api/auth/notifications/unread-count`, { credentials: 'include' });
    if (!res.ok) return 0;
    const data: { unreadCount?: unknown } = await res.json();
    return typeof data.unreadCount === 'number' ? data.unreadCount : 0;
  } catch {
    return 0;
  }
}

export async function fetchInbox(authApiBase: string): Promise<NotificationInbox | null> {
  try {
    const res = await fetch(`${authApiBase}/api/auth/notifications?size=20`, { credentials: 'include' });
    if (!res.ok) return null;
    const data: Partial<NotificationInbox> = await res.json();
    return {
      unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
      items: Array.isArray(data.items) ? data.items : [],
    };
  } catch {
    return null;
  }
}

// 읽음 처리는 본문·Content-Type 없는 POST 다 — 교차 출처에서도 프리플라이트 없이 나가는 단순 요청으로 둔다.
// keepalive: 알림을 누르면 곧바로 링크로 이동하는데, 그 이동이 요청을 끊지 않게 한다.
export async function markRead(authApiBase: string, id: string): Promise<boolean> {
  try {
    const res = await fetch(`${authApiBase}/api/auth/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function markAllRead(authApiBase: string): Promise<boolean> {
  try {
    const res = await fetch(`${authApiBase}/api/auth/notifications/read-all`, {
      method: 'POST',
      credentials: 'include',
    });
    return res.ok;
  } catch {
    return false;
  }
}
