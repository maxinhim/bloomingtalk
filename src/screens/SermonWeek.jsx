// 아침묵상의 주일설교: 한 주씩 넘기는 설교 카드
import { useState } from 'react';
import { go } from '../lib/router.js';
import { addDays, sermonDay, sundayOf, today } from '../lib/dates.js';
import { Icon, Sheet, useApp } from '../ui.jsx';

// 오늘까지 가장 최근의 설교. 미리 등록한 설교뿐이면 그중 가장 가까운 것 (boards는 최근 날짜부터 온다)
export const latestBoard = (boards) => boards.find((b) => b.preached_on <= today()) ?? boards.at(-1) ?? null;

// 이번 주일부터 보아 설교가 아직 없는 첫 주일
export function goRegister(boards) {
  let date = sundayOf(today());
  while (boards.some((b) => b.preached_on === date)) date = addDays(date, 7);
  go(`newboard-${date}`);
}

// 양쪽 화살표는 앞뒤 주의 설교로, 가운데는 설교 요약으로 간다
export function SermonCard({ boards, board, onChoose }) {
  const { me } = useApp();
  const [menu, setMenu] = useState(false);
  const at = boards.indexOf(board);
  const older = boards[at + 1];
  const newer = boards[at - 1];
  const year = board.preached_on.slice(0, 4);
  const when = year !== today().slice(0, 4) && `${year}년`;
  return (
    <section className="sermon">
      <div className="weeknav">
        <button className="day" disabled={!board.has_text} onClick={() => go(`sermon-${board.id}`)}>
          <b>{sermonDay(board.preached_on)}</b>
          <strong>{board.title}</strong>
          <span>{[when, board.passage].filter(Boolean).join(' · ')}</span>
          <small>{board.has_text ? <><Icon name="read" size={19} />설교 요약 보기</> : '설교 요약 준비 중'}</small>
        </button>
        <button className="ic" aria-label="지난 주 묵상" disabled={!older} onClick={() => onChoose(older)}><Icon name="back" size={22} /></button>
        <button className="ic next" aria-label="다음 주 묵상" disabled={!newer} onClick={() => onChoose(newer)}><Icon name="back" size={22} /></button>
      </div>
      {me.is_admin && <button className="ic manage" aria-label="설교 관리" onClick={() => setMenu(true)}><Icon name="more" /></button>}
      {menu && (
        <Sheet label="설교 관리" onClose={() => setMenu(false)}>
          <button className="btn g" onClick={() => go(`editboard-${board.id}`)}>설교 수정하기</button>
          <button className="btn g" onClick={() => goRegister(boards)}>새 설교 등록하기</button>
          <button className="btn g" onClick={() => setMenu(false)}>닫기</button>
        </Sheet>
      )}
    </section>
  );
}
