'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from '@/components/ui/Button'
import { cardClass } from '@/components/ui/Card'
import { chipClass } from '@/components/ui/Chip'
import { formatRest, REST, REST_CHIPS } from '@/features/routines/rest'
import { remaining, restFraction, type RestRun } from '@/features/routines/restTimer'
import type { ShortVideo } from '@/lib/types'

/** 다시 그리는 간격. 1초로 하면 시작 시점에 따라 숫자가 최대 1초 늦게 바뀌어 보인다. */
const TICK_MS = 250

/** 원의 반지름(viewBox 200 기준)과 둘레. stroke-dashoffset 으로 남은 비율만큼 그린다. */
const RADIUS = 88
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export type RestNext = { video: ShortVideo; restSeconds: number; position: number; count: number }

/** 90 → "1:30". 큰 숫자 하나로 읽혀야 해서 formatRest 의 "1분 30초" 대신 쓴다. */
export function clock(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * 쉬는 동안 영상 위를 전부 덮는 원형 타이머(설계 2026-11-28).
 *
 * 남은 초를 직접 세지 않고 끝나는 시각과 지금 시각의 차이를 그때그때 계산한다(restTimer.ts).
 * 그래서 다른 탭에 갔다 와도 맞다. 덮는 동안 뒤로·홈 버튼도 가려진다 — 나가려면 건너뛰기.
 */
export default function RestOverlay({
  run,
  finished,
  next,
  autoStart,
  onAutoStart,
  onAdjust,
  onPreset,
  onSkip,
  onElapsed,
  onPickNext,
}: {
  run: RestRun
  finished: boolean
  next: RestNext | null
  autoStart: boolean
  onAutoStart: (on: boolean) => void
  onAdjust: (delta: number) => void
  onPreset: (seconds: number) => void
  onSkip: () => void
  onElapsed: () => void
  onPickNext: () => void
}) {
  const [now, setNow] = useState(() => Date.now())
  const skipRef = useRef<HTMLButtonElement>(null)

  // 대화상자처럼: 뜨면 건너뛰기에 초점을 두고(가려진 버튼에 남지 않게), Esc 는 건너뛰기와 같다.
  useEffect(() => {
    skipRef.current?.focus()
  }, [])
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onSkip()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onSkip])

  useEffect(() => {
    if (finished) return
    const tick = () => {
      const at = Date.now()
      setNow(at)
      if (remaining(run, at) === 0) onElapsed()
    }
    // 새 run(시작·조절·칩) 직후에도 한 박자 늦지 않게 바로 한 번 센다.
    const first = setTimeout(tick, 0)
    const timer = setInterval(tick, TICK_MS)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [run, finished, onElapsed])

  const left = remaining(run, now)
  // 끝나면 원을 꽉 채워 "다 쉬었다" 를 보여준다.
  const fraction = finished ? 1 : restFraction(run, now)

  return (
    <div
      data-testid="rest-panel"
      role="dialog"
      aria-modal="true"
      aria-label="휴식 타이머"
      className="enter-y fixed inset-0 z-[60] flex flex-col items-center overflow-y-auto bg-bg px-4"
      style={{
        paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-5">
        <p className="text-base font-bold text-text">휴식</p>

        <div className="flex gap-1.5">
          {REST_CHIPS.map((seconds) => (
            <button
              key={seconds}
              type="button"
              aria-pressed={run.total === seconds}
              onClick={() => onPreset(seconds)}
              className={`tabular ${chipClass(run.total === seconds, 'sm')}`}
            >
              {clock(seconds)}
            </button>
          ))}
        </div>

        <div
          data-testid="rest-ring"
          data-fraction={fraction.toFixed(2)}
          role="timer"
          className="relative grid aspect-square w-[min(68vw,260px)] place-items-center"
        >
          <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
            <circle cx="100" cy="100" r={RADIUS} fill="none" strokeWidth="12" className="stroke-surface3" />
            <circle
              cx="100"
              cy="100"
              r={RADIUS}
              fill="none"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
              className="stroke-accent transition-[stroke-dashoffset] duration-300 ease-linear motion-reduce:transition-none"
            />
          </svg>
          {finished ? (
            <p role="status" className="text-3xl font-bold text-accent">
              휴식 끝
            </p>
          ) : (
            <div className="flex flex-col items-center">
              <p className="tabular text-6xl font-bold tracking-tight text-text">{clock(left)}</p>
              <p className="tabular mt-1 text-sm text-dim">/ {clock(run.total)}</p>
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onAdjust(-REST.step)}
            disabled={finished || left <= REST.min}
            className={`${BUTTON_SECONDARY} disabled:opacity-30`}
          >
            −10초
          </button>
          <button
            type="button"
            onClick={() => onAdjust(REST.step)}
            disabled={finished || left >= REST.max}
            className={`${BUTTON_SECONDARY} disabled:opacity-30`}
          >
            +10초
          </button>
        </div>

        {next ? (
          <button
            type="button"
            data-testid="rest-next"
            onClick={onPickNext}
            className={cardClass('solid', 'flex w-full items-center gap-3 border border-border p-2 text-left hover:border-border-strong')}
          >
            <span className="relative h-16 w-11 shrink-0 overflow-hidden rounded-lg bg-surface3">
              <Image src={next.video.thumbnailUrl} alt="" fill sizes="44px" className="object-cover" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-accent">
                다음 운동 ·{' '}
                <span className="tabular">
                  {next.position} / {next.count}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-sm font-semibold text-text">
                {next.video.title}
              </span>
              <span className="mt-0.5 block text-xs text-dim">휴식 {formatRest(next.restSeconds)}</span>
            </span>
          </button>
        ) : (
          <p className={cardClass('solid', 'w-full border border-border p-3 text-center text-sm text-muted')}>
            마지막 운동이에요
          </p>
        )}

        <button ref={skipRef} type="button" onClick={onSkip} className={`${BUTTON_PRIMARY} w-full`}>
          건너뛰기
        </button>

        <label className="flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={autoStart}
            onChange={(event) => onAutoStart(event.target.checked)}
            className="h-4 w-4 accent-accent"
          />
          영상이 끝나면 휴식 자동 시작
        </label>
      </div>
    </div>
  )
}
