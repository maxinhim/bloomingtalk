import * as api from '../lib/api.js';
import { RULES } from '../../shared/talent.js';
import { MEDAL_KINDS, medalAt, MEDALS } from '../../shared/medal.js';
import { BONUS, BONUS_MAX, bonusAt, nextBonus, STREAK_KINDS } from '../../shared/streak.js';
import { BackHeader, Icon, Sheet, useLoad, Wait } from '../ui.jsx';
import { MedalArt, MedalPair, progress } from '../Medal.jsx';

const STATES = { done: '썼어요', filled: '토요일에 채웠어요', missed: '못 썼어요', rest: '쉬었어요', today: '오늘', next: '아직' };
const BASE = RULES.thanks.amount;

// 이번 주 월요일부터 금요일까지. 주말도 세는 감사일기는 주일까지
const Week = ({ week }) => (
  <ul className={week.length > 5 ? 'days seven' : 'days'}>{week.map((state, i) => (
    <li key={i} className={state}>
      <i role="img" aria-label={STATES[state]}>{['done', 'filled'].includes(state) && <Icon name="check" size={20} />}</i>{'월화수목금토일'[i]}
    </li>
  ))}</ul>
);

function hint(s) {
  if (s.rescue) return `하루를 놓쳤지만 괜찮아요. ${s.weekend ? '오늘' : '이번 주 토요일에'} 쓰면 ${s.rescue}일 연속으로 이어져요.`;
  if (s.weekend && !s.weekends) return s.count ? '주말은 쉬어도 이어져요' : '월요일부터 새로 시작해요';
  if (s.wroteToday) return `${s.weekends ? '내일' : '다음 평일에'} 쓰면 달란트 ${BASE + bonusAt(s.count + 1)}개를 받아요`;
  return `오늘 쓰면 달란트 ${BASE + nextBonus(s)}개를 받아요`;
}

const range = (m) => (m.steps ? `${m.from}~${m.from + m.steps - 1}번째 글 · ${m.steps}단계` : `${m.from}번째 글`);

export default function Streak() {
  const { data: s, failed, load } = useLoad(api.getStreak);
  return (
    <>
      <BackHeader title="메달과 연속 기록" fallback="mypage" />
      <main>
        <Wait ready={!!s} failed={failed} onRetry={load} />
        {s && (
          <>
            <MedalPair counts={s.medals} big />
            <h2 className="sect">연속 기록</h2>
            {Object.entries(STREAK_KINDS).map(([kind, name]) => (
              <div className="streak" key={kind}>
                <p>{name} <b>{s[kind].count}</b>일 연속</p>
                <Week week={s[kind].week} />
                <span className="t">{hint(s[kind])}</span>
              </div>
            ))}
            <h2 className="sect">메달 단계</h2>
            <div className="list">{MEDALS.map((m) => (
              <div className="rule" key={m.id}>
                <div className="duo">{Object.keys(MEDAL_KINDS).map((kind) => <MedalArt key={kind} kind={kind} count={m.from + (m.steps ?? 1) - 1} />)}</div>
                <span>{Object.values(m.names).join(' · ')}<span className="t">{range(m)}</span></span>
              </div>
            ))}</div>
            <h2 className="sect">알아두기</h2>
            <ul className="ways">
              <li>메달은 묵상과 감사일기를 따로 세고, 글을 쓸 때마다 자라요. 글을 지우면 그만큼 줄고, 그 글로 받은 달란트도 빠져요.</li>
              <li>연속 기록도 따로 세요. 묵상은 월요일부터 금요일까지 쓴 날만, 감사일기는 토요일과 주일에 쓴 날도 하루로 세요.</li>
              <li>하루 더 이어질 때마다 그날 첫 글의 달란트가 {BONUS}개씩 늘고, 묵상과 감사일기 각각 하루 {BASE + BONUS_MAX}개까지 받아요.</li>
              <li>달란트는 묵상과 감사일기 각각 하루 첫 글에만 받아요. 글 날짜를 어제로 고르면 달란트 없이 연속 기록만 이어져요.</li>
              <li>주말은 쉬어도 끊기지 않아요. 주말에 쓴 묵상은 연속 보너스 없이 {BASE}개를 받아요.</li>
              <li>평일에 하루를 놓쳤다면 그 주 토요일에 써서 채울 수 있어요. 채운 글은 놓친 하루로 세요. 주일에 쓴 글로는 채울 수 없어요.</li>
            </ul>
          </>
        )}
      </main>
    </>
  );
}

// 묵상이나 감사일기를 올릴 때마다 뜨는 메달 안내
export function Cheer({ grown: { kind, written, streak, earned }, onClose }) {
  const { name, fresh, step } = medalAt(kind, written);
  const label = MEDAL_KINDS[kind];
  const title = !fresh ? `${label} ${written}번째 글이에요!` : step > 1 ? `${name}로 자랐어요!` : `${name} 메달을 받았어요!`;
  return (
    <Sheet label={title} onClose={onClose}>
      <div className="cheer"><MedalArt kind={kind} count={written} /></div>
      <p>{title}<span className="t">{progress(kind, written).join(' · ')}
        {earned > 0 && <><br />{streak.grew && streak.count > 1 && `${STREAK_KINDS[kind]} ${streak.count}일 연속! `}달란트 {earned}개를 받았어요</>}</span></p>
      <button className="btn" onClick={onClose}>좋아요</button>
    </Sheet>
  );
}
