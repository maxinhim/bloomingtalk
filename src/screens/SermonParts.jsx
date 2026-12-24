import { useMemo, useState } from 'react';
import { parseScripture, parseSummary } from '../lib/sermon.js';
import { monthDay } from '../lib/dates.js';
import { Icon, Segments } from '../ui.jsx';

const Verse = ({ number, text }) => <div className="verse"><sup>{number}</sup><span>{text}</span></div>;

function Summary({ text }) {
  const { intro, points } = useMemo(() => parseSummary(text), [text]);
  return (
    <>
      {intro.map((p, i) => <p className="lede" key={i}>{p}</p>)}
      {points.map((p, i) => (
        <section className="point" key={i}>
          <h3>{p.title} <small>{p.range}</small></h3>
          {p.answer && <p className="answer">{p.answer}</p>}
          <ul>{p.items.map((x, j) => <li key={j}>{x}</li>)}</ul>
          {p.apply && <p className="apply"><b>적용</b>{p.apply}</p>}
        </section>
      ))}
    </>
  );
}

const Scripture = ({ text, passage }) => (
  <div style={{ paddingTop: 14 }}>
    {passage && <h3 className="passage">{passage}</h3>}
    {parseScripture(text).map((l, i) => (l.type === 'verse' ? <Verse key={i} {...l} /> : <p key={i}>{l.text}</p>))}
  </div>
);

const TABS = [['summary', '요약', Summary], ['scripture', '성경 본문', Scripture]];

export const hasSermonText = (sermon) => TABS.some(([key]) => sermon[key].trim());

// passage: 성경 본문 위에 장절을 함께 보여준다
export function SermonTabs({ sermon, passage }) {
  const tabs = TABS.filter(([key]) => sermon[key].trim());
  const [tab, setTab] = useState(tabs[0][0]);
  const [, , Body] = tabs.find(([key]) => key === tab);
  return (
    <>
      <Segments options={tabs} value={tab} onChange={setTab} />
      <Body text={sermon[tab]} passage={passage} />
    </>
  );
}

// 묵상을 쓰는 동안 위에 붙어 있는 설교 요약. 접어도 읽던 위치가 남고, 누를 때 키보드가 닫히지 않는다.
export function SermonPeek({ sermon }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="peek" onMouseDown={(e) => e.target.closest('button') && e.preventDefault()}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="read" size={20} /><span>{monthDay(sermon.preached_on)} 설교 요약</span><small>{open ? '접기' : '펼치기'}</small><Icon name="down" size={20} />
      </button>
      <div className="peekbody" hidden={!open}><SermonTabs sermon={sermon} passage={sermon.passage} /></div>
    </div>
  );
}
