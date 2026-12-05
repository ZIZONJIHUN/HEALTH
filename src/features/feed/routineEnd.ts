/**
 * 영상이 끝까지 재생됐을 때 루틴을 끝낸 것으로 기록할지.
 *
 * 처음(0번)부터 재생한 경우만 그렇다. 루틴 목록은 운동마다 그 자리로 바로 여는 링크를 두므로,
 * 마지막 운동만 열어 자세를 다시 본 것도 "마지막이 끝났다" 가 된다 — 그걸 기록하면 하지 않은
 * 운동이 연속 기록과 이번 달 횟수에 들어간다. 중간부터 열었으면 '운동 완료' 버튼으로 남긴다.
 */
export function autoCompletesOnEnd(args: {
  routineMode: boolean
  startIndex: number
  index: number
  lastIndex: number
}): boolean {
  return args.routineMode && args.startIndex === 0 && args.index === args.lastIndex
}

/**
 * 영상이 끝까지 재생됐을 때 휴식을 저절로 시작할지. 사용자가 설정에서 켠 경우만이다(기본 꺼짐 —
 * 영상을 먼저 보고 세트를 하는 사람에게 영상 끝은 쉬는 때가 아니다).
 * 마지막 운동의 끝은 루틴을 끝낸 순간이라 쉬지 않는다. 이미 쉬는 중이면(“휴식 끝” 표시 중 포함)
 * 다시 걸지 않는다 — 남은 시간이 처음으로 되돌아가면 안 된다.
 */
export function autoStartsRest(args: {
  enabled: boolean
  routineMode: boolean
  index: number
  lastIndex: number
  resting: boolean
}): boolean {
  return args.enabled && args.routineMode && args.index !== args.lastIndex && !args.resting
}
