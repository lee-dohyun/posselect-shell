import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Header } from './components/Header';
import { SkipLink } from './components/SkipLink';
import { SHELL_CSS } from './styles';
import { installLoginSession } from './lib/loginSession';
import {
  addRecentlyViewed,
  getRecentlyViewed,
  clearRecentlyViewed,
  syncRecentlyViewedCookie,
} from './lib/recentlyViewed';
import { skipToContent } from './lib/skipToContent';

// 호스트 앱(product.front 등)은 posselect-shell을 빌드 타임 의존성으로 설치하지 않고
// <script> 태그로만 로드하므로(header.tsx 상단 아키텍처 주석 참고), 상품 조회 기록 함수도
// import가 아니라 이 전역 객체를 통해 노출한다 — customElements.define과 동일한 패턴.
declare global {
  interface Window {
    posselect?: {
      recentlyViewed?: {
        add: typeof addRecentlyViewed;
        get: typeof getRecentlyViewed;
        clear: typeof clearRecentlyViewed;
      };
      cart?: {
        refresh: () => Promise<void> | void;
      };
    };
  }
}

// 호스트 앱의 첫 API 요청보다 먼저 실행돼야 한다 — 호스트는 이 스크립트를 beforeInteractive 로 읽는다.
installLoginSession();

window.posselect = window.posselect ?? {};
window.posselect.recentlyViewed = { add: addRecentlyViewed, get: getRecentlyViewed, clear: clearRecentlyViewed };
// 다른 서브도메인(www/home)의 "최근 본 상품" 영역이 읽는 쿠키 미러를 맞춘다(store.front#37).
syncRecentlyViewedCookie();

const DEFAULT_SEARCH_HREF = 'https://product.posselect.com';
const DEFAULT_AUTH_API_BASE = 'https://customer.posselect.com';
const DEFAULT_CART_API_BASE = 'https://product.posselect.com';
const DEFAULT_CATEGORIES_API_BASE = 'https://product.posselect.com';

// attribute="" (호스트가 "같은 origin이라 상대경로로 써라"는 의미로 명시적으로 빈 문자열을
// 넘긴 경우)와 attribute 자체를 안 넘긴 경우(기본값 사용)를 구분해야 하므로 `||`가 아니라
// hasAttribute로 판단한다 — "" || DEFAULT는 빈 문자열도 falsy라 기본값으로 덮여버린다.
function attr(el: HTMLElement, name: string, fallback: string): string {
  return el.hasAttribute(name) ? (el.getAttribute(name) ?? fallback) : fallback;
}

class PosselectHeaderElement extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return; // 이미 마운트됨(재연결 등 대비)

    const shadow = this.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = SHELL_CSS;
    shadow.appendChild(style);

    const mountPoint = document.createElement('div');
    shadow.appendChild(mountPoint);

    // 바로 그린다. 나중에 그리면 요소가 정의된 뒤 한동안 높이 0 인 헤더가 보였다가 본문을 밀어낸다(#174).
    const root = createRoot(mountPoint);
    flushSync(() =>
      root.render(
        <>
          <SkipLink onSkip={() => skipToContent(this)} />
          <Header
            searchHref={attr(this, 'search-href', DEFAULT_SEARCH_HREF)}
            authApiBase={attr(this, 'auth-api-base', DEFAULT_AUTH_API_BASE)}
            cartApiBase={attr(this, 'cart-api-base', DEFAULT_CART_API_BASE)}
            categoriesApiBase={attr(this, 'categories-api-base', DEFAULT_CATEGORIES_API_BASE)}
          />
        </>,
      ),
    );
  }
}

if (!customElements.get('posselect-header')) {
  customElements.define('posselect-header', PosselectHeaderElement);
}
