import {
  EMPTY_REQUEST_LOG_FILTERS,
  isValidUserId,
  requestLogFilterError,
  requestStatusColor,
  toRequestLogQuery,
} from '../../src/lib/requestLogs';

describe('toRequestLogQuery', () => {
  it('빈 필터는 조건이 하나도 없다', () => {
    expect(toRequestLogQuery(EMPTY_REQUEST_LOG_FILTERS)).toEqual({
      from: undefined,
      to: undefined,
      ip: undefined,
      userId: undefined,
      statusGroup: undefined,
      path: undefined,
    });
  });

  it('값이 있는 조건만 채우고 앞뒤 공백을 지우며 사용자 ID는 숫자로 바꾼다', () => {
    expect(
      toRequestLogQuery({
        from: '2026-12-01',
        to: '2026-12-18',
        ip: ' 203.0.113.7 ',
        userId: ' 7 ',
        statusGroup: '4',
        path: ' /admin ',
      }),
    ).toEqual({
      from: '2026-12-01',
      to: '2026-12-18',
      ip: '203.0.113.7',
      userId: 7,
      statusGroup: '4',
      path: '/admin',
    });
  });

  it('공백뿐인 값은 조건에서 뺀다', () => {
    const query = toRequestLogQuery({ ...EMPTY_REQUEST_LOG_FILTERS, ip: '  ', path: ' ', userId: ' ' });
    expect(query.ip).toBeUndefined();
    expect(query.path).toBeUndefined();
    expect(query.userId).toBeUndefined();
  });
});

describe('requestLogFilterError', () => {
  it('사용자 ID가 양의 정수가 아니면 오류 문구를 준다', () => {
    for (const userId of ['0', '-1', '1.5', 'abc']) {
      expect(requestLogFilterError({ ...EMPTY_REQUEST_LOG_FILTERS, userId })).not.toBeNull();
    }
    expect(requestLogFilterError({ ...EMPTY_REQUEST_LOG_FILTERS, userId: '12' })).toBeNull();
    expect(isValidUserId('007')).toBe(false);
  });

  it('IP 45자·경로 2048자를 넘으면 오류 문구를 준다', () => {
    expect(requestLogFilterError({ ...EMPTY_REQUEST_LOG_FILTERS, ip: 'a'.repeat(45) })).toBeNull();
    expect(requestLogFilterError({ ...EMPTY_REQUEST_LOG_FILTERS, ip: 'a'.repeat(46) })).not.toBeNull();
    expect(requestLogFilterError({ ...EMPTY_REQUEST_LOG_FILTERS, path: '/'.repeat(2049) })).not.toBeNull();
  });

  it('빈 필터는 오류가 없다', () => {
    expect(requestLogFilterError(EMPTY_REQUEST_LOG_FILTERS)).toBeNull();
  });
});

describe('requestStatusColor', () => {
  it('2xx success, 3xx default, 4xx warning, 5xx error', () => {
    expect(requestStatusColor(200)).toBe('success');
    expect(requestStatusColor(204)).toBe('success');
    expect(requestStatusColor(301)).toBe('default');
    expect(requestStatusColor(404)).toBe('warning');
    expect(requestStatusColor(429)).toBe('warning');
    expect(requestStatusColor(500)).toBe('error');
    expect(requestStatusColor(502)).toBe('error');
  });
});
