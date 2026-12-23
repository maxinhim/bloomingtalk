import { useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { readBulletin } from '../lib/bulletin.js';
import { back } from '../lib/router.js';
import { sundayOf, today } from '../lib/dates.js';
import { errorText } from '../lib/format.js';
import { BackHeader, Empty, Failed, Icon, useApp } from '../ui.jsx';
import { forget } from './Feed.jsx';

let keys = 0;
const withKeys = (items) => items.map((x) => ({ ...x, key: ++keys }));

// 관리자용. 주보(한글 파일이나 PDF)를 고르면 '교회 광고'를 채워주고, 확인한 뒤 올린다
export default function NoticeForm() {
  const { me, say } = useApp();
  const [d, setD] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);

  const load = async () => {
    setFailed(false);
    try {
      const now = await api.getNotice();
      setD(now ? { ...now, items: withKeys(now.items) } : { week: sundayOf(today()), items: [] });
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => { if (me.is_admin) load(); }, []);

  async function pick(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setReading(true);
    try {
      const { items, week } = await readBulletin(file);
      if (!items.length) say("이 파일에서 '교회 광고'를 찾지 못했어요. 아래에 직접 적어주세요");
      else {
        setD({ week: week ?? sundayOf(today()), items: withKeys(items) });
        say(`광고 ${items.length}개를 가져왔어요. 확인하고 올려주세요`);
      }
    } catch (err) {
      say(err.code === 'locked' ? '암호가 걸린 파일이에요. 암호를 풀고 다시 골라주세요' : '이 파일은 열 수 없어요. HWP나 PDF로 저장해주세요');
    }
    setReading(false);
  }

  async function submit(e) {
    e.preventDefault();
    const items = d.items.filter((x) => x.title.trim() || x.body.trim()).map(({ title, body }) => ({ title, body }));
    if (!items.length) return say('광고를 하나 이상 적어주세요');
    if (items.some((x) => !x.title.trim())) return say('제목이 빈 광고가 있어요');
    setBusy(true);
    try {
      await api.saveNotice({ id: d.id, week: d.week, items });
      forget('home');
      say('메인 화면의 광고를 바꿨어요');
      back('home');
    } catch (err) {
      say(errorText(err));
      setBusy(false);
    }
  }

  const change = (key, value) => setD((prev) => ({ ...prev, items: prev.items.map((x) => (x.key === key ? { ...x, ...value } : x)) }));
  const title = '교회 광고 올리기';
  if (!me.is_admin) return <><BackHeader title={title} fallback="home" /><main><Empty>관리자만 쓸 수 있어요.</Empty></main></>;
  return (
    <>
      <BackHeader title={title} fallback="home">
        {d && <button className="done" form="notice" disabled={busy || reading}>{busy ? '올리는 중' : '올리기'}</button>}
      </BackHeader>
      <main>
        {failed && <Failed onRetry={load} />}
        {d && (
          <form id="notice" onSubmit={submit}>
            <label className="photo pdf"><Icon name="calendar" /><span><b>{reading ? '주보를 읽는 중이에요' : '주보 파일 고르기'}</b><small>한글(HWP)이나 PDF에서 교회 광고만 가져와요</small></span>
              <input type="file" accept=".hwp,.pdf,application/pdf,application/x-hwp,application/haansofthwp,application/vnd.hancom.hwp" disabled={reading} onChange={pick} /></label>
            <label htmlFor="week">주보 날짜</label>
            <input className="f" id="week" type="date" required value={d.week} onChange={(e) => setD({ ...d, week: e.target.value })} />
            <p className="lab">광고 {d.items.length > 0 && `${d.items.length}개`}</p>
            {d.items.map((x, i) => (
              <div className="ad" key={x.key}>
                <input aria-label={`광고 ${i + 1} 제목`} placeholder="제목" maxLength={60} value={x.title} onChange={(e) => change(x.key, { title: e.target.value })} />
                <button type="button" aria-label={`광고 ${i + 1} 빼기`} onClick={() => setD({ ...d, items: d.items.filter((y) => y !== x) })}>빼기</button>
                <textarea aria-label={`광고 ${i + 1} 내용`} placeholder="내용" maxLength={1000} rows={2} value={x.body} onChange={(e) => change(x.key, { body: e.target.value })} />
              </div>
            ))}
            {d.items.length < 40 && <button type="button" className="add" onClick={() => setD({ ...d, items: [...d.items, ...withKeys([{ title: '', body: '' }])] })}><Icon name="plus" size={22} />광고 추가</button>}
          </form>
        )}
      </main>
    </>
  );
}
