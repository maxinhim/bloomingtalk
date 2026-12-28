export const MAX_OPTIONS = 20;

// 투표 항목의 이름. 날짜 투표는 '1월 3일(일)'처럼 보여준다
export const optionText = (kind, label) => (kind === 'date'
  ? `${+label.slice(5, 7)}월 ${+label.slice(8)}일(${'일월화수목금토'[new Date(`${label}T00:00:00Z`).getUTCDay()]})` : label);

// 가장 많은 표를 받은 항목들. 아무도 투표하지 않았으면 비어 있다
export function winners(options) {
  const top = Math.max(0, ...options.map((o) => o.n));
  return top ? options.filter((o) => o.n === top) : [];
}
