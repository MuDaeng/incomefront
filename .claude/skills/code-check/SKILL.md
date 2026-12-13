---
name: code-check
description: Duplicate code check and placement check for the incomefront React app. Run once after finishing a change and before reporting it, or when the user asks for a whole-repo check.
---

# Code check (incomefront)

Run both checks once, after finishing the work and before reporting it, on the touched files and their neighbours. Run them on the whole repo when the user asks. Report in Korean. Ask before refactoring or moving existing code, because shared helpers and moves change several call sites at once.

## Duplicate code check

Look for duplicated source: the same or nearly the same function, expression, `sx` style or JSX block in two or more places. Typical cases here:

- A page re-implementing a helper that already exists in `src/lib/` (`format.ts` `toNumber`/`format*`, `isoDate.ts`, `months.ts`, `periodShift.ts`, `tableSort.ts`/`useTableSort.ts`, `dividendTax.ts` views).
- Sticky security-column styles written inline instead of `src/lib/stickyColumn.ts`, or a security cell drawn without `SecurityLabel`.
- Gain/loss colours picked by hand instead of `ProfitText` / `profitColor`; chart colours instead of `src/lib/chart.ts`.
- The same dialog/form logic in two dialogs (validation like `isPositiveDecimal`, account defaults from `src/lib/account.ts`).
- `fetch`/`request` calls or query keys outside `src/api/queries.ts`.

Report in two groups:

- **확장 가능성 있음 (공통화 대상):** generic logic or UI used, or likely to be used, in several places (formatting, date/period math, sorting, table styles, shared dialog parts). Name each copy (`file:line`), the shared helper or component it should become and where it goes (`src/lib/` for pure logic and hooks, `src/components/` for UI), and whether tests in `test/` cover it.
- **확장 가능성 없음 (유지):** code that only looks alike: a rule specific to one screen, a one-off used in a single place, or similar shapes with different meaning. Say briefly why each stays.

If nothing is duplicated, say so in one line.

## Placement check

Check that each function, component, hook or constant you added or moved fits where it goes, following the folder roles in `CLAUDE.md` (Architecture):

- `src/api/`: backend calls only. Every request goes through a hook in `queries.ts` with a `queryKeys` entry; response types in `types.ts`.
- `src/lib/`: pure, unit-testable logic named by topic (`format.ts` = number/money display, `isoDate.ts` = date strings, `account.ts` = account labels and defaults, `dividendTax.ts` = pre/after-tax views). A file holds only what its name says. Small React hooks shared across pages (`use*.ts`) also live here today.
- `src/components/`: UI and dialogs used by more than one page, or big enough to stand alone (`*Dialog.tsx`, `*Section.tsx`).
- `src/pages/`: one file per route. Logic in a page that has no JSX and could be tested on its own belongs in `src/lib/`.
- Constants with a single source stay there: primary colours in `brandColors.ts`, chart colours in `chart.ts`, enums mirrored from the backend in `account.ts`/`securityCompany.ts`/`clientTokens.ts`.
- Tests mirror the moved file under `test/`.

Put new code in the natural place from the start and mention it in one line of the report. For existing code in the wrong place, report in two groups: **옮기는 게 자연스러움** (`file:line`, where it should go and why) and **지금 위치가 자연스러움 (유지)** (briefly why). If everything fits, say so in one line.
