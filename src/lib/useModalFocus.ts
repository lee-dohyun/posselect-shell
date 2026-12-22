import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * 헤더 패널(전체 카테고리·최근 본 상품·알림)의 키보드 동작.
 *
 * 열리면 초점을 패널로 옮기고, Tab 을 패널 안에서 돌리고, Esc 로 닫고, 닫히면 열었던 버튼으로 초점을
 * 되돌린다. 패널이 Shadow DOM 안에 있어 `document.activeElement` 는 호스트 요소만 가리키므로
 * 패널이 속한 루트(ShadowRoot)의 activeElement 를 쓴다.
 *
 * @see {@link https://github.com/lee-dohyun/gateway/issues/421}
 */
export function useModalFocus(open: boolean, onClose: () => void): RefObject<HTMLDivElement | null> {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const root = panel.getRootNode() as Document | ShadowRoot;
    const opener = root.activeElement as HTMLElement | null;
    panel.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = root.activeElement;
      const outside = !active || !panel.contains(active);
      if (e.shiftKey && (outside || active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (outside || active === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      opener?.focus();
    };
  }, [open]);

  return panelRef;
}
