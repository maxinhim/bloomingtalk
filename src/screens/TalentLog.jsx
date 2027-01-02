// 달란트 내역: 얻고 쓴 것을 날짜별로 보여준다. 내 달란트함(Shop.jsx) 아래에 놓인다
import { useState } from 'react';
import * as api from '../lib/api.js';
import { koreaDay, pastDay } from '../lib/dates.js';
import { clock } from '../lib/format.js';
import { KINDS } from '../lib/kinds.js';
import { LOG_PAGE } from '../../shared/talent.js';
import { COIN, Empty, Icon, Segments, Wait } from '../ui.jsx';

// 규칙마다 아이콘과, 눌렀을 때 바로 할 수 있는 화면. 규칙을 더하면 여기에도 한 줄 더한다
export const WAYS = {
  morning: { icon: KINDS.morning.icon, to: 'write-morning' },
  thanks: { icon: KINDS.thanks.icon, to: 'write-thanks' },
  comment: { icon: 'talk', to: 'morning' },
  like: { icon: 'heart', to: 'morning' },
  water: { icon: 'people', to: 'forest' },
  crop: { icon: 'sprout', to: 'forest' },
  balloon: { icon: 'gift', to: 'forest' },
  fish: { icon: 'gift', to: 'forest' },
  farm: { icon: 'people' },
  community: { icon: 'people' },
};
export const iconOf = (rule) => (rule === 'streak' ? 'flame' : WAYS[rule]?.icon ?? 'sprout');

const FILTERS = [['all', '전체'], ['in', '얻음'], ['out', '사용']];
const NONE = { all: '아직 내역이 없어요', in: '아직 받은 달란트가 없어요', out: '아직 쓴 달란트가 없어요' };

function byDay(rows) {
  const days = [];
  for (const x of rows) {
    const date = koreaDay(x.created_at);
    if (days.at(-1)?.date !== date) days.push({ date, lines: [] });
    days.at(-1).lines.push(x);
  }
  return days;
}

function Line({ line: x, fresh }) {
  const got = x.amount > 0;
  return (
    <div className={`deed ${got ? 'got' : ''}`}>
      <span className={`orb ${got ? '' : 'out'}`}><Icon name={x.rule ? iconOf(x.rule) : x.note.endsWith('구매') ? 'shop' : 'refresh'} size={22} /></span>
      <span><b>{x.note}{fresh && <i className="fresh" role="img" aria-label="새로 받음" />}</b><span className="t">{x.times > 1 ? `${x.times}번 받았어요` : clock(x.created_at)}</span></span>
      {got ? <span className="get"><img src={COIN} alt="달란트" />+{x.amount}</span> : <span className="sum">−{Math.abs(x.amount)}</span>}
    </div>
  );
}

// seen 뒤에 받은 것에는 새로 받았다는 점을 찍는다
export default function TalentLog({ first, seen }) {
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
      <div className="loghead"><h2 className="sect">달란트 내역</h2><Segments options={FILTERS} value={filter} onChange={choose} /></div>
      <Wait ready={!!list} failed={failed} onRetry={() => load(filter)} />
      {list?.rows.length === 0 && <Empty>{NONE[filter]}</Empty>}
      {list && byDay(list.rows).map((d) => (
        <section className="logday" key={d.date}><h3>{pastDay(d.date)}</h3>{d.lines.map((x) => <Line key={x.id} line={x} fresh={x.amount > 0 && x.created_at > seen} />)}</section>
      ))}
      {list?.more && <button className="link" disabled={busy} onClick={() => load(filter)}>{failed ? '다시 불러오기' : '더 보기'}</button>}
    </>
  );
}
