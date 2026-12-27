// CRA(eslint-config-react-app)가 빌드 중에 하던 검사를 대신한다. CI는 경고도 실패로 처리한다(--max-warnings 0).
import js from '@eslint/js';
import importPlugin from 'eslint-plugin-import';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// primary 색 hex는 src/lib/brandColors.ts에서만 쓴다 (색 변경 지점을 한 곳으로 유지). 대소문자는 구분하지 않는다.
const PRIMARY_HEX = '#(1B7F5C|4CC79A)';
const PRIMARY_HEX_MESSAGE = 'primary 색 hex는 src/lib/brandColors.ts에서만 쓴다. 컴포넌트는 primary.main 또는 color="primary"를 쓴다.';
const noPrimaryHex = [
  {
    selector: `Literal[value=/${PRIMARY_HEX}/i]`,
    message: PRIMARY_HEX_MESSAGE,
  },
  {
    selector: `TemplateElement[value.raw=/${PRIMARY_HEX}/i]`,
    message: PRIMARY_HEX_MESSAGE,
  },
];

// XSS 경로가 되는 HTML 삽입 API. 서버·외부 API·사용자 데이터는 React 텍스트로 그려 이스케이프되게 한다.
const noHtmlInjection = [
  {
    selector: 'JSXAttribute[name.name=/^(dangerouslySetInnerHTML|srcDoc)$/]',
    message: 'dangerouslySetInnerHTML / srcDoc은 쓰지 않는다. 데이터는 React 텍스트로 그린다.',
  },
  {
    selector: 'AssignmentExpression[left.type="MemberExpression"][left.property.name=/^(innerHTML|outerHTML)$/]',
    message: 'innerHTML / outerHTML 대입은 쓰지 않는다. 데이터는 React 텍스트로 그린다.',
  },
  {
    selector: 'CallExpression[callee.type="MemberExpression"][callee.property.name="insertAdjacentHTML"]',
    message: 'insertAdjacentHTML은 쓰지 않는다. 데이터는 React 텍스트로 그린다.',
  },
  {
    selector:
      'CallExpression[callee.type="MemberExpression"][callee.object.name="document"][callee.property.name=/^(write|writeln)$/]',
    message: 'document.write는 쓰지 않는다.',
  },
];

export default tseslint.config(
  { ignores: ['build', 'node_modules', 'coverage'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node, ...globals.vitest },
    },
    plugins: {
      'react-hooks': reactHooks,
      import: importPlugin,
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'import/first': 'error',
      'import/no-duplicates': 'warn',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-syntax': ['error', ...noPrimaryHex],
    },
  },
  {
    // 번들에 들어가지 않고 그대로 배포되는 service worker
    files: ['public/sw.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    // HTML 삽입 API 금지는 앱 코드(src/)에만 건다. 테스트는 jsdom DOM을 만들려고 innerHTML을 쓴다.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...noHtmlInjection, ...noPrimaryHex],
    },
  },
  {
    // primary hex의 단일 출처
    files: ['src/lib/brandColors.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...noHtmlInjection],
    },
  },
);
