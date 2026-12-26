import * as api from '../lib/api.js';
import { BONUS, MEDALS, medalsOf, nextMedal } from '../../shared/streak.js';
import { BackHeader, Icon, Sheet, useLoad, Wait } from '../ui.jsx';
import { MedalArt } from '../Medal.jsx';

const STATES = { done: '썼어요', filled: '주말에 채웠어요', missed: '못 썼어요', today: '오늘', next: '아직' };

// 이번 주 월요일부터 금요일까지
const Week = ({ week }) => (
  <ul className="days">{week.map((state, i) => (
    <li key={i} className={state}>
      <i role="img" aria-label={STATES[state]}>{['done', 'filled'].includes(state) && <Icon name="check" size={20} />}</i>{'월화수목금'[i]}
    </li>
  ))}</ul>
);

function hint(s) {
  if (s.rescue) return `하루를 놓쳤지만 괜찮아요. ${s.weekend ? '오늘' : '이번 주말에'} 쓰면 ${s.rescue}일 연속으로 이어져요.`;
  if (s.weekend) return s.count ? '주말은 쉬어도 이어져요' : '월요일부터 새로 시작해요';
  if (s.wroteToday) return '오늘도 썼어요. 잘하고 있어요!';
  return s.count ? `오늘 쓰면 ${s.count + 1}일 연속이에요` : '오늘 하나만 써도 시작돼요';
}

export default function Streak() {
  const { data: s, failed, load } = useLoad(api.getStreak);
  const next = s && nextMedal(s.best);
  const got = s ? medalsOf(s.best) : [];
  return (
    <>
      <BackHeader title="연속 기록과 메달" fallback="me" />
      <main>
        <Wait ready={!!s} failed={failed} onRetry={load} />
        {s && (
          <>
            <div className="streak">
              <p><b>{s.count}</b>일 연속</p>
              <Week week={s.week} />
              <span className="t">{hint(s)}</span>
            </div>
            <h2 className="sect">메달</h2>
            <div className="list">{MEDALS.map((m) => (
              <div className="rule" key={m.id}>
                <MedalArt medal={m} locked={!got.includes(m)} />
                <span>{m.name}<span className="t">{m === next && s.count ? `${m.days}일 연속 · ${m.days - s.count}일 남았어요` : `${m.days}일 연속`}</span></span>
                {got.includes(m) ? <b className="m">받았어요</b> : <b>+{m.amount}</b>}
              </div>
            ))}</div>
            <h2 className="sect">이어가는 방법</h2>
            <ul className="ways">
              <li>평일에 묵상이나 감사일기 중 하나만 쓰면 돼요. 나만 보기로 써도 돼요.</li>
              <li>{BONUS.every}일을 이어 쓸 때마다 달란트 {BONUS.amount}개를 더 받아요.</li>
              <li>주말은 쉬어도 돼요. 평일에 하루를 놓쳤다면 그 주 주말에 써서 채울 수 있어요.</li>
              <li>한 번 받은 메달은 사라지지 않아요.</li>
            </ul>
          </>
        )}
      </main>
    </>
  );
}

// 보너스나 메달을 받은 날에만 띄우는 축하
export function Cheer({ streak: s, onClose }) {
  const medal = MEDALS.find((m) => m.id === s.medal);
  return (
    <Sheet label={medal ? `${medal.name} 메달을 받았어요` : `${s.count}일 연속이에요`} onClose={onClose}>
      <div className="cheer">{medal ? <MedalArt medal={medal} /> : <Week week={s.week} />}</div>
      <p>{medal ? `${medal.name} 메달을 받았어요!` : `${s.count}일 연속이에요!`}
        <span className="t">{medal && `${s.count}일 연속 · `}달란트 {s.earned}개를 받았어요</span></p>
      <button className="btn" onClick={onClose}>좋아요</button>
    </Sheet>
  );
}
