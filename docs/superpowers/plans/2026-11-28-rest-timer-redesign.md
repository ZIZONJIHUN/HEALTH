# 휴식 타이머 다시 그리기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 루틴 재생 중 휴식 타이머를 화면 전체를 덮는 원형 카운트다운(시간 칩·±10초·다음 운동·건너뛰기)으로 바꾸고, 기본 꺼짐인 "영상이 끝나면 휴식 자동 시작" 설정을 더한다.

**Architecture:** 시간 계산(`restTimer.ts`)과 `useRestRun` 은 그대로 두고, 판단은 순수 함수로 더한다(`restFraction`, `autoStartsRest`). 설정 저장은 `routines.ts` 에, 화면은 새 `RestOverlay.tsx` 에 둔다. `ShortsFeed` 가 오버레이를 피드 최상위에 `fixed inset-0` 으로 그리고, 영상 끝(`handleEnded`)에서 자동 시작을 건다.

**Tech Stack:** Next.js(App Router) · React 19 · TypeScript · Tailwind(globals.css 토큰) · Vitest · Playwright

**Spec:** `docs/superpowers/specs/2026-11-28-rest-timer-redesign-design.md`

## Global Constraints

- 색은 `globals.css` 토큰만. 강조색은 라임(`accent`) 하나 — 그라데이션·두 번째 강조색 금지.
- 아이콘은 `@/components/ui/icons` 로만, 굵기 `ICON_WEIGHT`.
- 버튼·칩은 `components/ui` 프리미티브(`BUTTON_PRIMARY`, `BUTTON_SECONDARY`, `chipClass`)를 쓴다. 클래스 문자열 복붙 금지.
- localStorage 를 아는 코드는 `features/routines/routines.ts`(와 `workouts.ts`)에만.
- 재생 중 조절(±10초·칩)은 이번 휴식에만 쓴다. 루틴에 저장된 `restSeconds` 는 바꾸지 않는다.
- 자동 시작 기본값은 꺼짐. 꺼져 있으면 지금과 동작이 같아야 한다.
- 검색·최근 피드에는 타이머를 넣지 않는다.
- 기존 테스트 id `rest-panel`(오버레이 루트), `start-rest` 는 유지한다 — 기존 E2E 가 쓴다.
- 시간 칩 값: 30·60·90·120·180초, 표기 `0:30` `1:00` `1:30` `2:00` `3:00`.
- 검증: `npm run lint -- --max-warnings 0`, `npx tsc --noEmit`, `npm test`, `npm run test:e2e`.

## Review Focus

- 마지막 운동에서 쉬는 중 → 다음 운동 자리에 "마지막 운동이에요" (Task 3 E2E).
- 쉬는 중 다른 탭에서 루틴이 줄어 다음 항목이 사라짐 → 화면이 죽지 않고 "마지막 운동이에요" (Task 3: 다음 항목을 `videos[from + 1]` 로 읽고 없으면 null — 기존 E2E "재생 중 다른 탭에서 루틴이 줄어도…" 에 오버레이 확인 한 줄 추가).
- 360px 폭 휴대폰에서 시간 칩 다섯 개가 한 줄 (Task 3 E2E: 칩들의 `boundingBox().y` 가 모두 같다).
- 이미 쉬는 중(또는 "휴식 끝" 2초 동안)에 영상이 끝남 → 자동 시작이 휴식을 다시 걸지 않는다 (Task 1 단위 + Task 4 E2E).
- 저장소 접근이 던지는 브라우저(시크릿 모드) → 설정은 꺼짐으로 읽히고 켜기가 앱을 죽이지 않는다 (Task 2 단위).

---

### Task 1: 순수 판단 — 칩 값, 원 비율, 자동 시작 여부

**Files:**
- Modify: `src/features/routines/rest.ts` (상수 추가)
- Modify: `src/features/routines/restTimer.ts` (함수 추가)
- Modify: `src/features/feed/routineEnd.ts` (함수 추가)
- Test: `tests/unit/restTimer.test.ts`, `tests/unit/routineEnd.test.ts`

**Interfaces:**
- Produces:
  - `REST_CHIPS: readonly [30, 60, 90, 120, 180]` (rest.ts)
  - `restFraction(run: RestRun, now: number): number` — 남은 비율 0..1 (restTimer.ts)
  - `autoStartsRest(args: { enabled: boolean; routineMode: boolean; index: number; lastIndex: number; resting: boolean }): boolean` (routineEnd.ts)

- [ ] **Step 1: 실패하는 테스트 작성**

`tests/unit/restTimer.test.ts` 에:
```ts
it('원 비율은 남은 시간 ÷ 전체 시간이고 0..1 을 벗어나지 않는다', () => {
  const run = startRest(90, 0)
  expect(restFraction(run, 0)).toBe(1)
  expect(restFraction(run, 45_000)).toBeCloseTo(0.5)
  expect(restFraction(run, 200_000)).toBe(0)
  // ±10초로 total 이 바뀌면 그 값을 분모로 쓴다
  expect(restFraction(adjustRest(run, 10, 0), 0)).toBe(1)
})
it('시간 칩은 30·60·90·120·180초', () => {
  expect(REST_CHIPS).toEqual([30, 60, 90, 120, 180])
})
```
`tests/unit/routineEnd.test.ts` 에 `describe('autoStartsRest')`:
- `{enabled:true, routineMode:true, index:2, lastIndex:4, resting:false}` → `true`
- 같은 값에 `enabled:false` → `false` (기본 꺼짐이면 지금 동작)
- `index:4, lastIndex:4` → `false` (마지막 운동은 루틴 완료 순간)
- `resting:true` → `false` (이미 쉬는 중이면 다시 걸지 않는다)
- `routineMode:false` → `false`

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/unit/restTimer.test.ts tests/unit/routineEnd.test.ts` → Expected: FAIL (export 없음)

- [ ] **Step 3: 구현** — `restFraction` 은 `run.total <= 0` 이면 0, 아니면 `min(1, max(0, (run.endsAt - now) / (run.total * 1000)))` (올림하지 않는다 — 원은 부드럽게 줄어야 한다). `autoStartsRest` 는 다섯 조건의 논리곱. 각 함수에 왜(주석) 한두 줄.

- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS

- [ ] **Step 5: 커밋** — `git commit -m "feat: 휴식 원 비율과 자동 시작 판단을 순수 함수로 둔다"`

---

### Task 2: 자동 시작 설정 저장

**Files:**
- Modify: `src/features/routines/routines.ts` (파일 끝, 동기화 메모 함수들 옆)
- Test: `tests/unit/routines.test.ts` (기존 `installBrowserStub`·`freshModule` 사용)

**Interfaces:**
- Produces (routines.ts):
  - `loadAutoRest(): boolean` — 저장 키 `'health-shorts:rest:auto-start'`, 값 `'1'` 이면 true, 없거나 접근이 던지면 false
  - `saveAutoRest(on: boolean): void` — 켜면 `'1'` 저장, 끄면 키 삭제. 던져도 삼킨다. 같은 탭 구독자에게 알린다
  - `subscribeAutoRest(listener: () => void): () => void` — 같은 탭 변경 + `storage` 이벤트(다른 탭)

- [ ] **Step 1: 실패하는 테스트** — `describe('자동 휴식 설정')`:
  - 처음엔 `loadAutoRest()` 가 `false`
  - `saveAutoRest(true)` → `loadAutoRest()` `true`, 구독자 1회 호출; `saveAutoRest(false)` → `false`
  - 새 모듈(`freshModule`)로 다시 읽어도 유지된다
  - `localStorage.getItem`/`setItem` 이 던지는 스텁에서 `loadAutoRest()` 는 `false`, `saveAutoRest(true)` 는 던지지 않는다

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/routines.test.ts` → FAIL

- [ ] **Step 3: 구현** — 기존 `readMemo`/`writeMemo` 를 재사용한다.

- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS

- [ ] **Step 5: 커밋** — `git commit -m "feat: 휴식 자동 시작 설정을 이 브라우저에 저장한다"`

---

### Task 3: 화면 전체 원형 타이머(직접 시작)

**Files:**
- Create: `src/features/routines/RestOverlay.tsx`
- Modify: `src/features/routines/RestTimerControls.tsx` (`RestPanel` 삭제, `useRestRun` 에 시작 슬라이드·칩 재시작 추가, `useAutoRest` 훅 추가)
- Modify: `src/features/feed/ShortsFeed.tsx` (오버레이를 피드 최상위에, 아래 행에서 `RestPanel` 제거)
- Test: `tests/e2e/search-feed.spec.ts`

**Interfaces:**
- Consumes: `REST_CHIPS`, `restFraction`, `remaining`, `adjustRest`, `startRest` (Task 1·기존), `loadAutoRest`/`saveAutoRest`/`subscribeAutoRest` (Task 2)
- Produces:
  - `useRestRun()` 반환이 `{ run, finished, from: number | null, start(seconds: number, from: number): void, restart(seconds: number): void, adjust, skip, elapse }` 로 바뀐다. `from` 은 휴식을 시작한 슬라이드. `restart` 는 `from` 을 유지한 채 `startRest(seconds, Date.now())` 로 갈아 끼운다(칩).
  - `useAutoRest(): [boolean, (on: boolean) => void]` (RestTimerControls.tsx, `useSyncExternalStore`, 서버 스냅샷 `false`)
  - `RestOverlay` props: `{ run: RestRun; finished: boolean; next: { video: ShortVideo; restSeconds: number; position: number; count: number } | null; autoStart: boolean; onAutoStart(on: boolean): void; onAdjust(delta: number): void; onPreset(seconds: number): void; onSkip(): void; onElapsed(): void; onPickNext(): void }`
  - 테스트 id: 루트 `rest-panel`(유지), `rest-ring`(속성 `data-fraction` 에 소수 둘째 자리 비율), 칩 버튼 접근 이름 `0:30`…`3:00`(선택된 칩 `aria-pressed="true"`), `rest-next`, 자동 시작 체크박스 라벨 `영상이 끝나면 휴식 자동 시작`, 건너뛰기 버튼 이름 `건너뛰기`

화면(스펙 "화면" 절 그대로): 제목 "휴식" · 칩 줄 · SVG 원(라임 `stroke-dashoffset`, 바탕 원 `surface3`) 안에 `m:ss`, 아래 `/ m:ss`(전체) · `−10초` `+10초` · 다음 운동 카드(썸네일, "다음 운동 · {position} / {count}", 제목, "휴식 {formatRest}") 또는 "마지막 운동이에요" · `BUTTON_PRIMARY` 건너뛰기 · 체크박스. 끝나면 원 꽉 참 + "휴식 끝"(기존 `role="status"`), 2초 뒤 닫힘(기존 `DONE_MS`). 오버레이는 `fixed inset-0`, z 는 뒤로·홈 버튼(z-50)보다 위.

- [ ] **Step 1: 실패하는 E2E 작성** — 기존 휴식 테스트의 루틴 만들기 흐름을 재사용해 루틴에 영상 둘 이상을 담고:
  - `'휴식은 화면 전체 원형 타이머로 뜨고 다음 운동을 보여준다'`: 1번 슬라이드에서 `start-rest` → `rest-panel` 이 보이고 뷰포트 크기를 덮는다(`boundingBox` 너비·높이 = 뷰포트), `rest-ring` 보임, `rest-next` 에 2번 운동 제목, `home-button` 은 덮여 있어 클릭할 수 없다(`elementFromPoint` 가 오버레이 안).
  - `'칩을 누르면 그 시간으로 다시 센다 — 루틴 값은 그대로'`: `page.clock.install()` 후 시작 → `getByRole('button', {name: '2:00'})` → 패널에 `2:00`, 그 칩 `aria-pressed="true"` → 건너뛰기 → `start-rest` 는 여전히 루틴 값 표기.
  - `'다음 운동을 누르면 그 영상으로 넘어가고 휴식은 계속된다'`: `rest-next` 클릭 → `2 / N` 보임, `rest-panel` 그대로.
  - `'마지막 운동에서 쉬면 마지막 운동이에요'`: 마지막 슬라이드에서 시작 → `rest-panel` 에 `마지막 운동이에요`.
  - `'좁은 화면에서도 시간 칩이 한 줄이다'`: `page.setViewportSize({width: 360, height: 740})` → 다섯 칩의 `boundingBox().y` 가 모두 같다.
  - 기존 `'재생 중 다른 탭에서 루틴이 줄어도…'` 에, 줄어든 뒤 `rest-panel` 이 보이고 `마지막 운동이에요` 가 보이는 확인을 더한다(그 테스트가 휴식 중이 아니면 시작부터).
  - 기존 `'루틴의 운동마다 휴식 시간을…'`·`'휴식이 끝나면 휴식 끝을…'` 은 그대로 통과해야 한다.

- [ ] **Step 2: 실패 확인** — Run: `npx playwright test -g "휴식|마지막 운동이에요|시간 칩"` → 새 테스트 FAIL

- [ ] **Step 3: 구현** — `RestOverlay.tsx` 에 화면, 기존 `RestPanel` 의 틱(`TICK_MS`, `onElapsed`) 로직을 옮긴다. `ShortsFeed` 는 `rest.from` 으로 `next` 를 만든다: `videos[from + 1]` 이 있으면 `{ video, restSeconds: restFor(from + 1), position: from + 2, count: videos.length }`, 없으면 `null`. `onPickNext` 는 `goTo(from + 1)`. `StartRestButton` 클릭은 `rest.start(restSeconds, activeIndex)`. 좁은 폭에서 칩이 한 줄에 들도록 `chipClass(active, 'sm')`.

- [ ] **Step 4: 통과 확인** — `npm run test:e2e` → 전부 PASS, `npm test`·`npx tsc --noEmit`·`npm run lint -- --max-warnings 0` 통과

- [ ] **Step 5: 커밋** — `git commit -m "feat: 휴식 타이머를 화면 전체 원형 카운트다운과 다음 운동 카드로 다시 그린다"`

---

### Task 4: 영상이 끝나면 휴식 자동 시작

**Files:**
- Modify: `src/features/feed/ShortsFeed.tsx` (`handleEnded`)
- Test: `tests/e2e/search-feed.spec.ts`

**Interfaces:**
- Consumes: `autoStartsRest` (Task 1), `useAutoRest` (Task 3), `useRestRun().start(seconds, from)` (Task 3)

- [ ] **Step 1: 가짜 플레이어 도우미와 실패하는 E2E** — 스펙 파일에 도우미 `fakeYouTubePlayer(page)`: `page.route('https://www.youtube.com/embed/**', …)` 로 HTML 을 돌려준다. 그 HTML 은 부모가 보낸 `{event:'listening', id}` 를 받으면 `id` 를 기억하고 `window.parent.postMessage(JSON.stringify({id, event:'infoDelivery', info:{playerState:1}}), '*')` 로 응답하며, `window.__endVideo = () => parent.postMessage(JSON.stringify({id, event:'infoDelivery', info:{playerState:0}}), '*')` 를 둔다(규약은 `useVideoEnded.ts` 의 `readPlayerMessage`). 끝내기는 활성 슬라이드 iframe 의 프레임에서 `__endVideo()` 를 부른다.
  - `'자동 시작을 켜면 영상이 끝날 때 휴식이 시작된다'`: 루틴(영상 셋) 재생 → 시작 → 체크박스 켬 → 건너뛰기 → 1번 영상 끝내기 → `rest-panel` 보임, `rest-next` 에 2번 제목.
  - `'자동 시작은 새로고침 뒤에도 켜져 있다'`: 위에 이어 `page.reload()` → 시작해 보면 체크박스 checked.
  - `'꺼져 있으면 영상이 끝나도 휴식이 뜨지 않는다'`: 기본 상태로 1번 영상 끝내기 → `rest-panel` 0개.
  - `'마지막 운동이 끝나면 자동 휴식 대신 루틴 완료'`: 켠 상태로 마지막 영상 끝내기(처음부터 재생) → `rest-panel` 0개, `workout-recorded` 보임.
  - `'쉬는 중에 영상이 끝나도 휴식을 다시 걸지 않는다'`: `page.clock.install()`, 켠 상태로 시작 후 20초 진행 → 영상 끝내기 → 남은 시간이 처음 값으로 돌아가지 않는다.

- [ ] **Step 2: 실패 확인** — `npx playwright test -g "자동"` → FAIL

- [ ] **Step 3: 구현** — `handleEnded(index)` 에서 `autoStartsRest({ enabled: autoRest, routineMode, index, lastIndex, resting: rest.run !== null })` 이면 `rest.start(restFor(index), index)`. `rest`·`autoRest` 는 ref 로 최신 값을 읽어 `handleEnded` 의 참조를 흔들지 않는다(기존 주석: 참조가 바뀌면 종료 감지 구독이 끊겼다 붙는다). 비프는 자동 시작 때 막힐 수 있다 — 스펙 "제약" 절을 주석으로 남긴다.

- [ ] **Step 4: 통과 확인** — `npm run test:e2e` 전부 PASS, `npm test`·`npx tsc --noEmit`·`npm run lint -- --max-warnings 0` 통과

- [ ] **Step 5: 설계 문서 갱신과 커밋** — 이전 설계(`2026-10-31-…-design.md`) 6.3 의 "휴식은 직접 시작한다" 아래에 "2026-11-28: 기본은 직접 시작, 설정으로 자동 시작을 켤 수 있다(`2026-11-28-rest-timer-redesign-design.md`)" 한 줄. `git commit -m "feat: 영상이 끝나면 휴식을 자동으로 시작하는 설정을 더한다"`
