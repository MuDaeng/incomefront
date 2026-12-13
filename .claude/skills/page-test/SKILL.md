---
name: page-test
description: How to write and fix incomefront page tests (test/pages/*.test.tsx) with mockApi, renderPage, fixtures, MUI selects and the x-charts stub. Use when adding or changing a page test.
---

# Page tests (incomefront)

Page tests live in `test/pages/<Page>.test.tsx` and render the real page with the real query hooks, so they cover hooks, query keys and rendering together.

## Mocking the API

- Each file replaces only `request` at the top:
  `vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));`
- Then `mockApi({ 'GET /balance': …, 'PATCH /accounts/1/type': … })` (`test/testUtils.tsx`). A value is a response, a function of the request options, or an `apiError(status, msg)`. Unknown requests fail, so every call the page makes must be listed.
- `requestCalls(method, path)` returns the calls, to assert `query`/`body`.
- Response builders live in `test/fixtures.ts`. When a response type changes, update the builder there.

## Rendering

- `renderPage(ui, { route, path, outletContext })` wraps the app providers, a `MemoryRouter` and the `useLayout()` outlet context.
- MUI selects: `fireEvent.mouseDown(combobox)` then click the `option`. Use `findByRole` when options load async; the `selectOption` helper otherwise.

## Charts and timing

- `vite.config.ts` `test.alias` maps `@mui/x-charts/*` to the stub `test/mocks/xCharts.tsx`: charts need layout that jsdom lacks, so page tests check numbers and text, not charts.
- `testTimeout` is 20 s because page tests render real MUI dialogs.
