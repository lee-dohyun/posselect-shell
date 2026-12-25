import { describe, expect, it } from 'vitest';
import {
  buildSearchUrl,
  isAllCategoriesActive,
  isCategoryActive,
  readInitialSearchQuery,
} from './navigation';

describe('navigation helpers', () => {
  it('전체카테고리 활성 상태는 origin/경로가 일치하고 category 쿼리가 없을 때만 true 다', () => {
    expect(isAllCategoriesActive('https://product.posselect.com', 'https://product.posselect.com/')).toBe(true);
    expect(isAllCategoriesActive('https://product.posselect.com/', 'https://product.posselect.com/?category=3')).toBe(false);
    expect(isAllCategoriesActive('https://product.posselect.com', 'https://www.posselect.com/')).toBe(false);
    expect(isAllCategoriesActive('https://product.posselect.com', 'https://product.posselect.com/cart')).toBe(false);
  });

  it('개별 카테고리 활성 상태는 origin/경로와 ?category= 값이 일치해야 true 다', () => {
    expect(isCategoryActive('https://product.posselect.com/?category=3', 'https://product.posselect.com/?category=3')).toBe(true);
    expect(isCategoryActive('https://product.posselect.com/?category=3', 'https://product.posselect.com/?category=4')).toBe(false);
    expect(isCategoryActive('https://product.posselect.com/?category=3', 'https://www.posselect.com/?category=3')).toBe(false);
  });

  it('URL ?q= 초기값 추출과 검색 URL 생성을 처리한다', () => {
    expect(readInitialSearchQuery('https://product.posselect.com/?q=%EB%85%B8%ED%8A%B8%EB%B6%81')).toBe('노트북');
    expect(readInitialSearchQuery('https://product.posselect.com/')).toBe('');
    expect(buildSearchUrl('https://product.posselect.com', '   ')).toBe('https://product.posselect.com');
    expect(buildSearchUrl('https://product.posselect.com', ' 의자 ')).toBe('https://product.posselect.com?q=%EC%9D%98%EC%9E%90');
  });
});
