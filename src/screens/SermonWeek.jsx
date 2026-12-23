// 아침묵상의 주일설교: 한 주씩 넘기는 줄, 설교 카드, 달력
import { useState } from 'react';
import { go } from '../lib/router.js';
import { addDays, addMonths, dayLabel, monthOf, sermonDay, sundayOf, today, weeksOf } from '../lib/dates.js';
import { Icon, Sheet, useApp } from '../ui.jsx';

// 오늘까지 가장 최근의 설교. 미리 등록한 설교뿐이면 그중 가장 가까운 것 (boards는 최근 날짜부터 온다)
export const latestBoard = (boards) => boards.find((b) => b.preached_on <= today()) ?? boards.at(-1) ?? null;

const thisWeek = (date) => sundayOf(date) === sundayOf(today());

export function WeekNav({ boards, board, onChoose }) {
  const [open, setOpen] = useState(false);
  const at = boards.indexOf(board);
  const older = boards[at + 1];
  const newer = boards[at - 1];
  return (
    <div className="weeknav">
      <button className="ic" aria-label="이전 설교" disabled={!older} onClick={() => onChoose(older)}><Icon name="back" size={20} /></button>
      <button className="day" aria-haspopup="dialog" aria-label={`${board.preached_on.slice(0, 4)}년 ${sermonDay(board.preached_on)}, 달력 열기`} onClick={() => setOpen(true)}>
        <Icon name="calendar" size={22} />
        <span><small>{board.preached_on.slice(0, 4)}년{thisWeek(board.preached_on) && ' · 이번 주'}</small><b>{sermonDay(board.preached_on)}</b></span>
        <Icon name="down" size={18} />
      </button>
      <button className="ic next" aria-label="다음 설교" disabled={!newer} onClick={() => onChoose(newer)}><Icon name="back" size={20} /></button>
      {open && <Calendar boards={boards} selected={board} onClose={() => setOpen(false)} onChoose={(b) => { setOpen(false); if (b !== board) onChoose(b); }} />}
    </div>
  );
}

export function SermonCard({ board }) {
  const { me } = useApp();
  return (
    <div className="sermon">
      <h2>{board.title}</h2>
      {board.subtitle && <p className="t">{board.subtitle}</p>}
      <p className="t">{board.passage}</p>
      {board.has_text && <button className="btn" onClick={() => go(`sermon-${board.id}`)}>설교 요약</button>}
      {me.is_admin && <button className="link" onClick={() => go(`editboard-${board.id}`)}>설교 수정</button>}
    </div>
  );
}

// 설교가 주마다 하나라서 한 주를 한 줄로 고른다. 어느 요일을 눌러도 그 주의 설교로 간다.
// 관리자는 설교가 없는 주일을 눌러 등록한다.
export function Calendar({ boards, selected, onChoose, onClose }) {
  const { me } = useApp();
  const now = today();
  const [month, setMonth] = useState(monthOf(selected?.preached_on ?? now));
  const [picking, setPicking] = useState(false);
  const on = (date) => boards.find((b) => b.preached_on === date);
  const months = new Set(boards.map((b) => monthOf(b.preached_on)));
  const first = me.is_admin ? '2000-01' : monthOf(boards.at(-1)?.preached_on ?? now);
  const last = me.is_admin ? addMonths(monthOf(now), 12) : [monthOf(boards[0]?.preached_on ?? now), monthOf(now)].sort()[1];
  const year = month.slice(0, 4);

  const step = (n) => {
    const next = addMonths(month, picking ? n * 12 : n);
    setMonth(next < first ? first : next > last ? last : next);
  };
  const canStep = (n) => (picking ? (n < 0 ? year > first.slice(0, 4) : year < last.slice(0, 4)) : n < 0 ? month > first : month < last);

  return (
    <Sheet label="설교 날짜 고르기" onClose={onClose}>
      <div className="cal">
        <div className="calhead">
          <button className="ic" aria-label={picking ? '이전 해' : '이전 달'} disabled={!canStep(-1)} onClick={() => step(-1)}><Icon name="back" size={20} /></button>
          <button className="month" aria-expanded={picking} onClick={() => setPicking(!picking)}>{year}년{!picking && ` ${+month.slice(5)}월`}<Icon name="down" size={18} /></button>
          <button className="ic next" aria-label={picking ? '다음 해' : '다음 달'} disabled={!canStep(1)} onClick={() => step(1)}><Icon name="back" size={20} /></button>
        </div>
        {picking ? (
          <div className="months">
            {Array.from({ length: 12 }, (_, i) => {
              const m = `${year}-${String(i + 1).padStart(2, '0')}`;
              return (
                <button key={m} aria-pressed={m === month} disabled={me.is_admin ? m > last : !months.has(m)} className={months.has(m) ? 'has' : ''}
                  onClick={() => { setMonth(m); setPicking(false); }}>{i + 1}월</button>
              );
            })}
          </div>
        ) : (
          <div className="weeks">
            <div className="wk names" aria-hidden="true">{[...'일월화수목금토'].map((d) => <span key={d}>{d}</span>)}</div>
            {weeksOf(month).map((days) => {
              // 성탄 예배처럼 평일 설교가 함께 있는 주는 그 날짜를 누르면 그 설교, 나머지는 첫 설교로 간다
              const sermons = days.map(on).filter(Boolean);
              const chosen = sermons.includes(selected);
              const canAdd = me.is_admin && !on(days[0]);
              const pick = (e) => {
                const day = e.target.closest('[data-day]')?.dataset.day;
                if (canAdd && (day === days[0] || !sermons.length)) go(`newboard-${days[0]}`);
                else onChoose(on(day) ?? sermons[0]);
              };
              return (
                <button key={days[0]} className={`wk ${sermons.length ? 'has' : ''}`} disabled={!sermons.length && !canAdd} aria-pressed={chosen} onClick={pick}
                  aria-label={sermons.map((b) => `${sermonDay(b.preached_on)}, ${b.title}`).join(' / ') || `${dayLabel(days[0])}, ${canAdd ? '설교 등록하기' : '설교 없음'}`}>
                  {days.map((d) => {
                    const mark = on(d) ? (on(d) === selected ? 'mark sel' : 'mark') : canAdd && d === days[0] ? 'add' : '';
                    return <span key={d} data-day={d} className={`${mark} ${d === now ? 'now' : ''} ${monthOf(d) === month ? '' : 'out'}`}><i>{+d.slice(8)}</i></span>;
                  })}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <p className="legend"><span><i className="dot1" />설교가 있는 주일</span>{me.is_admin && <span><i className="dot2" />누르면 설교 등록</span>}</p>
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}
