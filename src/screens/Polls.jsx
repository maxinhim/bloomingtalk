import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { MAX_OPTIONS, optionText, winners } from '../../shared/poll.js';
import * as api from '../lib/api.js';
import { addDays, koreaDay, koreaToday, monthDay, weekday } from '../lib/dates.js';
import { errorText } from '../lib/format.js';
import { clearNote, onPush } from '../lib/push.js';
import { back, go } from '../lib/router.js';
import AppHeader from '../AppHeader.jsx';
import NewsTabs, { useNewsSwipe } from '../NewsTabs.jsx';
import Pull from '../Pull.jsx';
import { Aff, Avatar, BackHeader, Confirm, Empty, enterMoves, Fab, Icon, Segments, Sheet, SubmitBar, To, useApp, useLoad, useWrong, Wait } from '../ui.jsx';
import { remember, useRemembered } from './Feed.jsx';

// 종료 시간은 휴대폰이 어디에 있든 한국 시간으로 적고 보여준다
const koreaTime = (iso) => new Date(new Date(iso).getTime() + 9 * 3600000).toISOString().slice(11, 16);
function endText(iso) {
  const day = koreaDay(iso);
  const [h, m] = koreaTime(iso).split(':').map(Number);
  const name = { [koreaToday()]: '오늘', [addDays(koreaToday(), 1)]: '내일' }[day] ?? `${monthDay(day)}(${'일월화수목금토'[weekday(day)]})`;
  return `${name} ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m ? ` ${m}분` : ''}까지`;
}
const PollState = ({ closed }) => <span className={closed ? 'st c' : 'st'}>{closed ? '종료' : '진행 중'}</span>;
const rules = (p) => [p.is_multi && '복수 선택', p.is_anon && '익명 투표'];
const joined = (parts) => parts.filter(Boolean).join(' · ');

// 광고 탭의 각종투표
export function Polls() {
  const { me, refreshBadges } = useApp();
  remember('polls');
  const fetch = useCallback(() => { refreshBadges(); return api.listPolls(); }, [refreshBadges]);
  const { data: polls, failed, load, main } = useRemembered('polls', 'all', fetch);
  const swipe = useNewsSwipe('polls');
  return (
    <>
      <AppHeader tab="home" title="각종투표" />
      <Pull onRefresh={load} />
      <main {...main} {...swipe}>
        <NewsTabs value="polls" />
        <Wait ready={polls} failed={failed} onRetry={load} />
        {polls?.length === 0 && <div className="empty"><Icon name="vote" size={40} />아직 올라온 투표가 없어요.<br />{me.is_admin ? '아래 투표 만들기에서 올릴 수 있어요.' : '투표가 올라오면 여기에서 참여할 수 있어요.'}</div>}
        {polls?.map((p) => (
          <button key={p.id} className={p.closed ? 'pollrow over' : 'pollrow'} onClick={() => go(`poll-${p.id}`)}>
            <span>
              <span className="states"><PollState closed={p.closed} />{rules(p).filter(Boolean).map((x) => <span key={x} className="st c">{x}</span>)}</span>
              <b>{p.title}</b>
              {p.top.length > 0 && <span className="best">1위 {p.top.map((x) => optionText(p.kind, x)).join(', ')}</span>}
              <small>{joined([`${p.voters}명 참여`, !p.closed && p.ends_at && endText(p.ends_at)])}</small>
            </span>
            {!p.closed && <i className={p.voted ? 'done' : ''}>{p.voted ? '투표완료' : '투표하기'}</i>}
          </button>
        ))}
      </main>
      {me.is_admin && <Fab onClick={() => go('newpoll')}>투표 만들기</Fab>}
    </>
  );
}

// 투표 하나: 고르기, 항목별 결과, 관리자 메뉴
export function Poll({ id }) {
  const { me, say, refreshBadges } = useApp();
  const { data: p, failed, load } = useLoad(() => api.getPoll(id));
  const [picked, setPicked] = useState(null); // 고르는 중인 항목들. null이면 결과를 보는 중
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  const voted = !!p?.options.some((o) => o.mine);
  const choosing = !!p && !p.closed && (!voted || picked !== null);
  const mine = p?.options.filter((o) => o.mine).map((o) => o.id) ?? [];
  // 그사이 없어진 항목은 고른 것에서 뺀다
  const chosen = (picked ?? mine).filter((x) => p?.options.some((o) => o.id === x));

  // 보고 있는 동안 투표가 끝나면 새로 받는다
  useEffect(() => {
    const tag = `poll-${id}`;
    clearNote(tag);
    const onShow = () => { if (document.visibilityState === 'visible') { load(); clearNote(tag); } };
    document.addEventListener('visibilitychange', onShow);
    const off = onPush((pushed) => pushed === tag && load());
    return () => { document.removeEventListener('visibilitychange', onShow); off(); };
  }, [id]);

  async function run(work, done) {
    setBusy(true);
    try {
      await work();
      setSheet(null);
      say(done);
      return true;
    } catch (e) {
      say(errorText(e));
      return false;
    } finally {
      setBusy(false);
      refreshBadges();
    }
  }
  const pick = (key) => {
    const has = chosen.includes(key);
    if (p.is_multi) setPicked(has ? chosen.filter((x) => x !== key) : [...chosen, key]);
    else setPicked(has ? [] : [key]);
  };
  async function send() {
    if (await run(() => api.vote(id, chosen), chosen.length ? '투표했어요' : '투표를 취소했어요')) {
      await load();
      setPicked(null);
    } else load();
  }
  const best = p?.closed ? winners(p.options).map((o) => o.id) : [];

  return (
    <>
      <BackHeader title="투표" fallback="polls">
        {me.is_admin && p && <button className="ic" aria-label="투표 메뉴" onClick={() => setSheet('menu')}><Icon name="more" /></button>}
      </BackHeader>
      <main>
        <Wait ready={!!p} failed={failed} onRetry={load} />
        {p && (
          <>
            <div className="ridetop">
              <PollState closed={p.closed} />
              <h2>{p.title}</h2>
              <p>{joined([...rules(p), !p.closed && p.ends_at && endText(p.ends_at)])}</p>
              <p className="t">{joined([p.author && `${p.author}님이 올림`, `${p.voters}명 참여`])}</p>
            </div>
            <div className="ballot" role={choosing ? (p.is_multi ? 'group' : 'radiogroup') : 'list'} aria-label={p.title}>
              {p.options.map((o) => (
                <Choice key={o.id} option={o} poll={p} choosing={choosing} on={choosing ? chosen.includes(o.id) : o.mine} best={best.includes(o.id)}
                  onPick={() => pick(o.id)} onPhoto={() => setSheet({ photo: o })} onPeople={() => setSheet({ people: o })} />
              ))}
            </div>
            {choosing && p.can_add && p.options.length < MAX_OPTIONS && <AddOption poll={p} onAdded={(key) => { if (key) setPicked(p.is_multi ? [...chosen, key] : [key]); return load(); }} />}
            {p.is_anon ? <p className="note">익명 투표라서 누가 무엇을 골랐는지 보이지 않아요</p>
              : <button className="link" onClick={() => go(`votes-${id}`)}>투표 현황 보기</button>}
          </>
        )}
      </main>
      {choosing && (
        <div className="bar">
          {voted && <button className="btn g" onClick={() => setPicked(null)}>취소</button>}
          <button className="btn done" disabled={busy || (!voted && !chosen.length)} onClick={send}>{busy ? '보내는 중' : voted && !chosen.length ? '투표 취소하기' : '투표하기'}</button>
        </div>
      )}
      {p && !p.closed && !choosing && <div className="bar"><button className="btn g" onClick={() => setPicked(mine)}>다시 투표하기</button></div>}
      {sheet?.photo && (
        <Sheet label={optionText(p.kind, sheet.photo.label)} onClose={() => setSheet(null)}>
          <img className="pollpic" src={api.pollPhotoUrl(sheet.photo.photo)} alt={sheet.photo.label} />
          <button className="btn g" onClick={() => setSheet(null)}>닫기</button>
        </Sheet>
      )}
      {sheet?.people && (
        <Sheet label="투표한 사람" onClose={() => setSheet(null)}>
          <p>{optionText(p.kind, sheet.people.label)}<span className="t">{sheet.people.n}명</span></p>
          <PeopleRows people={sheet.people.people} />
          <button className="btn g" data-safe onClick={() => setSheet(null)}>닫기</button>
        </Sheet>
      )}
      {sheet === 'menu' && (
        <Sheet label="투표 메뉴" onClose={() => setSheet(null)}>
          {!p.closed && <button className="btn g" onClick={() => go(`editpoll-${id}`)}>수정하기</button>}
          <button className="btn g" onClick={() => go(`copypoll-${id}`)}>복제해서 새로 만들기</button>
          {!p.closed && <button className="btn g" onClick={() => setSheet('close')}>투표 종료하기</button>}
          <button className="btn g on" onClick={() => setSheet('delete')}>삭제하기</button>
          <button className="btn g" onClick={() => setSheet(null)}>닫기</button>
        </Sheet>
      )}
      {sheet === 'close' && (
        <Confirm label="투표 종료" note="끝내면 다시 열 수 없고, 투표한 사람에게 결과를 알려요" ok="종료하기" danger busy={busy}
          onOk={async () => { if (await run(() => api.closePoll(id), '투표를 끝냈어요')) { setPicked(null); } load(); }} onClose={() => setSheet(null)}>지금 투표를 끝낼까요?</Confirm>
      )}
      {sheet === 'delete' && (
        <Confirm label="투표 삭제" note="투표한 내용도 함께 지워지고 되돌릴 수 없어요" ok="삭제하기" danger busy={busy}
          onOk={async () => { if (await run(() => api.deletePoll(id), '투표를 삭제했어요')) back('polls'); }} onClose={() => setSheet(null)}>이 투표를 삭제할까요?</Confirm>
      )}
    </>
  );
}

// 항목 한 줄. 막대는 참여한 사람 가운데 고른 사람의 비율이다
function Choice({ option: o, poll: p, choosing, on, best, onPick, onPhoto, onPeople }) {
  const name = optionText(p.kind, o.label);
  const body = (
    <>
      {choosing && <i className={p.is_multi ? 'tick box' : 'tick'}>{on && <Icon name="check" size={16} />}</i>}
      <span className="what">
        <b>{name}{best && <span className="st">1위</span>}{!choosing && on && <span className="st">내 선택</span>}</b>
        <span className="gauge"><span style={{ width: `${p.voters ? (o.n / p.voters) * 100 : 0}%` }} /></span>
      </span>
    </>
  );
  return (
    <div className={`choice ${on ? 'on' : ''} ${best ? 'best' : ''}`} role={choosing ? undefined : 'listitem'}>
      {choosing ? <button className="main" role={p.is_multi ? 'checkbox' : 'radio'} aria-checked={on} onClick={onPick}>{body}</button> : <div className="main">{body}</div>}
      {o.photo && <button className="shot" aria-label={`${name} 사진 크게 보기`} onClick={onPhoto}><img src={api.pollPhotoUrl(o.photo)} alt="" loading="lazy" /></button>}
      {o.people?.length > 0 ? <button className="n" aria-label={`${name}, ${o.n}명, 투표한 사람 보기`} onClick={onPeople}>{o.n}명<Icon name="next" size={14} /></button> : <span className="n">{o.n}명</span>}
    </div>
  );
}

// 만든 사람이 허용했으면 누구나 항목을 더한다
function AddOption({ poll: p, onAdded }) {
  const { say } = useApp();
  const [label, setLabel] = useState(null);
  const [busy, setBusy] = useState(false);
  if (label === null) return <button className="btn soft add" onClick={() => setLabel('')}><Icon name="plus" size={20} />항목 추가</button>;
  async function add(e) {
    e.preventDefault();
    if (!label.trim()) return;
    setBusy(true);
    try {
      const { id } = await api.addPollOption(p.id, label);
      await onAdded(id);
      setLabel(null);
    } catch (err) {
      say(err.code === 'duplicate' ? '이미 있는 항목이에요' : errorText(err));
      onAdded();
    }
    setBusy(false);
  }
  return (
    <form className="trow addopt" onSubmit={add}>
      <input className="f" autoFocus aria-label="추가할 항목" type={p.kind === 'date' ? 'date' : 'text'} maxLength={60} placeholder="추가할 항목" value={label} onChange={(e) => setLabel(e.target.value)} />
      <button className="btn" disabled={busy || !label.trim()}>추가</button>
    </form>
  );
}

const PeopleRows = ({ people }) => (
  <div className="list voters">{people.map((v) => (
    <To key={v.id} id={v.id} className="al"><Avatar name={v.name} photo={v.avatar} /><span><b>{v.name}</b><Aff>{v.aff}</Aff>{v.picks && <span className="t">{v.picks.join(', ')}</span>}</span></To>
  ))}</div>
);

// 투표 현황: 항목별, 사람별, 아직 투표하지 않은 사람(관리자)
export function PollVotes({ id }) {
  const { me } = useApp();
  const [view, setView] = useState('option');
  const { data, failed, load } = useLoad(async () => {
    const [poll, missing] = await Promise.all([api.getPoll(id), me.is_admin ? api.pollMissing(id).catch((e) => { if (e.code === 'forbidden') return []; throw e; }) : null]);
    return { poll, missing };
  });
  const p = data?.poll;
  const people = new Map();
  p?.options.forEach((o) => o.people?.forEach((v) => {
    const seen = people.get(v.id) ?? { ...v, picks: [] };
    seen.picks.push(optionText(p.kind, o.label));
    people.set(v.id, seen);
  }));
  const everyone = [...people.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return (
    <>
      <BackHeader title="투표 현황" fallback={`poll-${id}`} />
      <main>
        <Wait ready={!!p} failed={failed} onRetry={load} />
        {p?.is_anon && <Empty>익명 투표라서 볼 수 없어요</Empty>}
        {p && !p.is_anon && (
          <>
            <Segments value={view} onChange={setView} options={[['option', '항목별'], ['person', `참여 ${everyone.length}`], ...(data.missing ? [['missing', `미참여 ${data.missing.length}`]] : [])]} />
            {view === 'option' && p.options.map((o) => (
              <section key={o.id} className="votes"><h2 className="sect">{optionText(p.kind, o.label)} <small>{o.n}명</small></h2>{o.n > 0 && <PeopleRows people={o.people} />}</section>
            ))}
            {view === 'person' && (everyone.length ? <PeopleRows people={everyone} /> : <Empty>아직 투표한 사람이 없어요</Empty>)}
            {view === 'missing' && (data.missing.length ? <PeopleRows people={data.missing} /> : <Empty>모두 투표했어요</Empty>)}
          </>
        )}
      </main>
    </>
  );
}

let keys = 0;
const blank = () => ({ key: ++keys, label: '' });
const Switch = ({ on, onChange, note, children }) => (
  <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}><span>{children}{note && <small>{note}</small>}</span><i className="sw" /></button>
);

// 관리자용. 투표를 만들거나 고친다. copying이면 id의 투표를 본떠 새로 만든다
export function PollForm({ id, copying }) {
  const { me, say } = useApp();
  const editing = !!id && !copying;
  const title = editing ? '투표 수정' : '투표 만들기';
  const { data: old, failed, load } = useLoad(async () => (id && me.is_admin ? api.getPoll(id) : null), [id]);
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const wrong = useWrong(d);
  useEffect(() => {
    if (old === undefined || d) return;
    const ends = editing && old.ends_at;
    setD({
      title: old?.title ?? '', kind: old?.kind ?? 'text',
      // 본뜰 때 사진은 옮기지 않는다
      options: old ? old.options.map((o) => ({ key: ++keys, label: o.label, ...(editing && { id: o.id, n: o.n, saved: o.photo }) })) : [blank(), blank(), blank()],
      is_multi: old?.is_multi ?? false, is_anon: old?.is_anon ?? false, can_add: old?.can_add ?? false,
      ending: !!ends, day: ends ? koreaDay(ends) : addDays(koreaToday(), 7), time: ends ? koreaTime(ends) : '18:00', tell: true,
    });
  }, [old]);
  const set = (change) => setD((prev) => ({ ...prev, ...change }));
  const started = editing && !!d?.options.some((o) => o.n > 0);
  const patch = (key, change) => setD((prev) => ({ ...prev, options: prev.options.map((o) => (o.key === key ? { ...o, ...change } : o)) }));

  // 형식을 바꾸어도 적던 항목은 잃지 않게 따로 둔다
  const other = useRef([]);
  function changeKind(kind) {
    const kept = other.current;
    other.current = d.options;
    set({ kind, options: kept.length || kind === 'date' ? kept : [blank(), blank(), blank()] });
  }
  function add() {
    const item = blank();
    flushSync(() => setD((prev) => ({ ...prev, options: [...prev.options, item] })));
    document.getElementById(`opt-${item.key}`).focus();
  }
  async function photo(item, e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const image = await api.pollPhoto(file);
      if (!image) throw new Error('size');
      patch(item.key, { photo: image });
    } catch {
      say('이 사진은 열 수 없어요');
    }
  }
  function toggleDay(day) {
    const had = d.options.find((o) => o.label === day);
    if (had?.n > 0) return say('이미 표를 받은 날짜는 뺄 수 없어요');
    if (!had && d.options.length >= MAX_OPTIONS) return say(`날짜는 ${MAX_OPTIONS}개까지 고를 수 있어요`);
    set({ options: had ? d.options.filter((o) => o !== had) : [...d.options, { ...blank(), label: day }].sort((a, b) => a.label.localeCompare(b.label)) });
  }

  async function submit(e) {
    e.preventDefault();
    if (!d.title.trim()) return wrong.fail('투표 제목을 적어주세요', 'title');
    const bare = d.options.find((o) => !o.label.trim() && (o.photo || o.id));
    if (bare) return wrong.fail('이 항목의 이름을 적어주세요', `opt-${bare.key}`);
    const options = d.options.filter((o) => o.label.trim());
    if (options.length < 2) return d.kind === 'date' ? wrong.fail('날짜를 2개 이상 골라주세요') : wrong.fail('항목을 2개 이상 적어주세요', `opt-${(d.options.find((o) => !o.label.trim()) ?? d.options[0])?.key}`);
    const twin = options.find((o, i) => options.findIndex((x) => x.label.trim() === o.label.trim()) < i);
    if (twin) return wrong.fail('같은 항목이 이미 있어요', `opt-${twin.key}`);
    const ends = d.ending ? new Date(`${d.day}T${d.time}:00+09:00`) : null;
    if (ends && !(ends > new Date())) return wrong.fail('종료 시간을 지금보다 뒤로 정해주세요', 'endday');
    setBusy(true);
    try {
      const saved = await api.savePoll({
        id: editing ? id : undefined, title: d.title, kind: d.kind, is_multi: d.is_multi, is_anon: d.is_anon, can_add: d.can_add, tell: d.tell,
        ends_at: ends && ends.toISOString(), options: options.map((o) => ({ id: o.id, label: o.label, photo: o.photo })),
      });
      say(editing ? '투표를 수정했어요' : '투표를 올렸어요');
      if (editing) back(`poll-${id}`);
      else go(`poll-${saved.id}`, { replace: true });
    } catch (err) {
      wrong.failed(err);
      setBusy(false);
    }
  }

  if (!me.is_admin) return <><BackHeader title={title} fallback="polls" /><main><Empty>관리자만 쓸 수 있어요</Empty></main></>;
  return (
    <>
      <BackHeader title={title} fallback="polls" />
      <main>
        <Wait ready={d} failed={failed} onRetry={load} />
        {d && (
          <form id="poll" className="pollform" onSubmit={submit} onKeyDown={enterMoves}>
            <label htmlFor="title">투표 제목</label>
            <input className="f" {...wrong.on('title')} maxLength={60} placeholder="예: 전교인 수련회 장소" value={d.title} onChange={(e) => set({ title: e.target.value })} />
            {wrong.why('title')}
            <p className="lab">항목</p>
            {!editing && <Segments options={[['text', '텍스트'], ['date', '날짜']]} value={d.kind} onChange={changeKind} />}
            {d.kind === 'date' ? (
              <Calendar days={d.options.map((o) => o.label)} onToggle={toggleDay} />
            ) : (
              <div className="opts">
                {d.options.map((o, i) => {
                  const image = o.photo === null ? null : o.photo ?? (o.saved && api.pollPhotoUrl(o.saved));
                  const name = `항목 ${i + 1}`;
                  return (
                    <div className="opt" key={o.key}>
                      <input className="f" {...wrong.on(`opt-${o.key}`)} aria-label={name} maxLength={60} placeholder={name} readOnly={o.n > 0} value={o.label} onChange={(e) => patch(o.key, { label: e.target.value })} />
                      {image ? <button type="button" className="shot" aria-label={`${name} 사진 빼기`} onClick={() => patch(o.key, { photo: o.saved ? null : undefined })}><img src={image} alt="" /><Icon name="close" size={14} /></button>
                        : <label className="ic upload"><Icon name="camera" size={22} /><input type="file" accept="image/*" aria-label={`${name} 사진 넣기`} onChange={(e) => photo(o, e)} /></label>}
                      {!o.n && d.options.length > 2 && <button type="button" className="ic" aria-label={`${name} 빼기`} onClick={() => set({ options: d.options.filter((x) => x !== o) })}><Icon name="close" size={18} /></button>}
                      {wrong.why(`opt-${o.key}`)}
                    </div>
                  );
                })}
                {d.options.length < MAX_OPTIONS && <button type="button" className="btn soft add" onClick={add}><Icon name="plus" size={20} />항목 추가</button>}
              </div>
            )}
            {started && <p className="t how after">이미 투표한 사람이 있어서 표를 받은 항목과 복수 선택, 익명 투표는 바꿀 수 없어요</p>}
            <p className="lab">설정</p>
            <div className="rows">
              <Switch on={d.ending} onChange={(ending) => set({ ending })} note={d.ending ? '' : '끄면 직접 종료할 때까지 받아요'}>종료 시간 정하기</Switch>
              {d.ending && (
                <div className="pair">
                  <input className="f" {...wrong.on('endday')} type="date" aria-label="종료 날짜" required min={koreaToday()} value={d.day} onChange={(e) => set({ day: e.target.value })} />
                  <input className="f" type="time" aria-label="종료 시각" required value={d.time} onChange={(e) => set({ time: e.target.value })} />
                  {wrong.why('endday')}
                </div>
              )}
              {!started && <Switch on={d.is_multi} onChange={(is_multi) => set({ is_multi })}>복수 선택</Switch>}
              {!started && <Switch on={d.is_anon} onChange={(is_anon) => set({ is_anon })} note={d.is_anon ? '항목별 인원만 보여요' : ''}>익명 투표</Switch>}
              <Switch on={d.can_add} onChange={(can_add) => set({ can_add })} note={d.can_add ? '투표하는 사람도 항목을 넣을 수 있어요' : ''}>선택항목 추가 허용</Switch>
              {!editing && <Switch on={d.tell} onChange={(tell) => set({ tell })} note={d.tell ? '교인 모두에게 새 투표 알림이 가요' : ''}>모두에게 알리기</Switch>}
            </div>
          </form>
        )}
      </main>
      {d && <SubmitBar form="poll" disabled={busy} note={wrong.why()}>{busy ? (editing ? '저장하는 중' : '올리는 중') : editing ? '저장' : '투표 올리기'}</SubmitBar>}
    </>
  );
}

// 여러 날짜를 눌러 고르는 달력
function Calendar({ days, onToggle }) {
  const now = koreaToday();
  const [month, setMonth] = useState(() => (days[0] ?? now).slice(0, 7));
  const first = `${month}-01`;
  const next = addDays(first, 32).slice(0, 7);
  const count = Number(addDays(`${next}-01`, -1).slice(8));
  const list = Array.from({ length: count }, (_, i) => addDays(first, i));
  return (
    <div className="cal">
      <div className="calhead">
        <button type="button" className="ic" aria-label="이전 달" disabled={month <= now.slice(0, 7)} onClick={() => setMonth(addDays(first, -1).slice(0, 7))}><Icon name="back" size={20} /></button>
        <b aria-live="polite">{+month.slice(0, 4)}년 {+month.slice(5)}월</b>
        <button type="button" className="ic" aria-label="다음 달" onClick={() => setMonth(next)}><Icon name="next" size={20} /></button>
      </div>
      <div className="calgrid">
        {[...'일월화수목금토'].map((x) => <small key={x} aria-hidden="true">{x}</small>)}
        {list.map((day, i) => (
          <button type="button" key={day} style={i ? undefined : { gridColumnStart: weekday(day) + 1 }} disabled={day < now && !days.includes(day)} aria-pressed={days.includes(day)}
            aria-label={optionText('date', day)} onClick={() => onToggle(day)}>{i + 1}</button>
        ))}
      </div>
      <p className="t">{days.length ? days.map((day) => optionText('date', day)).join(', ') : '날짜를 눌러 여러 개 고를 수 있어요'}</p>
    </div>
  );
}
