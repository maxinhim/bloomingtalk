import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import * as api from '../lib/api.js';
import { readBulletin } from '../lib/bulletin.js';
import { back } from '../lib/router.js';
import { sundayOf, today } from '../lib/dates.js';
import { BackHeader, Empty, enterMoves, Icon, Resume, SubmitBar, useApp, useWrong, Wait } from '../ui.jsx';
import { forget } from './Feed.jsx';

let keys = 0;
const withKeys = (items) => items.map((x) => ({ ...x, key: ++keys }));

// 올리기 전에 화면을 나가도 적던 것을 이 기기에 남겨 둔다. was는 고치기 시작할 때 올라와 있던 광고다
const DRAFT = 'draft-notice';
function readDraft(was) {
  try {
    const kept = JSON.parse(localStorage.getItem(DRAFT));
    return kept?.was === was ? kept : null;
  } catch {
    return null;
  }
}

// 관리자용. 주보(한글 파일이나 PDF)를 고르면 '교회 광고'를 채워주고, 확인한 뒤 올린다
export default function NoticeForm() {
  const { me, say } = useApp();
  const [d, setD] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [resumed, setResumed] = useState(false);
  const was = useRef({}); // 올라와 있는 광고. text는 그것을 견주어 볼 글
  const wrong = useWrong(d);

  const load = async () => {
    setFailed(false);
    try {
      const now = await api.getNotice();
      const base = now ?? { week: sundayOf(today()), items: [] };
      was.current = { base, text: JSON.stringify(now) };
      const kept = readDraft(was.current.text);
      setResumed(!!kept);
      setD({ ...base, ...(kept && { id: kept.id ?? undefined, week: kept.week }), items: withKeys((kept ?? base).items) });
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => { if (me.is_admin) load(); }, []);
  // 고친 것을 모두 이리로 보낸다
  const edit = (change) => setD((prev) => {
    const next = { ...prev, ...change(prev) };
    localStorage.setItem(DRAFT, JSON.stringify({ was: was.current.text, id: next.id ?? null, week: next.week, items: next.items.map(({ title, body }) => ({ title, body })) }));
    return next;
  });
  function startOver() {
    const old = d;
    localStorage.removeItem(DRAFT);
    setResumed(false);
    setD({ ...was.current.base, items: withKeys(was.current.base.items) });
    say('올라와 있는 광고로 되돌렸어요', { label: '다시 이어 쓰기', run: () => edit(() => ({ ...old, id: old.id })) });
  }

  async function pick(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setReading(true);
    try {
      const { items, week } = await readBulletin(file);
      if (!items.length) say("이 파일에서 '교회 광고'를 찾지 못했어요. 아래에 직접 적어주세요.");
      else {
        edit(() => ({ id: undefined, week: week ?? sundayOf(today()), items: withKeys(items) }));
        say(`광고 ${items.length}개를 가져왔어요. 확인하고 올려주세요.`);
      }
    } catch (err) {
      say(err.code === 'locked' ? '암호가 걸린 파일이에요. 암호를 풀고 다시 골라주세요.' : '이 파일은 열 수 없어요. HWP나 PDF로 저장해주세요.');
    }
    setReading(false);
  }

  async function submit(e) {
    e.preventDefault();
    const items = d.items.filter((x) => x.title.trim() || x.body.trim()).map(({ title, body }) => ({ title, body }));
    if (!items.length) return wrong.fail('광고를 하나 이상 적어주세요');
    const bare = d.items.find((x) => !x.title.trim() && x.body.trim());
    if (bare) return wrong.fail('이 광고의 제목을 적어주세요', `ad-${bare.key}`);
    setBusy(true);
    try {
      await api.saveNotice({ id: d.id, week: d.week, items });
      localStorage.removeItem(DRAFT);
      forget('home');
      say('메인 화면의 광고를 바꿨어요');
      back('home');
    } catch (err) {
      wrong.failed(err);
      setBusy(false);
    }
  }

  const change = (key, value) => edit((prev) => ({ items: prev.items.map((x) => (x.key === key ? { ...x, ...value } : x)) }));
  function add() {
    const [item] = withKeys([{ title: '', body: '' }]);
    flushSync(() => edit((prev) => ({ items: [...prev.items, item] })));
    document.getElementById(`ad-${item.key}`).focus();
  }
  function drop(item, at) {
    edit((prev) => ({ items: prev.items.filter((x) => x !== item) }));
    say(`${item.title.trim() ? `'${item.title.trim()}' 광고를` : '광고를'} 뺐어요`, { label: '되돌리기', run: () => edit((prev) => ({ items: prev.items.toSpliced(at, 0, item) })) });
  }
  const title = '광고 등록';
  if (!me.is_admin) return <><BackHeader title={title} fallback="home" /><main><Empty>관리자만 쓸 수 있어요</Empty></main></>;
  return (
    <>
      <BackHeader title={title} fallback="home" />
      <main>
        <Wait ready={d} failed={failed} onRetry={load} />
        {d && (
          <form id="notice" onSubmit={submit} onKeyDown={enterMoves}>
            {resumed && <Resume reset="되돌리기" onReset={startOver}>아직 올리지 않은 내용이에요</Resume>}
            <label className="photo pdf"><Icon name="file" /><span><b>{reading ? '주보를 읽는 중이에요' : '주보 파일 고르기'}</b><small>한글(HWP)이나 PDF에서 교회 광고만 가져와요</small></span>
              <input type="file" accept=".hwp,.pdf,application/pdf,application/x-hwp,application/haansofthwp,application/vnd.hancom.hwp" disabled={reading} onChange={pick} /></label>
            <label htmlFor="week">주보 날짜</label>
            <input className="f" id="week" type="date" required value={d.week} onChange={(e) => edit(() => ({ week: e.target.value }))} />
            <p className="lab">광고 {d.items.length > 0 && `${d.items.length}개`}</p>
            <p className="t how">내용을 <b>12월 31일 밤 11시. 본교회당.</b>처럼 날짜로 시작하면 ‘일정’에, 아니면 ‘알려드려요’에 나와요</p>
            {d.items.map((x, i) => (
              <div className="ad" key={x.key}>
                <input {...wrong.on(`ad-${x.key}`)} aria-label={`광고 ${i + 1} 제목`} placeholder="제목" maxLength={60} value={x.title} onChange={(e) => change(x.key, { title: e.target.value })} />
                <button type="button" aria-label={`광고 ${i + 1} 빼기`} onClick={() => drop(x, i)}>빼기</button>
                <textarea aria-label={`광고 ${i + 1} 내용`} placeholder="내용" maxLength={1000} rows={2} value={x.body} onChange={(e) => change(x.key, { body: e.target.value })} />
                {wrong.why(`ad-${x.key}`)}
              </div>
            ))}
            {d.items.length < 40 && <button type="button" className="btn soft add" onClick={add}><Icon name="plus" size={22} />광고 추가</button>}
          </form>
        )}
      </main>
      {d && <SubmitBar form="notice" disabled={busy || reading} note={wrong.why()}>{busy ? '올리는 중' : '올리기'}</SubmitBar>}
    </>
  );
}
