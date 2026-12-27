// 메달. 묵상과 감사일기를 따로 세고, 올라와 있는 글의 수로 정한다. 서버와 화면이 함께 쓴다. 단계는 여기서만 바꾸면 된다.
// 묵상은 식물이, 감사는 하트가 자란다. steps가 있으면 from번째 글부터 글 하나마다 한 단계씩 자란다
export const MEDAL_KINDS = { morning: '묵상', thanks: '감사' };
export const MEDALS = [
  { id: 'sprout', names: { morning: '새싹', thanks: '아기 하트' }, from: 1, steps: 5 },
  { id: 'stem', names: { morning: '줄기', thanks: '튼튼 하트' }, from: 6, steps: 10 },
  { id: 'bud', names: { morning: '꽃봉오리', thanks: '반짝 하트' }, from: 16, steps: 10 },
  { id: 'flower', names: { morning: '꽃', thanks: '꽃 하트' }, from: 50 },
  { id: 'fruit', names: { morning: '열매', thanks: '날개 하트' }, from: 100 },
  { id: 'crown', names: { morning: '면류관', thanks: '면류관 하트' }, from: 200 },
];

// 쓴 글이 count개일 때의 메달. name은 '줄기 3단계'처럼 단계까지, next는 다음 메달, left는 거기까지 남은 글의 수.
// fresh는 이번 글로 새 메달이나 새 단계가 되었는지다
export function medalAt(kind, count) {
  const medal = MEDALS.findLast((m) => m.from <= count);
  const next = MEDALS.find((m) => m.from > count);
  const step = medal?.steps && Math.min(medal.steps, count - medal.from + 1);
  return {
    medal, step, next, nextName: next?.names[kind], left: next && next.from - count,
    name: medal && (step ? `${medal.names[kind]} ${step}단계` : medal.names[kind]),
    fresh: !!medal && (count === medal.from || count < medal.from + (medal.steps ?? 0)),
  };
}
