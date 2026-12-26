import React from 'react';
import { Logo } from '@posselect/ui';

// 쇼핑몰 대표 호스트(gateway#369 확정). 푸터의 정적 안내·정책·회사 링크가 비대표 호스트
// (home.posselect.com)로 이동해 불필요한 301 리다이렉트(RTT +1)를 유발하지 않도록 통일한다.
const HOME_URL = 'https://www.posselect.com';

/**
 * 완전 정적인 Footer 위젯 — fetch 없음, 항상 동일하게 렌더링된다.
 *
 * 모든 쇼핑몰 내부 안내 링크는 대표 호스트(`www.posselect.com`)를 직접 가리켜
 * 클릭 시 301 리다이렉트 없이 즉시 목적 페이지로 이동하도록 보장한다.
 * 아직 없는 앱·SNS 채널과 쓸 수 없는 결제수단은 표시하지 않는다. 실제로 열리거나 결제가 연동되면 그때 넣는다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/164}
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/178}
 */
export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="site-footer-top">
        <div className="site-footer-biz">
          <Logo size={20} />
          <div className="site-footer-biz-info" style={{ marginTop: 14 }}>
            (주)포스셀렉트 · 대표 홍길동
            <br />
            사업자등록번호 123-45-67890
            <br />
            통신판매업신고 제2026-서울강남-01234호
            <br />
            서울특별시 강남구 테헤란로 123
          </div>
        </div>

        <div className="site-footer-links">
          <div>
            <div className="site-footer-links-group-title">고객센터</div>
            <div className="site-footer-cs-phone">1588-0000</div>
            <div className="site-footer-cs-hours">평일 09:00–18:00 (주말·공휴일 휴무)</div>
            <div className="site-footer-links-group" style={{ marginTop: 14 }}>
              <a href="https://customer.posselect.com/inquiries">1:1 문의</a>
              <a href={`${HOME_URL}/notices`}>공지사항</a>
              <a href={`${HOME_URL}/faq`}>자주 묻는 질문</a>
              <a href={`${HOME_URL}/guide`}>사용 설명서</a>
            </div>
          </div>
          <div>
            <div className="site-footer-links-group-title">이용안내</div>
            <div className="site-footer-links-group">
              <a href={`${HOME_URL}/terms`}>이용약관</a>
              <a href={`${HOME_URL}/privacy`} className="strong">
                개인정보처리방침
              </a>
              <a href={`${HOME_URL}/shipping`}>배송/교환/반품 안내</a>
              <a href={`${HOME_URL}/youth-policy`}>청소년보호정책</a>
              <a href={`${HOME_URL}/safe-trade`}>안전거래센터</a>
            </div>
          </div>
          <div>
            <div className="site-footer-links-group-title">회사</div>
            <div className="site-footer-links-group">
              <a href={`${HOME_URL}/about`}>회사 소개</a>
              <a href={`${HOME_URL}/careers`}>채용</a>
              <a href={`${HOME_URL}/partners`}>입점 문의</a>
              <a href={`${HOME_URL}/ads`}>광고 문의</a>
            </div>
          </div>
        </div>
      </div>

      <div className="site-footer-bottom">
        <div className="site-footer-copyright">© {year} PosSelect Corp. All rights reserved.</div>
      </div>
    </footer>
  );
}
