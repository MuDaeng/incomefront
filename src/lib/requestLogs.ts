import type { RequestLogStatusGroup } from '../api/types';

/** 한 번에 받는 건수 (백엔드 limit 기본값, 최대 200) */
export const REQUEST_LOG_PAGE_SIZE = 50;

/** 상태 필터 선택지. value는 백엔드 statusGroup과 같다 ('' = 전체) */
export const STATUS_GROUPS: { value: RequestLogStatusGroup; label: string }[] = [
  { value: '2', label: '2xx' },
  { value: '3', label: '3xx' },
  { value: '4', label: '4xx' },
  { value: '5', label: '5xx' },
];

/** 화면 필터. 날짜는 'YYYY-MM-DD'(KST), 빈 문자열이면 조건 없음 */
export interface RequestLogFilters {
  from: string;
  to: string;
  ip: string;
  userId: string;
  statusGroup: RequestLogStatusGroup | '';
  path: string;
}

export const EMPTY_REQUEST_LOG_FILTERS: RequestLogFilters = {
  from: '',
  to: '',
  ip: '',
  userId: '',
  statusGroup: '',
  path: '',
};

/** GET /admin/request-logs 쿼리 중 필터에서 오는 부분 (비어 있는 조건은 undefined) */
export interface RequestLogQuery {
  from?: string;
  to?: string;
  ip?: string;
  userId?: number;
  statusGroup?: RequestLogStatusGroup;
  path?: string;
}

/** 양의 정수 문자열 (백엔드 userId 규칙) */
export const isValidUserId = (value: string): boolean => /^[1-9]\d*$/.test(value.trim());

/** 필터 오류 문구. 없으면 null. (시작일 > 종료일은 서버가 400으로 알려 준다) */
export const requestLogFilterError = (filters: RequestLogFilters): string | null => {
  const userId = filters.userId.trim();
  if (userId && !isValidUserId(userId)) return '사용자 ID는 1 이상의 정수여야 합니다.';
  if (filters.ip.trim().length > 45) return 'IP는 45자 이하여야 합니다.';
  if (filters.path.trim().length > 2048) return '경로는 2048자 이하여야 합니다.';
  return null;
};

/** 필터 → 쿼리. 공백만 있는 값과 빈 값은 뺀다 */
export const toRequestLogQuery = (filters: RequestLogFilters): RequestLogQuery => {
  const userId = filters.userId.trim();
  return {
    from: filters.from || undefined,
    to: filters.to || undefined,
    ip: filters.ip.trim() || undefined,
    userId: userId ? Number(userId) : undefined,
    statusGroup: filters.statusGroup || undefined,
    path: filters.path.trim() || undefined,
  };
};

/** 상태코드 칩 색: 2xx success, 3xx default, 4xx warning, 5xx error (그 밖은 default) */
export const requestStatusColor = (status: number): 'success' | 'default' | 'warning' | 'error' => {
  if (status >= 500 && status < 600) return 'error';
  if (status >= 400) return 'warning';
  if (status >= 200 && status < 300) return 'success';
  return 'default';
};
