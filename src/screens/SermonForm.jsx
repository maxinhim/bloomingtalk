import { useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { readManuscript } from '../lib/manuscript.js';
import { back, go } from '../lib/router.js';
import { sermonName } from '../lib/dates.js';
import { errorText } from '../lib/format.js';
import { BackHeader, Confirm, Empty, enterMoves, FilePick, Resume, SubmitBar, useApp, useWrong, Wait } from '../ui.jsx';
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

// 관리자용. id가 없으면 새 설교, date는 미리 채울 날짜
export default function SermonForm({ id, date }) {
  const { me } = useApp();
  const { sermon, failed, load } = useSermon(id);
  const title = id ? '설교 직접 수정' : '설교문 추가';
  if (!me.is_admin) return <><BackHeader title={title} fallback="morning" /><main><Empty>관리자만 쓸 수 있어요</Empty></main></>;
  if (id && !sermon) return <><BackHeader title={title} fallback="morning" /><main><Wait ready={false} failed={failed} onRetry={load} /></main></>;
  return <Editor title={title} sermon={sermon} date={date} />;
}

function Editor({ title, sermon, date }) {
  const { say } = useApp();
  const blank = { preached_on: date || lastSunday(), title: '', subtitle: '', passage: '', scripture: '', summary: '' };
  const [d, setD] = useState({
    ...blank,
    ...(sermon && Object.fromEntries(['preached_on', 'title', 'subtitle', 'passage', 'scripture', 'summary'].map((k) => [k, sermon[k]]))),
  });
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [taken, setTaken] = useState(null); // 같은 날짜에 이미 올라와 있는 설교
  const [resumed, setResumed] = useState(false);
  const wrong = useWrong(d);

  // 새로 고쳐도 쓰던 내용이 남게 한다
  useEffect(() => {
    if (sermon) return;
    try {
      const saved = JSON.parse(localStorage.getItem('draft-sermon'));
      if (!saved) return;
      setD((prev) => ({ ...prev, ...saved, ...(date && { preached_on: date }) }));
      setResumed(['title', 'subtitle', 'passage', 'scripture', 'summary'].some((key) => saved[key]?.trim()));
    } catch { /* 저장된 초안이 없거나 깨졌으면 새로 쓴다 */ }
  }, []);
  const set = (key, value) => setD((prev) => {
    const next = { ...prev, [key]: value };
    if (!sermon) localStorage.setItem('draft-sermon', JSON.stringify(next));
    return next;
  });

  // 고친 것이 많을 수 있으니 쓰던 내용을 바꾸기 전으로 되돌릴 수 있게 한다
  function fill(next) {
    setD(next);
    if (!sermon) localStorage.setItem('draft-sermon', JSON.stringify(next));
  }
  async function pick(file) {
    const found = await readManuscript(file);
    if (!found.title && !found.passage && !found.summary) return say('이 파일에서 설교 제목과 성경 구절을 찾지 못했어요. 아래에 직접 적어주세요.');
    const was = d;
    fill({ ...d, ...found });
    say(found.summary ? '설교문에서 요약까지 채웠어요. 올리기 전에 읽어보고 다듬어주세요.' : '설교문에서 가져왔어요. 대지를 찾지 못해 요약은 비어 있으니 직접 적어주세요.', { label: '되돌리기', run: () => fill(was) });
  }

  function startOver() {
    const was = d;
    setResumed(false);
    setD(blank);
    localStorage.removeItem('draft-sermon');
    say('쓰던 설교를 비웠어요', { label: '되돌리기', run: () => { setD(was); localStorage.setItem('draft-sermon', JSON.stringify(was)); } });
  }

  async function submit(e) {
    e.preventDefault();
    if (!d.title.trim()) return wrong.fail('설교 제목을 적어주세요', 'title');
    if (!d.passage.trim()) return wrong.fail('성경 구절을 적어주세요', 'passage');
    await save(sermon?.id);
  }

  async function save(target) {
    setTaken(null);
    setBusy(true);
    try {
      const fields = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim()]));
      const saved = await api.saveSermon(target, fields);
      if (!saved) {
        setBusy(false);
        return wrong.fail('그 사이 삭제된 설교예요. 적은 내용은 그대로 있어요.');
      }
      const { id } = saved;
      if (!sermon) localStorage.removeItem('draft-sermon');
      clearFeeds();
      say(target === sermon?.id ? (sermon ? '저장했어요' : '설교를 올렸어요') : '새 내용으로 바꿨어요');
      if (sermon && target === sermon.id) back(`board-${id}`);
      else go(`board-${id}`, { replace: true });
    } catch (err) {
      // 설교는 날짜마다 하나다. 이미 있으면 그 설교를 새 내용으로 바꿀지 묻는다
      const same = err.code === 'duplicate' && await api.listBoards().then((list) => list.find((b) => b.preached_on === d.preached_on), () => null);
      if (same) setTaken(same);
      else wrong.failed(err);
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
      <input className="f" {...wrong.on(key)} value={d[key]} onChange={(e) => set(key, e.target.value)} {...props} />{wrong.why(key)}</>
  );
  const area = (key, label, hint, props) => (
    <><label htmlFor={key}>{label}</label>
      <p className="t how">{hint}</p>
      <textarea className="f" id={key} value={d[key]} onChange={(e) => set(key, e.target.value)} {...props} /></>
  );

  return (
    <>
      <BackHeader title={title} fallback={sermon ? `board-${sermon.id}` : 'morning'} />
      <main>
        <form id="sermon" onSubmit={submit} onKeyDown={enterMoves}>
          {resumed && <Resume onReset={startOver}>전에 쓰던 설교예요</Resume>}
          <FilePick label="설교문 파일 고르기" hint="제목과 성경 본문, 설교 요약을 채워요. PDF보다 한글(HWP)이 더 정확해요" busy={reading} onBusy={setReading} onPick={pick} />
          {field('preached_on', '주일 날짜', { type: 'date', required: true })}
          {field('title', '설교 제목', { maxLength: 100, placeholder: '예: 함께 걷는 길' })}
          {field('subtitle', '부제 (선택)', { maxLength: 100 })}
          {field('passage', '성경 구절', { maxLength: 60, placeholder: '예: 시편 2편 1-12절' })}
          {area('summary', '설교 요약 (선택)', <>줄 앞에 <b>1.</b>, <b>답:</b>, <b>-</b>, <b>적용:</b>을 붙이면 알아보기 좋게 나뉘어요</>, { rows: 10, maxLength: 20000, placeholder: SUMMARY_FORMAT })}
          {area('scripture', '성경 본문 (선택)', '한 줄에 한 절씩, 절 번호로 시작해주세요', { rows: 6, maxLength: 20000 })}
        </form>
        {sermon && <button className="link" onClick={() => setAsking(true)}>설교 삭제</button>}
      </main>
      <SubmitBar form="sermon" disabled={busy || reading} note={wrong.why()}>{busy ? (sermon ? '저장하는 중' : '올리는 중') : sermon ? '저장' : '올리기'}</SubmitBar>
      {taken && (
        <Confirm label="바꾸기 확인" ok="새 내용으로 바꾸기" careful onOk={() => save(taken.id)} onClose={() => setTaken(null)}
          note={`전에 올린 ‘${taken.title}’의 요약과 성경 본문은 사라지고, 나눈 묵상 글은 그대로 남아요.${sermon ? ' 지금 열어 둔 설교는 바뀌지 않아요.' : ''}`}>
          {sermonName(taken.preached_on)}가 이미 있어요. 지금 적은 내용으로 바꿀까요?
        </Confirm>
      )}
      {asking && (
        <Confirm label="삭제 확인" ok="삭제하기" danger onOk={remove} onClose={() => setAsking(false)}>이 설교를 삭제할까요?</Confirm>
      )}
    </>
  );
}
