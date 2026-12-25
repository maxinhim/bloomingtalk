// 시간표를 짜는 화면(RidePlan)에서 쓰는 조각
import { useEffect, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { errorText } from '../lib/format.js';
import { addMin, korTime } from '../../shared/ride.js';
import { Icon, Sheet, useApp } from '../ui.jsx';

const pad = (n) => String(n).padStart(2, '0');

// 오전·오후, 시, 10분 단위 분을 눌러 고른다. 10분 단위가 아닌 시간은 1분씩 맞춘다. near는 비어 있을 때 오전·오후를 짐작할 시간
export function TimePick({ value, near, label, onChange, onNext, onClose }) {
  const [half, setHalf] = useState(() => (value || near || '10:00') >= '12:00');
  const [h, m] = value ? value.split(':').map(Number) : [null, 0];
  const pm = value ? h >= 12 : half;
  const box = useRef(null);
  useEffect(() => { box.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, []);
  const set = (hour, minute) => onChange(`${pad(hour)}:${pad(minute)}`);
  const turn = (on) => { setHalf(on); if (value) set((h % 12) + (on ? 12 : 0), m); };
  const nudge = (n) => { const t = addMin(value, n); if (t) onChange(t); };
  return (
    <div className="timepick" ref={box} role="group" aria-label={label}>
      <div className="seg">{[false, true].map((on) => <button key={+on} type="button" aria-pressed={pm === on} onClick={() => turn(on)}>{on ? '오후' : '오전'}</button>)}</div>
      <div className="hours">{Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
        <button key={n} type="button" aria-label={`${n}시`} aria-pressed={h !== null && (h % 12 || 12) === n} onClick={() => set((n % 12) + (pm ? 12 : 0), m)}>{n}</button>
      ))}</div>
      <div className="hours mins">{[0, 10, 20, 30, 40, 50].map((n) => (
        <button key={n} type="button" aria-label={`${n}분`} disabled={!value} aria-pressed={!!value && m === n} onClick={() => set(h, n)}>:{pad(n)}</button>
      ))}</div>
      <div className="fine">
        <button type="button" disabled={!value} onClick={() => nudge(-1)}>−1분</button>
        <button type="button" disabled={!value} onClick={() => nudge(1)}>+1분</button>
        {onNext ? <button type="button" className="ok" onClick={onNext}>다음 시간</button> : <button type="button" className="ok" onClick={onClose}>완료</button>}
      </div>
    </div>
  );
}

// 옆으로 넘기며 누르는 자동완성 단추
export function Ideas({ label, list, onPick }) {
  if (!list.length) return null;
  return (
    <div className="ideas" role="group" aria-label={label}>{list.map((x) => (
      <button type="button" key={x.key} onClick={() => onPick(x)}><b>{x.text}</b>{x.sub && <small>{x.sub}</small>}</button>
    ))}</div>
  );
}

// 저장된 운행자와 코스에서 더 쓰지 않는 것을 뺀다
export function BookSheet({ book, onDrop, onClose }) {
  const { say } = useApp();
  const [busy, setBusy] = useState(false);
  async function drop(kind, id) {
    setBusy(true);
    try {
      await api.dropRideBook(kind, id);
      onDrop(kind, id);
    } catch (err) {
      say(errorText(err));
    }
    setBusy(false);
  }
  const row = (kind, id, name, sub) => (
    <div className="saved" key={kind + id}><span>{name}{sub && <small>{sub}</small>}</span><button type="button" disabled={busy} aria-label={`${name} 빼기`} onClick={() => drop(kind, id)}><Icon name="close" size={18} /></button></div>
  );
  return (
    <Sheet label="저장된 목록" onClose={onClose}>
      <p>저장된 목록<span className="t">시간표를 확정하면 저절로 저장되고 관리자에게만 보여요. 여기서 빼도 이미 올린 시간표는 그대로예요.</span></p>
      <div className="scroll">
        {book.people.length > 0 && <h3>운행자</h3>}
        {book.people.map((x) => row('person', x.id, x.name, x.phone))}
        {book.courses.length > 0 && <h3>코스</h3>}
        {book.courses.map((x) => row('course', x.id, [x.car.name, x.car.area].filter(Boolean).join(' '), `${x.title} · ${x.car.stops.map((s) => s.place).join(', ')}`))}
      </div>
      <button type="button" className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}

export const courseSub = (x) => [x.title, x.car.driver, x.car.stops[0] && `${korTime(x.car.stops[0].time)}부터 ${x.car.stops.length}곳`].filter(Boolean).join(' · ');
