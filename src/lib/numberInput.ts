/** 금액 입력의 한도: 백엔드 wonAmount(/^\d{1,14}$/, DECIMAL(20, 6)의 정수 자릿수) */
const WON_MAX_DIGITS = 14;

/** 금액 입력을 0 이상 정수 문자열로 정리한다 (콤마·소수점·부호 등 숫자가 아닌 글자는 지움) */
export const sanitizeWon = (input: string): string => input.replace(/\D/g, '').slice(0, WON_MAX_DIGITS);

/** 연도 등 정수 입력: 숫자만, 최대 4자리 */
export const sanitizeInt = (input: string, maxDigits = 4): string => input.replace(/\D/g, '').slice(0, maxDigits);
