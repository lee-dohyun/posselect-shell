import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Header } from './Header';
import { Footer } from './Footer';

const CANONICAL_STORE_ORIGIN = 'https://www.posselect.com';
const LEGACY_STORE_HOST = 'home.posselect.com';

/**
 * HTML 문자열에서 모든 앵커(`<a>`) 요소의 텍스트와 `href` 속성을 추출한다.
 *
 * 공통 헤더·푸터가 비대표 호스트(`home.posselect.com`) 링크를 렌더링하지 않고
 * 대표 호스트(`www.posselect.com`)로 통일됐는지 검증하기 위해 사용한다.
 *
 * @author leedohyun
 * @since 2026-12-22
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/164}
 */
function extractLinks(html: string): { text: string; href: string | null }[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(doc.querySelectorAll('a')).map((anchor) => ({
    text: (anchor.textContent ?? '').trim(),
    href: anchor.getAttribute('href'),
  }));
}

describe('공통 셸 대표 호스트(www.posselect.com) 링크 계약', () => {
  describe('Header', () => {
    const renderHeaderHtml = () =>
      renderToStaticMarkup(
        React.createElement(Header, {
          searchHref: 'https://product.posselect.com',
          categoriesApiBase: 'https://product.posselect.com',
          authApiBase: 'https://customer.posselect.com',
          cartApiBase: 'https://product.posselect.com',
        }),
      );

    it('좌상단 로고 링크는 대표 호스트(https://www.posselect.com)로 고정된다', () => {
      const doc = new DOMParser().parseFromString(renderHeaderHtml(), 'text/html');
      const logoLink = doc.querySelector('a.site-header-logo-link');

      expect(logoLink).not.toBeNull();
      expect(logoLink?.getAttribute('href')).toBe(CANONICAL_STORE_ORIGIN);
    });

    it('비대표 호스트(home.posselect.com) 링크를 하나도 렌더링하지 않는다', () => {
      const links = extractLinks(renderHeaderHtml());
      const legacyLinks = links.filter((link) => link.href?.includes(LEGACY_STORE_HOST));

      expect(legacyLinks).toEqual([]);
    });

    it('고객센터는 www FAQ, 비로그인 주문조회는 guest-order 를 가리키고 전체카테고리에 하드코딩 aria-current 를 두지 않는다', () => {
      const html = renderHeaderHtml();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const links = extractLinks(html);

      expect(links.find((link) => link.text === '고객센터')?.href).toBe(`${CANONICAL_STORE_ORIGIN}/faq`);
      expect(links.find((link) => link.text === '주문조회')?.href).toBe('https://product.posselect.com/guest-order');

      const allCat = Array.from(doc.querySelectorAll('nav.site-header-categories a')).find(
        (anchor) => anchor.textContent?.trim() === '전체카테고리',
      );
      expect(allCat?.getAttribute('aria-current')).toBeNull();
    });
  });

  describe('Footer', () => {
    const renderFooterLinks = () => extractLinks(renderToStaticMarkup(React.createElement(Footer)));

    it('쇼핑몰 안내·정책·회사 링크 12건이 모두 대표 호스트(https://www.posselect.com)를 가리킨다', () => {
      const links = renderFooterLinks();
      const expectedStoreLinks: [string, string][] = [
        ['공지사항', `${CANONICAL_STORE_ORIGIN}/notices`],
        ['자주 묻는 질문', `${CANONICAL_STORE_ORIGIN}/faq`],
        ['사용 설명서', `${CANONICAL_STORE_ORIGIN}/guide`],
        ['이용약관', `${CANONICAL_STORE_ORIGIN}/terms`],
        ['개인정보처리방침', `${CANONICAL_STORE_ORIGIN}/privacy`],
        ['배송/교환/반품 안내', `${CANONICAL_STORE_ORIGIN}/shipping`],
        ['청소년보호정책', `${CANONICAL_STORE_ORIGIN}/youth-policy`],
        ['안전거래센터', `${CANONICAL_STORE_ORIGIN}/safe-trade`],
        ['회사 소개', `${CANONICAL_STORE_ORIGIN}/about`],
        ['채용', `${CANONICAL_STORE_ORIGIN}/careers`],
        ['입점 문의', `${CANONICAL_STORE_ORIGIN}/partners`],
        ['광고 문의', `${CANONICAL_STORE_ORIGIN}/ads`],
      ];

      for (const [label, expectedHref] of expectedStoreLinks) {
        const matched = links.find((link) => link.text === label);
        expect(matched, `푸터 링크 "${label}" 누락`).toBeDefined();
        expect(matched?.href, `푸터 링크 "${label}" href 불일치`).toBe(expectedHref);
      }
    });

    it('비대표 호스트(home.posselect.com) 링크를 하나도 렌더링하지 않는다', () => {
      const legacyLinks = renderFooterLinks().filter((link) => link.href?.includes(LEGACY_STORE_HOST));

      expect(legacyLinks).toEqual([]);
    });

    it('고객센터 1:1 문의 링크는 customer /inquiries 경로를 가리킨다', () => {
      const inquiryLink = renderFooterLinks().find((link) => link.text === '1:1 문의');

      expect(inquiryLink?.href).toBe('https://customer.posselect.com/inquiries');
    });

    it('미개설 외부 앱/SNS 링크는 <a> 대신 비활성 span[aria-disabled="true"]로 렌더링한다', () => {
      const html = renderToStaticMarkup(React.createElement(Footer));
      const links = extractLinks(html);
      const bannedHosts = ['apps.apple.com', 'play.google.com', 'instagram.com', 'facebook.com', 'youtube.com'];
      const brokenLinks = links.filter((link) => bannedHosts.some((host) => link.href?.includes(host)));
      expect(brokenLinks).toEqual([]);

      const doc = new DOMParser().parseFromString(html, 'text/html');
      const disabledSpans = doc.querySelectorAll('span[aria-disabled="true"]');
      expect(disabledSpans.length).toBe(5);
    });
  });
});
