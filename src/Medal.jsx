// 묵상 메달과 감사 메달을 그리는 조각들
import { MEDAL_KINDS, medalAt } from '../shared/medal.js';
import { art } from './Items.jsx';
import { go } from './lib/router.js';

// 꽃부터는 상점 스티커의 그림을 쓴다
const ART = { morning: { flower: 'sun', fruit: 'grape', crown: 'crown' }, thanks: { flower: 'cherry', fruit: 'apple', crown: 'crown' } };
const PETAL = { morning: '#f9cf57', thanks: '#f59fae' };
const GROWN = 25; // 꽃봉오리 10단계까지 쓴 글의 수

const Leaf = ({ x, y, size, left }) => (
  <path d="M0 0C2-7 9-10 16-9 15-2 9 2 0 0z" fill="#82bd63" transform={`translate(${x} ${y}) scale(${left ? -size : size} ${size})`} />
);

// 글 하나마다 조금씩 자라는 그림. 줄기가 길어지고, 잎이 늘고, 끝에 꽃봉오리가 부푼다
function Plant({ kind, count }) {
  const n = Math.max(1, Math.min(GROWN, count));
  const stem = Math.max(0, n - 5);
  const bud = Math.max(0, n - 15);
  const top = 50 - (n <= 5 ? 5 + n * 2 : 14 + Math.min(10, stem) * 1.2);
  const leaves = Math.ceil(Math.min(10, stem) / 2);
  const size = 0.35 + bud * 0.045;
  const view = 44 + Math.min(10, stem) * 1.8; // 자랄수록 조금씩 멀리서 보여 키 큰 꽃봉오리까지 들어온다
  return (
    <svg viewBox={`${32 - view / 2} ${62 - view} ${view} ${view}`} stroke="#4a2a5b" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={`M30.5 52V${top}h3V52z`} fill="#82bd63" />
      {Array.from({ length: leaves }, (_, i) => <Leaf key={i} x={32} y={46 - i * 4.2} size={0.95 - i * 0.07} left={i % 2 === 0} />)}
      {[true, false].map((left) => <Leaf key={left} x={32} y={top + (bud ? 6 : 2)} size={n <= 5 ? 0.45 + n * 0.13 : bud ? 0.6 : 1} left={left} />)}
      {bud > 0 && (
        <g transform={`translate(32 ${top + 2}) scale(${size})`} strokeWidth={1.6 / size}>
          {bud > 5 && <path d="M-6-4C-17-9-15-22-9-26-3-20 0-12-2-4zM6-4C17-9 15-22 9-26 3-20 0-12 2-4z" fill={PETAL[kind]} />}
          <path d="M0 0C-13-3-11-19 0-29 11-19 13-3 0 0z" fill={bud > 2 ? PETAL[kind] : '#a9d18a'} />
          <path d="M0 1C-9 0-11-7-9-13-5-11-2-9 0-5 2-9 5-11 9-13 11-7 9 0 0 1z" fill="#82bd63" />
        </g>
      )}
      <path d="M12 56c1-5 7-4 9-6 4-3 18-3 22 0 2 2 8 1 9 6z" fill="#a8714e" />
    </svg>
  );
}

export function MedalArt({ kind, count }) {
  const { medal, next } = medalAt(count);
  const image = ART[kind][medal?.id];
  const from = medal?.from ?? 1;
  const done = next ? ((count - from + 1) / (next.from - from + 1)) * 100 : 100;
  return (
    <span className={`medal ${kind} ${medal ? '' : 'none'}`} style={{ '--done': `${done}%` }} aria-hidden="true">
      {image ? <img src={art(image)} alt="" /> : <Plant kind={kind} count={count} />}
    </span>
  );
}

// 두 메달을 나란히. 내 것이면 누를 때 메달 화면으로 간다. big이면 다음 메달까지 남은 글도 보여준다
export function MedalPair({ counts, mine, big }) {
  const Box = mine ? 'button' : 'div';
  return (
    <div className={big ? 'medals big' : 'medals'}>
      {Object.entries(MEDAL_KINDS).map(([kind, label]) => {
        const { name } = medalAt(counts[kind]);
        return (
          <Box key={kind} onClick={mine && (() => go('streak'))}>
            <MedalArt kind={kind} count={counts[kind]} />
            <div><span className="t">{label} 메달</span><b>{name ?? '아직 없어요'}</b>{big && <span className="t">{progress(counts[kind])}</span>}</div>
          </Box>
        );
      })}
    </div>
  );
}

// '12번 썼어요 · 4번 더 쓰면 꽃봉오리'
export function progress(count) {
  const { next, left } = medalAt(count);
  return [count > 0 && `${count}번 썼어요`, next && `${left}번 더 쓰면 ${next.name}`].filter(Boolean).join(' · ');
}
