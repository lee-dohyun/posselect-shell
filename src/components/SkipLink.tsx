import React from 'react';

/**
 * 키보드 사용자가 매 화면 헤더 메뉴를 지나지 않고 본문으로 가게 하는 링크. 포커스를 받을 때만 보인다.
 *
 * 문서의 첫 Tab 이 되려면 헤더 내용보다 앞에 있어야 해서, `<posselect-header>` 안 맨 앞에 그린다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/179}
 */
export function SkipLink({ onSkip }: { onSkip: () => void }) {
  return (
    <a
      href="#main"
      className="skip-link"
      onClick={(e) => {
        e.preventDefault();
        onSkip();
      }}
    >
      본문 바로가기
    </a>
  );
}
