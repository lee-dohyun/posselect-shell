import { beforeEach, describe, expect, it } from 'vitest';
import { findContentTarget, skipToContent } from './skipToContent';

const header = () => document.querySelector('posselect-header')!;

describe('본문 바로가기', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('main 이 있으면 main 으로 포커스를 옮기고, 떠나면 tabindex 와 outline 을 되돌린다', () => {
    document.body.innerHTML = '<posselect-header></posselect-header><div>안내</div><main><a href="/x">첫 링크</a></main>';
    const main = document.querySelector('main')!;

    expect(skipToContent(header())).toBe(true);
    expect(document.activeElement).toBe(main);
    expect(main.getAttribute('tabindex')).toBe('-1');

    document.querySelector('a')!.focus();
    expect(main.hasAttribute('tabindex')).toBe(false);
    expect(main.style.outline).toBe('');
  });

  it('main 이 없으면 스크립트와 숨은 요소를 건너뛰고 헤더 다음 본문을 찾는다', () => {
    document.body.innerHTML =
      '<div hidden></div><posselect-header></posselect-header><script></script><template></template><div hidden></div><section id="c"></section><posselect-footer></posselect-footer>';

    expect(findContentTarget(header())?.id).toBe('c');
  });

  it('본문이 아직 없으면 푸터를 본문으로 잡지 않는다', () => {
    document.body.innerHTML = '<posselect-header></posselect-header><script></script><posselect-footer></posselect-footer>';

    expect(skipToContent(header())).toBe(false);
  });

  it('호스트가 지정한 tabindex 는 지우지 않는다', () => {
    document.body.innerHTML = '<posselect-header></posselect-header><main tabindex="0"></main><a href="/x">x</a>';
    skipToContent(header());
    document.querySelector('a')!.focus();

    expect(document.querySelector('main')!.getAttribute('tabindex')).toBe('0');
  });
});
