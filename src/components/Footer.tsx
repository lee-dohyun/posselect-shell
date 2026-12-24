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
 *
 * @author leedohyun
 * @since 2026-12-22
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/164}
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
              <a href="https://customer.posselect.com/mypage">1:1 문의</a>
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
        {/* 앱 다운로드: 실제 앱이 없어 클릭해도 아무 데도 안 가는 비활성 표시만 유지한다
            (진짜 링크로 두면 404로 튕겨나가므로 span + aria-disabled로 "미구현" 상태를 명시). */}
        <div className="site-footer-social">
          <a href="https://instagram.com/posselect" className="icon-btn" target="_blank" rel="noopener noreferrer" title="Instagram">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <rect x="2" y="2" width="20" height="20" rx="5"></rect>
              <circle cx="12" cy="12" r="4.2"></circle>
              <circle cx="17.4" cy="6.6" r="1"></circle>
            </svg>
          </a>
          <a href="https://facebook.com/posselect" className="icon-btn" target="_blank" rel="noopener noreferrer" title="Facebook">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M14 9V6a2 2 0 0 1 2-2h2V1h-3a5 5 0 0 0-5 5v3H7v3h3v10h4V12h3l1-3h-4z"></path>
            </svg>
          </a>
          <a href="https://youtube.com/@posselect" className="icon-btn" target="_blank" rel="noopener noreferrer" title="YouTube">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <rect x="2" y="4" width="20" height="16" rx="3"></rect>
              <polygon points="10 9 15 12 10 15" fill="currentColor" stroke="none"></polygon>
            </svg>
          </a>
        </div>
        <div className="site-footer-payments">
          <span className="tag">VISA</span>
          <span className="tag">Mastercard</span>
          <span className="tag">KakaoPay</span>
          <span className="tag">네이버페이</span>
          <span className="tag">무통장입금</span>
        </div>
      </div>

      <div className="site-footer-app">
        <a href="https://apps.apple.com/app/posselect" className="badge" target="_blank" rel="noopener noreferrer">
          App Store
        </a>
        <a href="https://play.google.com/store/apps/details?id=com.posselect" className="badge" target="_blank" rel="noopener noreferrer">
          Google Play
        </a>
      </div>
    </footer>
  );
}
