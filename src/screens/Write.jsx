import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { MAX_PHOTOS } from '../../shared/photo.js';
import * as api from '../lib/api.js';
import { draftPhotos, dropDraft, dropWriting, getDraft, hasText, openDraft, saveDraft, saveWriting } from '../lib/draft.js';
import { back, finish, holdLeaving } from '../lib/router.js';
import { addDays, koreaToday, monthDay, sermonName } from '../lib/dates.js';
import { AUDIENCE, KINDS } from '../lib/kinds.js';
import { BackHeader, Confirm, Empty, enterMoves, Icon, Photo, Resume, Segments, Sheet, SubmitBar, Wait, farmName, realFarms, useApp, useWrong } from '../ui.jsx';
import { forget } from './Feed.jsx';
import { Cards, Sticker } from '../Items.jsx';
import DecoSheet from './DecoSheet.jsx';
import { hasSermonText, SermonPeek } from './SermonParts.jsx';

const BLANK = { ref: '', body: '', form: 'lines', items: ['', '', ''], title: '', place: '', contact: '', audience: 'all', farm: null, sticker: null, cards: [], group: null };

// 감사일기의 작성 양식
const FORMS = [['lines', '한줄감사'], ['free', '자유양식']];

// kind가 있으면 새 글, id가 있으면 수정. 묵상은 sermonId의 설교(없으면 가장 최근 설교)에 올린다
export default function Write({ kind, id, sermonId }) {
  const { me } = useApp();
  const [ready, setReady] = useState(kind === 'share' || (kind === 'thanks' && !me.is_pastor) ? {} : null);
  const [failed, setFailed] = useState(false);
  const [draft] = useState(() => (id ? null : openDraft(me.id, kind)));
  const load = async () => {
    setFailed(false);
    try {
      const original = id ? await api.getPost(id) : undefined;
      const board = original?.sermon_id ?? sermonId;
      const sermon = kind === 'morning' || original?.sermon_id ? await (board ? api.getSermon(board) : api.latestSermon()) : undefined;
      // 담당 교역자는 목장이 없어 자기 공동체의 목장 가운데 하나를 고른다
      const mine = me.is_pastor && !me.is_dept && ['morning', 'thanks'].includes(original?.kind ?? kind) && (await api.listOrg()).find((c) => c.id === me.community_id);
      setReady({ original, sermon, farms: mine ? realFarms(mine) : null });
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => { if (!ready) load(); }, []);

  const problem = id && !ready?.original?.mine ? '수정할 수 없는 글이에요' : kind === 'morning' && !ready?.sermon ? '아직 올라온 설교가 없어요' : '';
  if (!ready || problem) {
    return <><BackHeader title={id ? '글 수정' : KINDS[kind].write} fallback={kind ?? 'share'} /><main>{ready ? <Empty>{problem}</Empty> : <Wait ready={false} failed={failed} onRetry={load} />}</main></>;
  }
  const { original, sermon, farms } = ready;
  if (!id) {
    const { kind: _, photo: _old, photos: _photos, ...saved } = draft ?? {};
    return <Editor kind={kind} sermon={sermon} farms={farms} initial={{ ...BLANK, ...saved, ref: '' }} kept={draftPhotos(draft)} />;
  }
  const { ref, body, items, title, place, contact, audience, sticker, cards } = original;
  return <Editor kind={original.kind} original={original} sermon={sermon} farms={farms} initial={{ ref, body, form: items.length ? 'lines' : 'free', items: items.length ? items : BLANK.items, title, place, contact, audience, farm: audience === 'farm' ? original.audience_id : null, sticker, cards }} />;
}

const pictured = (blob) => ({ blob, url: URL.createObjectURL(blob) });

// kept는 임시 저장한 글에 있던 사진들
function Editor({ kind, original, sermon, farms, initial, kept = [] }) {
  const { me, say, cheer } = useApp();
  const [d, setD] = useState(initial);
  // 보일 순서대로. 이미 올라간 사진은 { id, url }, 새로 고른 사진은 { blob, url }
  const [photos, setPhotos] = useState(() => original?.photos ?? kept.map((x) => pictured(api.fromDataUrl(x))));
  const [adding, setAdding] = useState(false); // 고른 사진을 줄이는 중
  const [picked, setDay] = useState(koreaToday);
  const [picking, setPicking] = useState(null);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(null); // 나가려고 할 때 띄우는 창. 나가게 하는 함수를 담는다
  const [resumed, setResumed] = useState(() => !original && (hasText(initial) || kept.length > 0));
  const first = useRef({ d, photos }).current;
  const wrong = useWrong(d);
  const other = leaving && !original && getDraft(me.id)?.kind;
  const replaced = other !== kind && KINDS[other] ? other : null;
  const lines = kind === 'thanks' && d.form === 'lines';
  const focusLast = useRef(false);
  const set = (change) => setD((prev) => ({ ...prev, ...change }));

  // 공동체나 목장에 공개하려는데 소속이 없는지, 담당 교역자라 목장을 골라야 하는지
  const homeless = ['community', 'farm'].includes(d.audience) && !me.community_id && d.audience !== original?.audience;
  const choosing = d.audience === 'farm' && !!farms;
  const audiences = Object.entries(AUDIENCE).filter(([key]) => key !== 'farm' || !me.is_dept || d.audience === 'farm');
  // 묵상과 감사일기가 어느 날의 글인지. 밤 12시를 넘겨 쓰는 동안에도 처음 연 날짜를 지키고, 이틀이 지나면 오늘로 바꾼다
  const dated = !original && ['morning', 'thanks'].includes(kind);
  const now = koreaToday();
  const days = [[now, '오늘'], [addDays(now, -1), '어제']];
  const day = days.some(([date]) => date === picked) ? picked : now;
  const openTo = choosing ? '고른 목장 사람들만 볼 수 있어요' : AUDIENCE[d.audience].note;

  // 처음과 달라졌고, 새 글이면 적은 것이 있을 때만 나가기 전에 묻는다
  const changed = photos.length !== first.photos.length || photos.some((p, i) => p !== first.photos[i]) || JSON.stringify(d) !== JSON.stringify(first.d);
  const dirty = changed && (!!original || hasText(d) || photos.length > 0);
  useEffect(() => {
    if (original) return;
    if (dirty) saveWriting(me.id, { ...d, kind });
    else dropWriting(me.id);
  }, [d, dirty]);
  useEffect(() => {
    if (!dirty || busy) return undefined;
    return holdLeaving((leave, pressed) => {
      setOpening(false);
      setAsking(false);
      setPicking(null);
      // 창이 떠 있을 때 뒤로 버튼을 누르면 창만 닫는다
      setLeaving((open) => (open && pressed ? null : { leave }));
    });
  }, [dirty, busy]);
  // 뺀 사진도 '되돌리기'로 살릴 수 있으니 화면을 떠날 때 한꺼번에 치운다
  const seen = useRef(new Set()).current;
  photos.forEach((p) => p.blob && seen.add(p.url));
  useEffect(() => () => seen.forEach((url) => URL.revokeObjectURL(url)), []);

  // 붙이는 단추가 화면 아래에 있으니, 방금 붙인 것이 화면 밖이면 보이는 곳까지 옮긴다
  const added = useRef(null);
  useEffect(() => {
    if (added.current) document.querySelector(added.current)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    added.current = null;
  }, [d, photos]);

  async function pick(e) {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length || adding) return;
    const room = files.slice(0, MAX_PHOTOS - photos.length);
    const blobs = [];
    setAdding(true);
    // 휴대폰의 메모리가 모자라지 않게 한 장씩 줄인다
    for (const file of room) await api.shrink(file).then((blob) => blobs.push(blob), () => {});
    setAdding(false);
    if (blobs.length) {
      added.current = '#write .pv:last-of-type';
      setPhotos((prev) => [...prev, ...blobs.map(pictured)]);
    }
    if (room.length < files.length) say(`사진은 한 글에 ${MAX_PHOTOS}장까지 넣을 수 있어요`);
    else if (blobs.length < room.length) say(room.length > 1 ? `사진 ${room.length - blobs.length}장은 열 수 없어 뺐어요` : '이 사진은 열 수 없어요');
  }

  const addLine = (items) => { focusLast.current = true; set({ items: [...items, ''] }); };
  // 한줄감사는 엔터를 누르면 다음 줄로 간다. 마지막 줄이면 한 줄을 더한다
  const nextLine = (i, items) => {
    if (i < items.length - 1) document.getElementById(`one-${i + 1}`).focus();
    else if (items[i].trim() && items.length < 10) addLine(items);
    else document.getElementById(`one-${i}`).blur();
  };
  const onLineKey = (e, i) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    nextLine(i, d.items);
  };
  // 한글을 조합하는 중에 누른 엔터는 줄바꿈 글자로 들어온다. 붙여넣은 글의 줄바꿈은 띄어쓰기로 바꾼다
  const editLine = (e, i) => {
    const entered = ['insertLineBreak', 'insertParagraph'].includes(e.nativeEvent.inputType);
    const value = entered ? e.target.value.replace(/\n/g, '') : e.target.value.replace(/\s*\n\s*/g, ' ');
    const items = d.items.map((x, j) => (j === i ? value : x));
    set({ items });
    if (entered) nextLine(i, items);
  };
  function startOver() {
    const draft = getDraft(me.id);
    setResumed(false);
    setD({ ...BLANK, form: d.form });
    setPhotos([]);
    dropDraft(me.id);
    say('쓰던 글을 비웠어요', { label: '되돌리기', run: () => { setD(d); setPhotos(photos); if (draft) saveDraft(me.id, draft); } });
  }

  // 나가려고 할 때 띄운 창의 단추들
  const closeLeaving = () => flushSync(() => setLeaving(null));
  const waitPhotos = () => { closeLeaving(); return wrong.fail('사진을 넣고 있어요. 잠시 후 다시 눌러주세요.'); };
  function post() {
    closeLeaving(); // 창이 닫히며 옮기는 초점이 빠뜨린 칸으로 가는 초점을 빼앗지 않게 먼저 닫는다
    if (complete()) save();
  }
  async function keep() {
    const draft = { ...d, kind };
    if (adding) return waitPhotos();
    const images = (await Promise.all(photos.map((p) => api.toDataUrl(p.blob).catch(() => null)))).filter(Boolean);
    // 저장 공간이 모자라면 뒤의 사진부터 뺀다
    let n = images.length;
    while (n >= 0 && !saveDraft(me.id, { ...draft, photos: images.slice(0, n) })) n -= 1;
    if (n < 0) {
      closeLeaving();
      return wrong.fail('휴대폰의 저장 공간이 모자라 임시 저장하지 못했어요');
    }
    leave();
    return say(n === photos.length ? '임시 저장했어요. 다음에 이어서 쓸 수 있어요.' : n ? `저장 공간이 모자라 사진은 ${n}장만 임시 저장했어요` : '사진은 빼고 임시 저장했어요');
  }
  function leave() {
    if (!original) dropWriting(me.id);
    setLeaving(null);
    leaving.leave(original ? `post-${original.id}` : kind);
  }

  // 올릴 수 있게 다 적었는지. 아니면 빠뜨린 칸을 알린다
  function complete() {
    if (adding) return waitPhotos();
    if (kind === 'morning' && !d.body.trim()) return wrong.fail('묵상을 적어주세요', 'body');
    if (lines && !d.items.some((x) => x.trim())) return wrong.fail('감사한 일을 한 가지 이상 적어주세요', 'one-0');
    if (kind === 'thanks' && !lines && !d.body.trim()) return wrong.fail('감사한 일을 적어주세요', 'body');
    if (kind === 'share' && !d.title.trim()) return wrong.fail('물건 이름을 적어주세요', 'title');
    if (kind === 'comm' && !d.body.trim() && !photos.length) return wrong.fail('나눌 이야기를 적어주세요', 'body');
    if (homeless) return wrong.fail('내 페이지에서 공동체와 목장을 먼저 정해주세요. 또는 공개 범위를 바꿔주세요.');
    if (choosing && !d.farm) return wrong.fail('공개할 목장을 골라주세요', 'openfarm');
    return true;
  }

  function submit(e) {
    e.preventDefault();
    if (!complete()) return undefined;
    // 묵상과 감사일기는 실수로 올리지 않게 한 번 묻는다
    if (dated) return setAsking(true);
    return save();
  }

  async function save() {
    setAsking(false);
    setBusy(true);
    try {
      const { earned, grown } = await api.savePost({
        ...d, ...(kind === 'thanks' && (lines ? { body: '' } : { items: [] })), id: original?.id, kind, ...(dated && { day }), sermon: sermon?.id, photos,
      });
      if (original) {
        say('저장했어요');
        back(`post-${original.id}`);
      } else {
        dropWriting(me.id);
        if (getDraft(me.id)?.kind === kind) dropDraft(me.id);
        const list = sermon ? `board-${sermon.id}` : kind;
        forget(list);
        if (sermon) forget('morning');
        // 말씀의숲에서 쓰러 왔으면 그 숲으로 돌아간다
        const { from } = window.history.state ?? {};
        const next = from === 'forest' ? from : list;
        if (grown) cheer({ ...grown, earned, at: next });
        else say('올렸어요');
        finish(next);
      }
    } catch (err) {
      wrong.failed(err);
      setBusy(false);
    }
  }

  const field = (key, label, placeholder) => (
    <><label htmlFor={key}>{label}</label>
      <input className="f" id={key} maxLength={60} placeholder={placeholder} value={d[key]} onChange={(e) => set({ [key]: e.target.value })} /></>
  );
  const area = (label, placeholder, plain, rows = 7) => (
    <>{!plain && <label htmlFor="body">{label}</label>}
      <textarea className="f" {...wrong.on('body')} aria-label={label} rows={rows} maxLength={3000} placeholder={placeholder} value={d.body} onChange={(e) => set({ body: e.target.value })} />{wrong.why('body')}</>
  );
  const heading = (label, placeholder, plain) => (
    <>{!plain && <label htmlFor="title">{label}</label>}
      <div className="trow">
        {d.sticker && <button type="button" aria-label="스티커 바꾸기" onClick={() => setPicking('sticker')}><Sticker id={d.sticker} /></button>}
        <input className="f" {...wrong.on('title')} aria-label={label} maxLength={60} placeholder={placeholder} value={d.title} onChange={(e) => set({ title: e.target.value })} />
      </div>{wrong.why('title')}</>
  );
  const pickItem = (item) => {
    added.current = picking === 'sticker' ? '#write .trow' : '#write .deco';
    set(picking === 'sticker' ? { sticker: item?.id ?? null } : { cards: [...d.cards, item.id] });
  };
  const full = photos.length >= MAX_PHOTOS;
  const picker = (label) => (
    <label className="photo" aria-disabled={full} onClick={(e) => { if (full) { e.preventDefault(); say(`사진은 한 글에 ${MAX_PHOTOS}장까지 넣을 수 있어요`); } }}>
      <Icon name="camera" size={22} />{adding ? '넣는 중' : label}<input type="file" accept="image/*" multiple aria-label={`사진 넣기. ${MAX_PHOTOS}장 중 ${photos.length}장 넣음`} onChange={pick} />
    </label>
  );
  const count = photos.length ? `사진 ${photos.length}/${MAX_PHOTOS}` : '사진';
  const shown = (photos.length > 0 || kind === 'share') && (
    <div className="shots">
      {kind === 'share' && !full && picker(count)}
      {photos.map((p, i) => (
        <div key={p.url} className="pv"><Photo src={p.url} alt={`넣은 사진 ${i + 1}`} />
          <button type="button" aria-label={`사진 ${i + 1} 빼기`} onClick={() => setPhotos(photos.filter((x) => x !== p))}><Icon name="close" size={16} /></button></div>
      ))}
    </div>
  );

  return (
    <>
      <BackHeader title={original ? '글 수정' : KINDS[kind].write} fallback={original ? `post-${original.id}` : kind}>
        {['morning', 'thanks'].includes(kind) && (
          <button type="button" className="opento" aria-label={`공개 범위: ${AUDIENCE[d.audience].name}. 바꾸기`} onClick={() => setOpening(true)}>{AUDIENCE[d.audience].label}<Icon name="down" size={18} /></button>
        )}
      </BackHeader>
      {sermon && hasSermonText(sermon) && <SermonPeek sermon={sermon} />}
      <main className="compose">
        <form id="write" onSubmit={submit} onKeyDown={enterMoves}>
          {resumed && <Resume onReset={startOver}>임시 저장한 글이에요</Resume>}
          {sermon && !hasSermonText(sermon) && <p className="t">{sermonName(sermon.preached_on)}</p>}
          {dated && <div className="forms" role="group" aria-label="글 날짜"><Segments options={days.map(([date, name]) => [date, `${name} ${monthDay(date)}`])} value={day} onChange={setDay} /></div>}
          {kind === 'comm' && (
            <div className="gs">{heading('제목', '제목 (선택)', true)}{area('나눌 이야기', '모임 식구들과 나누고 싶은 이야기를 적어보세요', true)}</div>
          )}
          {kind === 'morning' && <div className="gs">{heading('제목', '제목 (선택)', true)}{area('묵상', '말씀을 읽고 든 생각을 적어보세요', true)}</div>}
          {kind === 'thanks' && (
            <>
              <div className="forms" role="group" aria-label="작성 양식"><Segments options={FORMS} value={d.form} onChange={(form) => set({ form })} /></div>
              <div className="gs">
                {heading('제목', '제목 (선택)', true)}
                {!lines && area('감사일기', '오늘 감사한 일을 자유롭게 적어보세요', true)}
                {lines && d.items.map((x, i) => (
                  <div key={i} className="one" data-text={x}>
                    <textarea {...wrong.on(`one-${i}`)} rows={1} enterKeyHint="next" maxLength={200} aria-label={`감사 ${i + 1}`} placeholder={i ? '감사한 일' : '오늘 감사한 일을 적어보세요'} value={x}
                      ref={(el) => { if (el && focusLast.current && i === d.items.length - 1) { focusLast.current = false; el.focus(); } }}
                      onKeyDown={(e) => onLineKey(e, i)} onChange={(e) => editLine(e, i)} />
                  </div>
                ))}
                {lines && wrong.why('one-0')}
                {lines && d.items.length < 10 && (
                  <button type="button" onClick={() => addLine(d.items)}>
                    <Icon name="plus" size={20} />한 줄 더
                  </button>
                )}
              </div>
            </>
          )}
          {kind === 'share' && <>{shown}{heading('물건 이름', '예: 원목 의자')}{area('설명 (선택)', '물건 상태와 전달 가능한 때를 적어주세요', false, 4)}{field('place', '전달 장소 (선택)', '예: 교회 1층 로비')}{field('contact', '연락처 (선택)', '예: 010-1234-5678')}</>}
          {kind !== 'share' && shown}
          <Cards ids={d.cards} onRemove={(i) => set({ cards: d.cards.filter((_, j) => j !== i) })} />
          {choosing && (
            <select className="f" {...wrong.on('openfarm')} aria-label="공개할 목장" value={d.farm ?? ''} onChange={(e) => set({ farm: Number(e.target.value) || null })}>
              <option value="">공개할 목장을 골라주세요</option>
              {d.farm && !farms.some((f) => f.id === d.farm) && <option value={d.farm}>처음 고른 목장</option>}
              {farms.map((f) => <option key={f.id} value={f.id}>{farmName(f)}</option>)}
            </select>
          )}
          {wrong.why('openfarm')}
          {homeless && <p className="t hint">내 페이지에서 공동체와 목장을 먼저 정해주세요</p>}
        </form>
      </main>
      <SubmitBar form="write" disabled={busy} note={wrong.why()} tools={(
        <div className="tools">
          {kind !== 'share' && picker(count)}
          <button type="button" aria-label="스티커 붙이기" onClick={() => setPicking('sticker')}><Icon name="deco" size={22} />스티커</button>
          <button type="button" aria-label="글 아래에 말씀카드 붙이기" onClick={() => setPicking('card')}><Icon name="read" size={22} />말씀카드</button>
        </div>
      )}>{busy ? (original ? '저장하는 중' : '올리는 중') : original ? '저장' : '올리기'}</SubmitBar>
      {opening && (
        <Sheet label="공개 범위" onClose={() => setOpening(false)}>
          <p>누구에게 보여줄까요?</p>
          <div className="audience">
            {audiences.map(([key, { name, note }]) => (
              <button key={key} type="button" aria-pressed={key === d.audience} data-safe={key === d.audience || undefined}
                onClick={() => { if (key === 'farm' && farms) added.current = '#openfarm'; set({ audience: key }); setOpening(false); }}>
                <span><b>{name}</b><small>{key === 'farm' && farms ? '고른 목장 사람들만 볼 수 있어요' : note}</small></span>{key === d.audience && <Icon name="check" size={22} />}
              </button>
            ))}
          </div>
          <button type="button" className="btn g" onClick={() => setOpening(false)}>닫기</button>
        </Sheet>
      )}
      {asking && <Confirm label={`${kind === 'morning' ? '묵상을' : '감사일기를'} 올릴까요? ${monthDay(day)} 글, ${openTo}`} note={`${monthDay(day)} 글 · ${openTo}`} ok="올리기" no="계속 쓰기" careful onOk={save} onClose={() => setAsking(false)}>{kind === 'morning' ? '묵상을' : '감사일기를'} 올릴까요?</Confirm>}
      {leaving && (
        <Sheet label={original ? '고친 내용을 저장할까요?' : '쓰던 글을 어떻게 할까요?'} onClose={() => setLeaving(null)}>
          <p>{original ? '고친 내용을 저장할까요?' : '쓰던 글을 어떻게 할까요?'}{!original && ['morning', 'thanks'].includes(kind) && <span className="t">게시하면 {openTo}</span>}{replaced && <span className="t">임시 저장하면 전에 저장한 {KINDS[replaced].name} 글은 지워져요</span>}</p>
          <button type="button" className="btn" onClick={post}>{original ? '저장' : '게시'}</button>
          {!original && <button type="button" className="btn soft" onClick={keep}>임시 저장</button>}
          <button type="button" className="btn g" onClick={leave}>저장하지 않고 나가기</button>
          <button type="button" className="btn g" data-safe onClick={() => setLeaving(null)}>취소</button>
        </Sheet>
      )}
      {picking && (
        <DecoSheet only={picking} sticker={d.sticker} used={[...d.cards, ...(d.sticker ? [d.sticker] : [])]}
          owned={original ? [...original.cards, ...(original.sticker ? [original.sticker] : [])] : []} onPick={pickItem} onClose={() => setPicking(null)} />
      )}
    </>
  );
}
