import { ApiError } from '../../src/api/client';
import {
  expectedDateLabel,
  forecastAmounts,
  forecastError,
  goalProgress,
  toGoalAmount,
} from '../../src/lib/dividendForecast';
import { dividendForecast } from '../fixtures';

describe('forecastAmounts', () => {
  const data = dividendForecast();
  const items = data.months.flatMap((m) => m.items);

  it('세전은 서버의 상태별 합계를 그대로 쓴다', () => {
    expect(forecastAmounts(data.total, items, 'pre')).toEqual({
      PAID: 36100,
      CONFIRMED: 20000,
      ESTIMATED: 10000,
      total: 66100,
    });
  });

  it('세후는 items의 세후 금액을 상태별로 더한다', () => {
    expect(forecastAmounts(data.total, items, 'after')).toEqual({
      PAID: 30541,
      CONFIRMED: 17000,
      ESTIMATED: 8460,
      total: 56001,
    });
  });

  it('배당이 없는 달은 모두 0이다', () => {
    const empty = data.months[5];
    expect(forecastAmounts(empty, empty.items, 'after')).toEqual({ PAID: 0, CONFIRMED: 0, ESTIMATED: 0, total: 0 });
  });
});

describe('goalProgress', () => {
  it('못 채웠으면 모자라는 금액을 주고, 달성률은 소수 1자리 아래를 버린다', () => {
    expect(goalProgress('4666', '10000')).toEqual({ percent: 46.6, reached: false, difference: 5334 });
    expect(goalProgress('999999', '1000000')).toMatchObject({ percent: 99.9, reached: false, difference: 1 });
  });

  it('100%를 넘으면 넘는 금액을 준다', () => {
    expect(goalProgress('125000', '100000')).toEqual({ percent: 125, reached: true, difference: 25000 });
    expect(goalProgress('100000', '100000')).toEqual({ percent: 100, reached: true, difference: 0 });
  });

  it('예상 배당이 0원이면 0%', () => {
    expect(goalProgress('0', '100000')).toEqual({ percent: 0, reached: false, difference: 100000 });
  });
});

describe('toGoalAmount', () => {
  it('0이나 빈 값은 저장하지 않고, 앞의 0은 지운다', () => {
    expect(toGoalAmount('')).toBeNull();
    expect(toGoalAmount('000')).toBeNull();
    expect(toGoalAmount('007000')).toBe('7000');
    expect(toGoalAmount('999999999999')).toBe('999999999999');
  });
});

describe('expectedDateLabel', () => {
  it('추정 지급일은 월·일만 "쯤"으로 보인다', () => {
    expect(expectedDateLabel('2027-01-05')).toBe('예상 1월 5일쯤');
  });
});

describe('forecastError', () => {
  it('배포 전 서버의 404만 쉬운 말로 바꾼다', () => {
    const missingRoute = new ApiError(404, 'Cannot GET /balance/dividend-forecast');
    expect((forecastError(missingRoute) as Error).message).toContain('아직 준비 중이에요');
    const missingRate = new ApiError(404, '배당 환산에 쓸 USD 환율 정보가 없습니다.');
    expect(forecastError(missingRate)).toBe(missingRate);
  });
});
