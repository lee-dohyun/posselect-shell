import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useModalFocus } from './useModalFocus';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Panel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useModalFocus(open, onClose);
  return open
    ? createElement('div', { ref, tabIndex: -1, id: 'panel' },
        createElement('button', { id: 'first' }), createElement('a', { id: 'last', href: '#' }))
    : null;
}

// 실제 헤더처럼 Shadow DOM 안에서 확인한다 - document.activeElement 로는 안쪽 초점을 볼 수 없다.
describe('useModalFocus', () => {
  let host: HTMLElement;
  let shadow: ShadowRoot;
  let root: Root;
  let closed = 0;
  const draw = (open: boolean) =>
    act(() => root.render(createElement(Panel, { open, onClose: () => { closed += 1; } })));
  const tab = (shiftKey = false) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true }));
  const focused = () => shadow.activeElement?.id;

  beforeEach(() => {
    closed = 0;
    host = document.body.appendChild(document.createElement('div'));
    shadow = host.attachShadow({ mode: 'open' });
    const opener = shadow.appendChild(document.createElement('button'));
    opener.id = 'opener';
    root = createRoot(shadow.appendChild(document.createElement('div')));
    opener.focus();
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('열리면 패널로, 닫히면 열었던 버튼으로 초점을 옮긴다', () => {
    draw(true);
    expect(focused()).toBe('panel');
    draw(false);
    expect(focused()).toBe('opener');
  });

  it('Tab 과 Shift+Tab 이 패널 안에서 돈다', () => {
    draw(true);
    tab(true);
    expect(focused()).toBe('last');
    tab();
    expect(focused()).toBe('first');
    tab(true);
    expect(focused()).toBe('last');
  });

  it('Esc 로 닫는다', () => {
    draw(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toBe(1);
  });
});
