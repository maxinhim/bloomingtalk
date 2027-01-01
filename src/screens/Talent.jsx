// 모으는 방법: 오늘 달란트를 더 받을 수 있는 일들. 가진 달란트와 내역은 내 달란트함(Shop.jsx)에 있다
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { RULES } from '../../shared/talent.js';
import { BONUS, BONUS_MAX, nextBonus, nextCount } from '../../shared/streak.js';
import { BackHeader, COIN, Icon, useLoad, Wait } from '../ui.jsx';
import { iconOf, WAYS } from './TalentLog.jsx';

// 규칙마다 오늘 몇 번 남았고, 지금 하면 몇 개를 받는지. 묵상과 감사일기에는 연속 보너스까지 넣는다. daily가 없으면 횟수 제한이 없다
function todo(data) {
  return Object.entries(RULES).map(([key, r]) => {
    const done = data.today[key];
    const streak = data.streak[key];
    const bonus = streak ? nextBonus(streak) : 0;
    const note = bonus ? `${nextCount(streak)}일 연속 보너스 ${bonus}개 포함`
      : r.daily === 1 ? '하루 첫 글에 받아요'
        : r.daily ? `오늘 ${r.daily}번 중 ${done}번 받았어요` : r.hint ?? '할 때마다 받아요';
    return { key, name: r.name, amount: r.amount + bonus, note, given: r.given, left: r.daily ? Math.max(0, r.daily - done) : Infinity };
  });
}

function Ways({ data }) {
  const ways = todo(data);
  return (
    <>
      <div className="wayhead"><span className="t">{data.earned > 0 ? <>오늘 <b>{data.earned}개</b> 받았어요</> : '오늘은 아직 받은 달란트가 없어요'}</span></div>
      {ways.map((w) => (w.given ? (
        <div className="deed" key={w.key}>
          <span className="orb"><Icon name={iconOf(w.key)} size={22} /></span>
          <span><b>{w.name}</b><span className="t">{w.note}</span></span>
          <span className="get"><img src={COIN} alt="달란트" />+{w.amount}</span>
        </div>
      ) : w.left > 0 ? (
        <button className="deed" key={w.key} onClick={() => go(WAYS[w.key]?.to ?? 'morning')}>
          <span className="orb"><Icon name={iconOf(w.key)} size={22} /></span>
          <span><b>{w.name}</b><span className="t">{w.note}</span></span>
          <span className="get"><img src={COIN} alt="달란트" />+{w.amount}</span><Icon name="next" size={18} />
        </button>
      ) : (
        <div className="deed done" key={w.key}>
          <span className="orb"><Icon name={iconOf(w.key)} size={22} /></span>
          <span><b>{w.name}</b></span>
          <span className="did"><Icon name="check" size={18} />오늘 완료</span>
        </div>
      )))}
      <button className="deed more" onClick={() => go('streak')}>
        <span className="orb"><Icon name="flame" size={22} /></span>
        <span><b>이어 쓰면 더 많이 받아요</b><span className="t">하루 이어질 때마다 +{BONUS}개, 최대 +{BONUS_MAX}개</span></span>
        <Icon name="next" size={18} />
      </button>
    </>
  );
}

export default function Talent() {
  const { data, failed, load } = useLoad(api.getTalent);
  return (
    <>
      <BackHeader title="달란트 모으는 방법" fallback="shop" />
      <main>
        <Wait ready={!!data} failed={failed} onRetry={load} />
        {data && (
          <>
            <Ways data={data} />
            <p className="note">달란트는 앱 안에서만 쓰고 돈으로 사고팔 수 없어요</p>
          </>
        )}
      </main>
    </>
  );
}
