import type { PriceSearchItem } from '../api/types';
import { filterBySecurity } from './securityFilter';

/** 시세 조회 이력을 종목명·심볼로 거른다 */
export const filterPriceSearches = (items: PriceSearchItem[], keyword: string): PriceSearchItem[] =>
  filterBySecurity(items, keyword);
