import { useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { back, go } from '../lib/router.js';
import { errorText } from '../lib/format.js';
import { BackHeader, Empty, Failed, Sheet, useApp } from '../ui.jsx';
import { clearFeeds } from './Feed.jsx';
import { useSermon } from './Sermon.jsx';

const SUMMARY_FORMAT = `여는 문단

1. 첫째 대지 제목 (1-6절)
답: 한 줄 답
- 내용
적용: 적용할 점

2. 둘째 대지 제목 (7-9절)`;

// 가장 가까운 지난 주일(오늘이 주일이면 오늘)
function lastSunday() {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay());
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

// 관리자용. id가 없으면 새 설교, date는 달력에서 고른 날짜
export default function SermonForm({ id, date }) {
  const { me } = useApp();
  const { sermon, failed, load } = useSermon(id);
  const title = id ? '설교 수정' : '설교 등록';
  if (!me.is_admin) return <><BackHeader title={title} fallback="morning" /><main><Empty>관리자만 쓸 수 있어요.</Empty></main></>;
  if (id && !sermon) return <><BackHeader title={title} fallback="morning" /><main>{failed && <Failed onRetry={load} />}</main></>;
  return <Editor title={title} sermon={sermon} date={date} />;
}

function Editor({ title, sermon, date }) {
  const { say } = useApp();
  const [d, setD] = useState({
    preached_on: date || lastSunday(), title: '', subtitle: '', passage: '', scripture: '', summary: '',
    ...(sermon && Object.fromEntries(['preached_on', 'title', 'subtitle', 'passage', 'scripture', 'summary'].map((k) => [k, sermon[k]]))),
  });
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);

  // 새로 고쳐도 쓰던 내용이 남게 한다
  useEffect(() => {
    if (sermon) return;
    try {
      const saved = JSON.parse(localStorage.getItem('draft-sermon'));
      if (saved) setD((prev) => ({ ...prev, ...saved, ...(date && { preached_on: date }) }));
    } catch { /* 저장된 초안이 없거나 깨졌으면 새로 쓴다 */ }
  }, []);
  const set = (key, value) => setD((prev) => {
    const next = { ...prev, [key]: value };
    if (!sermon) localStorage.setItem('draft-sermon', JSON.stringify(next));
    return next;
  });

  async function submit(e) {
    e.preventDefault();
    if (!d.title.trim() || !d.passage.trim()) return say('제목과 성경 구절을 적어주세요');
    setBusy(true);
    try {
      const fields = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim()]));
      const { id } = await api.saveSermon(sermon?.id, fields);
      if (!sermon) localStorage.removeItem('draft-sermon');
      clearFeeds();
      say(sermon ? '저장했어요' : '설교를 등록했어요');
      if (sermon) back(`board-${id}`);
      else go(`board-${id}`, { replace: true });
    } catch (err) {
      say(errorText(err));
      setBusy(false);
    }
  }

  async function remove() {
    setAsking(false);
    try {
      await api.deleteSermon(sermon.id);
      clearFeeds();
      say('설교를 삭제했어요');
      go('morning', { replace: true });
    } catch (err) {
      say(errorText(err));
    }
  }

  const field = (key, label, props) => (
    <><label htmlFor={key}>{label}</label>
      <input className="f" id={key} value={d[key]} onChange={(e) => set(key, e.target.value)} {...props} /></>
  );
  const area = (key, label, props) => (
    <><label htmlFor={key}>{label}</label>
      <textarea className="f" id={key} value={d[key]} onChange={(e) => set(key, e.target.value)} {...props} /></>
  );

  return (
    <>
      <BackHeader title={title} fallback={sermon ? `board-${sermon.id}` : 'morning'}>
        <button className="done" form="sermon" disabled={busy}>{sermon ? '저장' : '등록'}</button>
      </BackHeader>
      <main>
        <form id="sermon" onSubmit={submit}>
          {field('preached_on', '주일 날짜', { type: 'date', required: true })}
          {field('title', '설교 제목', { maxLength: 100 })}
          {field('subtitle', '부제', { maxLength: 100 })}
          {field('passage', '성경 구절', { maxLength: 60, placeholder: '예: 시편 2편 1-12절' })}
          {area('summary', '설교 요약', { rows: 10, maxLength: 20000, placeholder: SUMMARY_FORMAT })}
          {area('scripture', '성경 본문', { rows: 6, maxLength: 20000, placeholder: '한 줄에 한 절씩, 절 번호로 시작해주세요' })}
        </form>
        {sermon && <button className="link" onClick={() => setAsking(true)}>설교 삭제</button>}
      </main>
      {asking && (
        <Sheet label="삭제 확인" onClose={() => setAsking(false)}>
          <p>이 설교를 삭제할까요?</p>
          <button className="btn g" onClick={() => setAsking(false)}>취소</button>
          <button className="btn" onClick={remove}>삭제</button>
        </Sheet>
      )}
    </>
  );
}
