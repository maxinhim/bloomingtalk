// 내 달란트: 가진 달란트, 오늘 모으는 방법, 받고 쓴 내역
import { useState } from 'react';
import * as api from '../lib/api.js';
import { koreaDay, pastDay } from '../lib/dates.js';
import { clock } from '../lib/format.js';
import { KINDS } from '../lib/kinds.js';
import { go } from '../lib/router.js';
import { itemLabel, ITEMS, LOG_PAGE, RULES } from '../../shared/shop.js';
import { BONUS, BONUS_MAX, bonusAt, nextCount } from '../../shared/streak.js';
import { BackHeader, Empty, Icon, Segments, useLoad, Wait } from '../ui.jsx';
import { COIN, ItemArt } from '../Items.jsx';
import { Wallet } from './Shop.jsx';

// 규칙마다 아이콘과, 눌렀을 때 바로 할 수 있는 화면. 규칙을 더하면 여기에도 한 줄 더한다
const WAYS = {
  morning: { icon: KINDS.morning.icon, to: 'write-morning' },
  thanks: { icon: KINDS.thanks.icon, to: 'write-thanks' },
  comment: { icon: 'talk', to: 'morning' },
  like: { icon: 'heart', to: 'morning' },
  sticker: { icon: 'deco', to: 'morning' },
};
const iconOf = (rule) => (rule === 'streak' ? 'flame' : WAYS[rule]?.icon ?? 'sprout');

// 규칙마다 오늘 몇 번 남았고, 지금 하면 몇 개를 받는지. 묵상과 감사일기에는 연속 보너스까지 넣는다. daily가 없으면 횟수 제한이 없다
function todo(data) {
  return Object.entries(RULES).map(([key, r]) => {
    const done = data.today[key];
    const days = data.streak[key] ? nextCount(data.streak[key]) : 0;
    const bonus = bonusAt(days);
    const note = bonus ? `${days}일 연속 보너스 ${bonus}개 포함`
      : r.daily === 1 ? '하루 첫 글에 받아요'
        : r.daily ? `오늘 ${r.daily}번 중 ${done}번 받았어요` : r.hint ?? '할 때마다 받아요';
    return { key, name: r.name, amount: r.amount + bonus, note, left: r.daily ? Math.max(0, r.daily - done) : Infinity };
  });
}

function Ways({ data }) {
  const ways = todo(data);
  const rest = ways.reduce((n, w) => n + (w.left < Infinity ? w.left * w.amount : 0), 0);
  return (
    <>
      <h2 className="sect">모으는 방법</h2>
      <div className="quota" style={{ '--at': `${(Math.max(0, data.earned) / (Math.max(0, data.earned) + rest || 1)) * 100}%` }}>
        <p><span>오늘 <b>{data.earned}개</b> 받았어요</span><span>{rest ? <><b>{rest}개</b> 더 받을 수 있어요</> : '오늘 몫을 모두 받았어요'}</span></p>
        <i />
      </div>
      {ways.map((w) => (w.left > 0 ? (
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

const FILTERS = [['all', '전체'], ['in', '받음'], ['out', '씀']];
const NONE = { all: '아직 내역이 없어요', in: '아직 받은 달란트가 없어요', out: '아직 쓴 달란트가 없어요' };
const BOUGHT = new Map(ITEMS.map((x) => [`${itemLabel(x)} 구매`, x]));

function byDay(rows) {
  const days = [];
  for (const x of rows) {
    const date = koreaDay(x.created_at);
    if (days.at(-1)?.date !== date) days.push({ date, lines: [] });
    days.at(-1).lines.push(x);
  }
  return days;
}

function Line({ line: x }) {
  const item = BOUGHT.get(x.note);
  return (
    <div className="deed">
      <span className={`orb ${x.amount < 0 ? 'out' : ''}`}>{item?.type === 'sticker' ? <ItemArt item={item} /> : <Icon name={x.rule ? iconOf(x.rule) : item ? 'read' : x.note.endsWith('구매') ? 'shop' : 'refresh'} size={22} />}</span>
      <span><b>{x.note}</b><span className="t">{x.times > 1 ? `${x.times}번 받았어요` : clock(x.created_at)}</span></span>
      <span className={`sum ${x.amount > 0 ? 'in' : ''}`}>{x.amount > 0 ? '+' : '−'}{Math.abs(x.amount)}</span>
    </div>
  );
}

function History({ first }) {
  const [filter, setFilter] = useState('all');
  const [lists, setLists] = useState({ all: { rows: first, more: first.length === LOG_PAGE } });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const list = lists[filter];

  async function load(key) {
    setBusy(true);
    setFailed(false);
    try {
      const next = await api.getTalentLog(key, lists[key]?.rows.at(-1)?.id);
      setLists((all) => {
        const old = all[key]?.rows ?? [];
        const last = old.at(-1)?.id ?? Infinity; // 같은 것을 두 번 불러와도 겹치지 않게 한다
        return { ...all, [key]: { rows: [...old, ...next.filter((x) => x.id < last)], more: next.length === LOG_PAGE } };
      });
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }
  const choose = (key) => {
    setFilter(key);
    setFailed(false);
    if (!lists[key]) load(key);
  };

  return (
    <>
      <div className="loghead"><h2 className="sect">받고 쓴 내역</h2><Segments options={FILTERS} value={filter} onChange={choose} /></div>
      <Wait ready={!!list} failed={failed} onRetry={() => load(filter)} />
      {list?.rows.length === 0 && <Empty>{NONE[filter]}</Empty>}
      {list && byDay(list.rows).map((d) => (
        <section className="logday" key={d.date}><h3>{pastDay(d.date)}</h3>{d.lines.map((x) => <Line key={x.id} line={x} />)}</section>
      ))}
      {list?.more && <button className="link" disabled={busy} onClick={() => load(filter)}>{failed ? '다시 불러오기' : '더 보기'}</button>}
    </>
  );
}

export default function Talent() {
  const { data, failed, load } = useLoad(api.getTalent);
  return (
    <>
      <BackHeader title="내 달란트" fallback="shop" />
      <main>
        <Wait ready={!!data} failed={failed} onRetry={load} />
        {data && (
          <>
            <Wallet label="지금 가진 달란트" talent={data.talent}><button onClick={() => go('shop')}>상점 가기</button></Wallet>
            <Ways data={data} />
            <History first={data.log} />
            <p className="note">달란트는 앱 안에서만 쓰고 돈으로 사고팔 수 없어요</p>
          </>
        )}
      </main>
    </>
  );
}
