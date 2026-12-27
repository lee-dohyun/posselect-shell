// 헤더/푸터 전용 CSS. Shadow DOM 안에 <style>로 직접 주입되므로 외부 CSS 파일이 아니라
// JS 문자열로 갖고 다닌다 — 번들 하나(header.js/footer.js)만 로드하면 완결되도록.
//
// var(--color-*)/var(--space-*) 등은 @posselect/ui의 tokens.css가 정의하는 CSS 커스텀
// 프로퍼티다. 커스텀 프로퍼티는 Shadow DOM 경계를 통과해 상속되므로, 호스트 페이지가 이미
// import하고 있는 tokens.css를 그대로 테마 소스로 재사용한다(이 번들이 직접 값을 정의하지 않음).
//
// 소스: claude.ai/design mockups 프로젝트(id 2e00953e-5a16-41a1-be83-8a5cb3910c01)의
// "내비게이션"/"푸터" 컴포넌트 페이지, 2026-08-04 동기화.
export const SHELL_CSS = `
:host { all: initial; display: block; font-family: var(--font-body); color: var(--color-text); }
*, *::before, *::after { box-sizing: border-box; }
a { text-decoration: none; }
/* 화면에는 안 보이고 스크린리더만 읽는 글자. display:none 은 이름 계산에서도 빠진다(gateway#421). */
.sr-only {
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0;
  overflow: hidden; clip-path: inset(50%); white-space: nowrap;
}
[role='dialog']:focus { outline: none; }
/* 본문 바로가기(#179). 포커스를 받을 때만 보이고, fixed 라서 나타나도 헤더가 밀리지 않는다. */
.skip-link {
  position: fixed; top: var(--space-2); left: var(--space-2); z-index: 1002;
  padding: var(--space-3) var(--space-4); border-radius: var(--radius-sm);
  background: var(--color-text); color: var(--color-bg); font-size: 14px; font-weight: 600;
}
.skip-link:not(:focus) { clip-path: inset(50%); width: 1px; height: 1px; padding: 0; overflow: hidden; white-space: nowrap; }
.skip-link:focus { outline: 2px solid var(--color-accent); outline-offset: 2px; }

.site-header { border-bottom: 1px solid var(--color-divider); background: var(--color-bg); }

.site-header-login-ended {
  margin: 0; padding: var(--space-2) var(--space-4); text-align: center; font-size: 13px;
  background: var(--color-neutral-100); color: var(--color-text);
}
.site-header-login-ended a { color: inherit; font-weight: 600; text-decoration: underline; }

.site-header-utility {
  position: relative;
  display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center;
  gap: var(--space-1) var(--space-6);
  padding: var(--space-1) var(--space-6);
  font-size: 12px; color: var(--color-neutral-700);
  border-bottom: 1px solid var(--color-divider);
}
.site-header-utility a,
.site-header-utility button.link {
  display: inline-flex; align-items: center; min-height: 24px;
  white-space: nowrap; word-break: keep-all;
}
.site-header-utility a { color: inherit; text-decoration: none; }
.site-header-utility a:hover { color: var(--color-accent); }
.site-header-utility button.link {
  background: none; border: none; padding: 0; font: inherit; color: inherit; cursor: pointer;
}
.site-header-utility button.link:hover { color: var(--color-accent); }
.site-header-utility span.disabled { color: var(--color-neutral-400); cursor: default; }

.site-header-recent { position: relative; }
.site-header-recent-overlay { position: fixed; inset: 0; z-index: 999; background: transparent; }
.site-header-recent-panel {
  position: absolute; top: calc(100% + var(--space-2)); right: 0; width: 300px;
  max-height: 420px; overflow-y: auto; z-index: 1000;
  background: var(--color-bg); border: 1px solid var(--color-divider); border-radius: var(--radius-sm);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
}
.site-header-recent-panel-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--color-divider);
  font-family: var(--font-heading); font-weight: var(--font-heading-weight); font-size: 13.5px;
}
.site-header-recent-panel-head button {
  border: none; background: none; cursor: pointer; color: var(--color-neutral-700); font: inherit; font-size: 12px;
}
.site-header-recent-panel-head button:hover { color: var(--color-accent); }
.site-header-recent-empty { padding: var(--space-6) var(--space-4); text-align: center; color: var(--color-neutral-700); font-size: 13px; }
.site-header-recent-list { list-style: none; margin: 0; padding: var(--space-2) 0; }
.site-header-recent-list a {
  display: flex; align-items: center; gap: var(--space-3); padding: var(--space-2) var(--space-4); color: var(--color-text);
}
.site-header-recent-list a:hover { background: var(--color-neutral-100); }
.site-header-recent-list img,
.site-header-recent-thumb-empty {
  width: 44px; height: 44px; flex-shrink: 0; border-radius: var(--radius-sm); object-fit: cover;
  background: var(--color-neutral-100);
}
.site-header-recent-name {
  flex: 1; min-width: 0; font-size: 13px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.site-header-recent-price { flex-shrink: 0; font-size: 12.5px; font-weight: 600; color: var(--color-neutral-700); }

.site-header-main {
  display: flex; align-items: center; gap: var(--space-6);
  padding: var(--space-4) var(--space-6);
}
.site-header-category-toggle {
  display: flex; flex-shrink: 0; align-items: center; gap: 6px;
  height: 40px; padding: 0 var(--space-3); border: 1px solid var(--color-divider); border-radius: var(--radius-sm);
  background: none; cursor: pointer; font: inherit; font-size: 13.5px; color: var(--color-text);
}
.site-header-category-toggle:hover, .site-header-category-toggle[aria-expanded='true'] {
  border-color: var(--color-accent); color: var(--color-accent);
}
.site-header-logo-link { display: flex; flex-shrink: 0; align-items: center; min-height: 24px; }
.site-header-logo { height: 26px; width: auto; display: block; }
/* min-width: 0 overrides the flex item default (min-width: auto), which would
   otherwise size this to its content's min-content width and force the row to
   overflow instead of shrinking — that overflow was pushing .site-header-actions
   off-screen on narrow viewports. */
.site-header-search { position: relative; flex: 1; min-width: 0; max-width: 520px; }
.site-header-search-box {
  display: flex; align-items: center; height: 52px; min-width: 0;
  border: 1.5px solid var(--color-accent); border-radius: var(--radius-sm);
}
.site-header-search-box input {
  border: none; height: 100%; flex: 1; min-width: 0; font-size: 14px; padding: 0 var(--space-3) 0 var(--space-4);
  background: transparent; color: var(--color-text); font-family: inherit;
}
.site-header-search-box input:focus-visible { outline: none; }
.site-header-search-box:has(input:focus-visible) { outline: 2px solid var(--color-accent); outline-offset: 2px; }
.site-header-search-clear {
  border: none; background: none; height: 100%; width: 32px; flex-shrink: 0; cursor: pointer;
  color: var(--color-neutral-700); font-size: 18px; line-height: 1;
  display: flex; align-items: center; justify-content: center; padding: 0;
}
.site-header-search-clear:hover { color: var(--color-accent); }
.site-header-search-submit {
  border: none; height: 100%; width: 48px; min-width: 48px; min-height: 48px; flex-shrink: 0; cursor: pointer;
  background: var(--color-accent); color: var(--color-bg);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  display: flex; align-items: center; justify-content: center;
}
.site-header-search-submit:hover { background: var(--color-accent-600); }
.site-header-search-dropdown {
  position: absolute; top: calc(100% + 4px); left: 0; right: 0; z-index: 1000;
  max-height: 420px; overflow-y: auto;
  background: var(--color-bg); border: 1px solid var(--color-divider); border-radius: var(--radius-sm);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
}
.site-header-search-section + .site-header-search-section { border-top: 1px solid var(--color-divider); }
.site-header-search-dropdown-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: var(--space-2) var(--space-4); font-size: 12px; font-weight: 600;
  color: var(--color-neutral-700); background: var(--color-neutral-100);
}
.site-header-search-dropdown-head button {
  border: none; background: none; cursor: pointer; color: var(--color-neutral-700); font: inherit; font-size: 11px; padding: 0;
}
.site-header-search-dropdown-head button:hover { color: var(--color-accent); }
.site-header-search-dropdown-list { list-style: none; margin: 0; padding: 0; }
.site-header-search-dropdown-list li {
  display: flex; align-items: center; min-width: 0;
}
.site-header-search-dropdown-list li.active,
.site-header-search-dropdown-list li:hover { background: var(--color-neutral-100); }
.site-header-search-recent-term {
  flex: 1; min-width: 0; border: none; background: none; cursor: pointer; text-align: left;
  padding: var(--space-2) var(--space-4); font: inherit; font-size: 13px; color: var(--color-text);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.site-header-search-recent-remove {
  border: none; background: none; cursor: pointer; color: var(--color-neutral-700);
  width: 32px; height: 32px; flex-shrink: 0; font-size: 16px; line-height: 1;
}
.site-header-search-recent-remove:hover { color: var(--color-accent); }
.site-header-search-suggestion {
  display: flex; align-items: center; gap: var(--space-3); width: 100%; min-width: 0;
  padding: var(--space-2) var(--space-4); color: var(--color-text); font-size: 13px;
}
.site-header-search-suggestion-badge {
  flex-shrink: 0; font-size: 10px; font-weight: 600; padding: 2px 6px; border-radius: var(--radius-sm);
  background: var(--color-accent-100); color: var(--color-accent-800);
}
.site-header-search-suggestion-thumb,
.site-header-search-suggestion-thumb-empty {
  width: 32px; height: 32px; flex-shrink: 0; border-radius: var(--radius-sm); object-fit: cover;
  background: var(--color-neutral-100);
}
.site-header-search-suggestion-name {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.site-header-search-suggestion-price {
  flex-shrink: 0; font-size: 12px; font-weight: 600; color: var(--color-neutral-700);
}
.site-header-search-empty {
  padding: var(--space-4); text-align: center; color: var(--color-neutral-700); font-size: 13px; margin: 0;
}

.site-header-actions { display: flex; flex-shrink: 0; gap: 4px; margin-left: auto; }
.site-header-action {
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  width: 56px; height: 52px; border: none; background: none; cursor: pointer;
  font-size: 10px; color: var(--color-neutral-700); text-decoration: none; font-family: inherit;
}
.site-header-action:hover, .site-header-action:focus-visible { color: var(--color-accent); }
.site-header-action svg { display: block; }
.site-header-action-icon {
  position: relative; display: inline-flex; align-items: center; justify-content: center;
  width: 20px; height: 20px; flex-shrink: 0;
}
.site-header-action:disabled { cursor: default; opacity: 0.45; }
.site-header-action:disabled:hover { color: var(--color-neutral-700); }
/* 배지가 아이콘 중심을 가리지 않도록 아이콘 상자 우상단 바깥으로 빼 둔다(posselect-shell#177). */
.site-header-action-badge {
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 10px; font-weight: 600; line-height: 1; letter-spacing: 0.01em;
  background: var(--color-accent-100); color: var(--color-accent-800);
  border: 1px solid var(--color-bg);
  position: absolute; top: -8px; left: calc(100% - 5px); padding: 0 4px;
  min-width: 16px; height: 16px; text-align: center; border-radius: 999px;
  white-space: nowrap; pointer-events: none;
}

/* 알림 패널(posselect-shell#79). 최근 본 상품 패널과 같은 모양이지만 액션 버튼 아래에 붙는다.
   버튼 기준 오른쪽 정렬이라 좁은 화면에서는 왼쪽이 뷰포트 밖으로 나간다 — 768px 이하에서는
   .site-header-main 기준으로 좌우를 채운다(아래 미디어 쿼리). */
.site-header-notify { position: relative; display: flex; }
.site-header-notify-panel {
  position: absolute; top: calc(100% + var(--space-2)); right: 0; width: 320px;
  max-height: 420px; overflow-y: auto; z-index: 1000;
  background: var(--color-bg); border: 1px solid var(--color-divider); border-radius: var(--radius-sm);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
}
.site-header-notify-list { list-style: none; margin: 0; padding: 0; }
.site-header-notify-list li + li { border-top: 1px solid var(--color-divider); }
.site-header-notify-list a,
.site-header-notify-list button {
  display: flex; flex-direction: column; gap: 2px; width: 100%; min-width: 0;
  padding: var(--space-3) var(--space-4); border: none; background: none; cursor: pointer;
  font: inherit; text-align: left; color: var(--color-text);
}
.site-header-notify-list a:hover,
.site-header-notify-list button:hover { background: var(--color-neutral-100); }
.site-header-notify-list li.read a,
.site-header-notify-list li.read button { color: var(--color-neutral-700); cursor: default; }
.site-header-notify-list li.read a { cursor: pointer; }
.site-header-notify-toolbar {
  display: flex; align-items: center; justify-content: flex-end;
  padding: var(--space-2) var(--space-4); border-bottom: 1px solid var(--color-divider);
  font-size: 12px; color: var(--color-neutral-700);
}
.site-header-notify-filter {
  display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;
}
.site-header-notify-error {
  display: flex; flex-direction: column; align-items: center; gap: var(--space-2);
  padding: var(--space-4);
}
.site-header-notify-error .site-header-recent-empty { padding: 0; margin: 0; }
.site-header-notify-retry {
  border: 1px solid var(--color-divider); border-radius: var(--radius-sm); background: var(--color-bg);
  color: var(--color-text); font: inherit; font-size: 12px; padding: 6px 12px; cursor: pointer;
}
.site-header-notify-retry:hover { border-color: var(--color-accent); color: var(--color-accent); }
.site-header-notify-meta {
  display: flex; align-items: center; justify-content: space-between; gap: var(--space-2);
}
.site-header-notify-type {
  display: inline-flex; align-items: center; font-size: 10px; font-weight: 600;
  padding: 1px 6px; border-radius: var(--radius-sm);
  background: var(--color-neutral-100); color: var(--color-neutral-700);
}
.site-header-notify-list li:not(.read) .site-header-notify-type {
  background: var(--color-accent-100); color: var(--color-accent-800);
}
.site-header-notify-title { display: flex; align-items: center; gap: var(--space-2); font-size: 13.5px; font-weight: 600; }
.site-header-notify-list li.read .site-header-notify-title { font-weight: 400; }
.site-header-notify-dot {
  width: 6px; height: 6px; flex-shrink: 0; border-radius: 50%; background: var(--color-accent);
}
.site-header-notify-body { font-size: 12.5px; color: var(--color-neutral-700); overflow-wrap: anywhere; }
.site-header-notify-time { font-size: 11px; color: var(--color-neutral-700); }
.site-header-notify-footer {
  border-top: 1px solid var(--color-divider); text-align: center;
}
.site-header-notify-footer a {
  display: block; padding: var(--space-3) var(--space-4);
  font-size: 12.5px; font-weight: 600; color: var(--color-neutral-700);
}
.site-header-notify-footer a:hover,
.site-header-notify-footer a:focus-visible { color: var(--color-accent); background: var(--color-neutral-100); }

.site-header-categories {
  display: flex; align-items: center; gap: var(--space-6);
  padding: 0 var(--space-6); font-size: 13.5px;
  border-top: 1px solid var(--color-divider); overflow-x: auto;
}
.site-header-categories a {
  display: inline-flex; align-items: center; min-height: 24px;
  white-space: nowrap; word-break: keep-all; color: var(--color-neutral-700); text-decoration: none;
  padding: var(--space-3) 0; border-bottom: 2px solid transparent; margin-bottom: -1px;
}
.site-header-categories a:hover { color: var(--color-accent-900); }
.site-header-categories a[aria-current='page'] {
  font-weight: 600; color: var(--color-accent-900); border-bottom-color: var(--color-accent);
}
.site-header-categories a.highlight { color: var(--color-highlight-700); font-weight: 600; }

/* 쿠팡의 좌측 "카테고리" 플라이아웃과 동일한 패턴: 오버레이로 배경을 덮고, 고정폭 패널을
   헤더 아래쪽에서 화면 하단까지 채운다. 모바일/데스크톱 공통 마크업이라 미디어쿼리 없이도
   그대로 동작한다. */
.site-header-category-overlay {
  position: fixed; inset: 0; background: rgba(0, 0, 0, 0.4); z-index: 1000;
}
.site-header-category-panel {
  position: fixed; top: 0; left: 0; bottom: 0; width: min(320px, 84vw);
  background: var(--color-bg); z-index: 1001; overflow-y: auto;
  box-shadow: 2px 0 12px rgba(0, 0, 0, 0.15);
  display: flex; flex-direction: column;
}
.site-header-category-panel-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: var(--space-4) var(--space-5); border-bottom: 1px solid var(--color-divider);
  font-family: var(--font-heading); font-weight: var(--font-heading-weight); font-size: 15px;
}
.site-header-category-panel-head button {
  border: none; background: none; cursor: pointer; color: var(--color-neutral-700);
  display: flex; align-items: center; justify-content: center; min-width: 24px; min-height: 24px;
}
.site-header-category-panel-list { list-style: none; margin: 0; padding: var(--space-2) 0; }
.site-header-category-panel-list li.empty {
  padding: var(--space-4) var(--space-5); color: var(--color-neutral-700); font-size: 13px;
}
.site-header-category-panel-list a {
  display: flex; align-items: center; justify-content: space-between;
  padding: var(--space-3) var(--space-5); color: var(--color-text); font-size: 14px;
}
.site-header-category-panel-list a:hover { background: var(--color-neutral-100); color: var(--color-accent); }
.site-header-category-panel-children { list-style: none; margin: 0; padding: 0 0 var(--space-2); }
.site-header-category-panel-children a {
  padding: var(--space-2) var(--space-5) var(--space-2) calc(var(--space-5) + var(--space-4));
  color: var(--color-neutral-700); font-size: 13px;
}
.site-header-category-panel-children a:hover { background: var(--color-neutral-100); color: var(--color-accent); }

@media (max-width: 768px) {
  .site-header-utility { gap: var(--space-1) var(--space-4); padding: var(--space-1) var(--space-4); font-size: 11px; }
  /* 최근 본 상품 패널도 알림 패널과 동일하게 헤더 줄 좌우에 맞춘다(320~375px 오버플로우 방지). */
  .site-header-recent { position: static; }
  .site-header-recent-panel { left: var(--space-4); right: var(--space-4); width: auto; top: 100%; max-width: calc(100vw - var(--space-8)); }
  .site-header-main { padding: var(--space-3) var(--space-4); gap: var(--space-3); }
  /* 아이콘만 남기되 글자는 스크린리더 이름으로 남긴다. */
  .site-header-action span.label {
    position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
  }
  .site-header-action { width: 48px; min-width: 48px; height: 48px; min-height: 48px; }
  .site-header-action-badge { top: -10px; }
  /* 패널을 버튼이 아니라 헤더 줄 전체에 맞춘다 — 버튼 기준 320px 은 375px 화면에서 왼쪽으로 넘친다. */
  .site-header-main { position: relative; }
  .site-header-notify { position: static; }
  .site-header-notify-panel { left: var(--space-4); right: var(--space-4); width: auto; top: 100%; }
  .site-header-category-toggle-label { display: none; }
  .site-header-category-toggle { width: 40px; padding: 0; justify-content: center; }
}

/* 480px은 @posselect/ui tokens.css의 "Responsive layer"와 공유하는 두 번째 브레이크포인트다
   (768px과 마찬가지로 두 저장소가 같이 움직여야 함).

   이 아래에서 .site-header-main은 한 줄에 들어갈 수가 없다: 좌우 패딩(27.2) + 카테고리
   토글(40) + 로고(~95) + 액션 4개(4×40 + gap 3×4 = 172) + gap 3개(30.6) = 364.8px이라,
   검색창이 자기 최소폭(검색 버튼 48px는 flex-shrink:0라 더 못 줄어듦)을 확보하려면
   뷰포트가 약 416px은 돼야 한다. 그 아래에서는 검색창이 버튼만 남게 찌그러지면서 액션
   아이콘을 밀어내 페이지 전체가 가로 스크롤됐다(375px에서 3px 초과 확인, 2026-08-13).

   해결: 이 구간에서만 검색창을 둘째 줄 전체 폭으로 내린다(국내 커머스 모바일 헤더 관례).
   order:3으로 마지막에 배치 + flex-basis:100%로 강제 줄바꿈. 첫 줄은 토글+로고+액션만
   남아 375px 기준 354.6px으로 들어간다. 320px처럼 그보다도 좁으면 flex-wrap 덕분에
   액션이 한 줄 더 내려갈 뿐 가로 스크롤은 생기지 않는다. */
@media (max-width: 480px) {
  /* 로그인 확인이 끝나면 링크가 늘어 두 줄로 바뀌면서 본문을 23px 밀었다(#174). 한 줄을 유지하도록
     아래 아이콘 줄에도 있는 마이페이지(이름 바로 뒤 링크)를 여기서만 빼고, 남는 폭을 넘는 이름은 줄임표로 자른다. */
  .site-header-utility { flex-wrap: nowrap; white-space: nowrap; column-gap: var(--space-3); }
  .site-header-utility > span:first-child + a { display: none; }
  .site-header-utility > span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .site-header-main { flex-wrap: wrap; row-gap: var(--space-3); column-gap: 6px; padding: var(--space-2) 8px; }
  .site-header-actions { gap: 0; }
  .site-header-search { order: 3; flex-basis: 100%; max-width: none; }
  /* 360px 에서도 토글(40) + 로고(94) + 액션 4개(192) 가 한 줄에 들어가도록 로고를 맞춘다. */
  .site-header-logo { height: 20px; }
}

.site-footer { border-top: 1px solid var(--color-divider); background: var(--color-bg); font-size: 13px; }
.site-footer-top {
  display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-8);
  padding: var(--space-8) var(--space-6); border-bottom: 1px solid var(--color-divider);
  flex-wrap: wrap;
}
.site-footer-biz { max-width: 320px; }
.site-footer-biz-info { font-size: 13px; line-height: 1.7; color: var(--color-neutral-700); }
.site-footer-links { display: flex; gap: var(--space-8); flex-wrap: wrap; }
.site-footer-links-group-title {
  font-family: var(--font-heading); font-weight: var(--font-heading-weight);
  font-size: 14px; margin-bottom: var(--space-3);
}
.site-footer-cs-phone {
  font-family: var(--font-heading); font-weight: var(--font-heading-weight);
  font-size: 20px; color: var(--color-accent-900);
}
.site-footer-cs-hours { font-size: 12px; color: var(--color-neutral-700); margin-top: 4px; }
.site-footer-links-group { display: flex; flex-direction: column; gap: 2px; font-size: 13px; }
.site-footer-links-group a {
  display: inline-flex; align-items: center; align-self: flex-start; min-width: 24px; min-height: 24px;
  color: var(--color-neutral-700); text-decoration: none;
}
.site-footer-links-group a:hover { color: var(--color-accent); }
.site-footer-links-group a.strong { color: var(--color-text); font-weight: 600; }
.site-footer-bottom {
  display: flex; justify-content: space-between; align-items: center; gap: var(--space-4);
  padding: var(--space-4) var(--space-6); flex-wrap: wrap;
}
.site-footer-copyright { font-size: 11px; color: var(--color-neutral-700); }

@media (max-width: 768px) {
  .site-footer-top { padding: var(--space-6) var(--space-4); gap: var(--space-6); }
  .site-footer-links { gap: var(--space-6); width: 100%; }
  .site-footer-bottom { padding: var(--space-4); justify-content: flex-start; }
}
`;

/**
 * 푸터 스크립트가 호스트 문서에 넣는 CSS. 본문이 비어 있거나 짧은 동안에도 푸터를 첫 화면 아래에서 시작시킨다.
 *
 * 본문을 브라우저에서 채우는 화면은 푸터가 먼저 첫 화면 가운데에 그려졌다가 본문이 오면 밀려난다(#174).
 * 폭 0 · 높이 100vh 인 float 을 세우고 푸터가 그것을 비켜 가게(clear) 한다. body 에 min-height 나 flex 를
 * 주는 방법과 달리 본문 요소의 폭·여백 계산을 바꾸지 않고, 푸터 높이를 숫자로 적어 둘 필요도 없다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/174}
 */
export const FOOTER_DOCUMENT_CSS = `
body:has(> posselect-footer)::before { content: ''; float: left; width: 0; height: 100vh; }
posselect-footer { display: block; clear: left; }
`;
