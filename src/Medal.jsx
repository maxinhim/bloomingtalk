// 묵상 메달과 감사 메달을 그리는 조각들
import { MEDAL_KINDS, medalAt } from '../shared/medal.js';
import { go } from './lib/router.js';

const files = import.meta.glob('./assets/medals/*.webp', { eager: true, import: 'default' });
const GROWN = 25; // 여기까지는 글 하나마다 그림이 다르다

export function MedalArt({ kind, count }) {
  const { medal, next } = medalAt(kind, count);
  const from = medal?.from ?? 1;
  const done = next ? ((count - from + 1) / (next.from - from + 1)) * 100 : 100;
  const image = files[`./assets/medals/${kind}-${!medal || medal.steps ? Math.max(1, Math.min(GROWN, count)) : medal.id}.webp`];
  return (
    <span className={`medal ${kind} ${medal ? '' : 'none'}`} style={{ '--done': `${done}%` }} aria-hidden="true"><img src={image} alt="" /></span>
  );
}

// 두 메달을 나란히. 내 것이면 누를 때 메달 화면으로 간다. big이면 다음 메달까지 남은 글도 보여준다
export function MedalPair({ counts, mine, big }) {
  const Box = mine ? 'button' : 'div';
  return (
    <div className={big ? 'medals big' : 'medals'}>
      {Object.entries(MEDAL_KINDS).map(([kind, label]) => {
        const { name } = medalAt(kind, counts[kind]);
        return (
          <Box key={kind} onClick={mine && (() => go('streak'))}>
            <MedalArt kind={kind} count={counts[kind]} />
            <div><span className="t">{label} 메달</span><b>{name ?? '아직 없어요'}</b>{big && progress(kind, counts[kind]).map((x) => <span className="t" key={x}>{x}</span>)}</div>
          </Box>
        );
      })}
    </div>
  );
}

// ['12번 썼어요', '4번 더 쓰면 꽃봉오리']
export function progress(kind, count) {
  const { nextName, left } = medalAt(kind, count);
  return [count > 0 && `${count}번 썼어요`, nextName && `${left}번 더 쓰면 ${nextName}`].filter(Boolean);
}
