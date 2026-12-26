const NON_CONTENT_TAGS = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'LINK', 'NEXT-ROUTE-ANNOUNCER', 'POSSELECT-HEADER', 'POSSELECT-FOOTER']);

/**
 * 본문 바로가기가 옮겨 갈 요소를 찾는다.
 *
 * 호스트 화면마다 본문 구조가 달라(`<main>` 이 없는 화면이 있다) 셸이 id 를 약속받을 수 없다.
 * 그래서 `<main>` 을 먼저 찾고, 없으면 헤더 뒤에서 실제로 보이는 첫 형제를 본문으로 본다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/179}
 */
export function findContentTarget(header: Element): HTMLElement | null {
  const main = header.ownerDocument.querySelector<HTMLElement>('main, [role="main"]');
  if (main) return main;
  for (let el = header.nextElementSibling; el; el = el.nextElementSibling) {
    if (NON_CONTENT_TAGS.has(el.tagName) || !(el instanceof HTMLElement) || el.hidden) continue;
    return el;
  }
  return null;
}

/**
 * 포커스를 본문 시작점으로 옮긴다. 다음 Tab 이 본문의 첫 요소로 가게 하기 위함이다.
 *
 * tabindex 와 outline 은 포커스가 떠나면 되돌린다 — 남겨 두면 본문 빈 곳을 클릭할 때마다
 * 본문 전체가 포커스를 받는다. 호스트가 이미 지정한 tabindex 는 건드리지 않는다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/posselect-shell/issues/179}
 */
export function skipToContent(header: Element): boolean {
  const target = findContentTarget(header);
  if (!target) return false;
  if (!target.hasAttribute('tabindex')) {
    const previousOutline = target.style.outline;
    target.setAttribute('tabindex', '-1');
    target.style.outline = 'none';
    target.addEventListener(
      'blur',
      () => {
        target.removeAttribute('tabindex');
        target.style.outline = previousOutline;
      },
      { once: true },
    );
  }
  target.focus();
  return true;
}
