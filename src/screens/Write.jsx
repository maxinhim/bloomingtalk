import { useEffect, useRef, useState } from 'react';
import { shouldCheer } from '../../shared/streak.js';
import * as api from '../lib/api.js';
import { back, finish } from '../lib/router.js';
import { sermonName } from '../lib/dates.js';
import { AUDIENCE, KINDS } from '../lib/kinds.js';
import { BackHeader, Confirm, Empty, enterMoves, Icon, Photo, Resume, Segments, Sheet, SubmitBar, Wait, farmName, realFarms, useApp, useWrong } from '../ui.jsx';
import { forget } from './Feed.jsx';
import { Cards, Sticker } from '../Items.jsx';
import DecoSheet from './DecoSheet.jsx';
import { hasSermonText, SermonPeek } from './SermonParts.jsx';

const BLANK = { ref: '', body: '', form: 'lines', items: ['', '', ''], title: '', place: '', contact: '', audience: 'all', farm: null, sticker: null, cards: [], group: null };
const draftKey = (me, kind) => `draft-${me}-${kind}`;

// 감사일기의 작성 양식
const FORMS = [['lines', '한줄감사'], ['free', '자유양식']];

function loadDraft(key) {
  try {
    const { is_private, ...saved } = JSON.parse(localStorage.getItem(key)) ?? {};
    return { ...BLANK, ...(is_private && { audience: 'me' }), ...saved };
  } catch {
    return BLANK;
  }
}

// 쓰다 만 내용이 있는지
const hasText = (d) => [d.title, d.body, d.place, d.contact, ...d.items].some((x) => x.trim()) || !!d.sticker || d.cards.length > 0;

// kind가 있으면 새 글, id가 있으면 수정. 묵상은 sermonId의 설교(없으면 가장 최근 설교)에 올린다
export default function Write({ kind, id, sermonId }) {
  const { me } = useApp();
  const [ready, setReady] = useState(kind === 'share' || (kind === 'thanks' && !me.is_pastor) ? {} : null);
  const [failed, setFailed] = useState(false);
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
    const draft = loadDraft(draftKey(me.id, kind));
    return <Editor kind={kind} sermon={sermon} farms={farms} initial={{ ...draft, ref: '' }} />;
  }
  const { ref, body, items, title, place, contact, audience, sticker, cards } = original;
  return <Editor kind={original.kind} original={original} sermon={sermon} farms={farms} initial={{ ref, body, form: items.length ? 'lines' : 'free', items: items.length ? items : BLANK.items, title, place, contact, audience, farm: audience === 'farm' ? original.audience_id : null, sticker, cards }} />;
}

function Editor({ kind, original, sermon, farms, initial }) {
  const { me, say, cheer } = useApp();
  const [d, setD] = useState(initial);
  const [photo, setPhoto] = useState(null);
  const [keepPhoto, setKeepPhoto] = useState(!!original?.photo_id);
  const [picking, setPicking] = useState(null);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [asking, setAsking] = useState(false);
  const [resumed, setResumed] = useState(() => !original && hasText(initial));
  const wrong = useWrong(d);
  const lines = kind === 'thanks' && d.form === 'lines';
  const focusLast = useRef(false);
  const set = (change) => setD((prev) => ({ ...prev, ...change }));

  // 공동체나 목장에 공개하려는데 소속이 없는지, 담당 교역자라 목장을 골라야 하는지
  const homeless = ['community', 'farm'].includes(d.audience) && !me.community_id && d.audience !== original?.audience;
  const choosing = d.audience === 'farm' && !!farms;
  const audiences = Object.entries(AUDIENCE).filter(([key]) => key !== 'farm' || !me.is_dept || d.audience === 'farm');
  const openTo = choosing ? '고른 목장 사람들만 볼 수 있어요' : AUDIENCE[d.audience].note;

  useEffect(() => {
    if (!original) localStorage.setItem(draftKey(me.id, kind), JSON.stringify(d));
  }, [d]);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  // 붙이는 단추가 화면 아래에 있으니, 방금 붙인 것이 화면 밖이면 보이는 곳까지 옮긴다
  const added = useRef(null);
  useEffect(() => {
    if (added.current) document.querySelector(added.current)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    added.current = null;
  }, [d, photo]);

  async function pick(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const blob = await api.shrink(file);
      added.current = '#write .pv';
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      say('이 사진은 열 수 없어요');
    }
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
    const was = d;
    setResumed(false);
    setD({ ...BLANK, form: d.form });
    say('쓰던 글을 비웠어요', { label: '되돌리기', run: () => setD(was) });
  }

  function submit(e) {
    e.preventDefault();
    if (kind === 'morning' && !d.body.trim()) return wrong.fail('묵상을 적어주세요', 'body');
    if (lines && !d.items.some((x) => x.trim())) return wrong.fail('감사한 일을 한 가지 이상 적어주세요', 'one-0');
    if (kind === 'thanks' && !lines && !d.body.trim()) return wrong.fail('감사한 일을 적어주세요', 'body');
    if (kind === 'share' && !d.title.trim()) return wrong.fail('물건 이름을 적어주세요', 'title');
    if (kind === 'comm' && !d.body.trim() && !photo && !keepPhoto) return wrong.fail('나눌 이야기를 적어주세요', 'body');
    if (homeless) return wrong.fail('내 정보에서 공동체와 목장을 먼저 정해주세요. 또는 공개 범위를 바꿔주세요.');
    if (choosing && !d.farm) return wrong.fail('공개할 목장을 골라주세요', 'openfarm');
    // 묵상과 감사일기는 실수로 올리지 않게 한 번 묻는다
    if (!original && ['morning', 'thanks'].includes(kind)) return setAsking(true);
    save();
  }

  async function save() {
    setAsking(false);
    setBusy(true);
    try {
      const { earned, streak } = await api.savePost({
        ...d, ...(kind === 'thanks' && (lines ? { body: '' } : { items: [] })), id: original?.id, kind, sermon: sermon?.id, photo: photo?.blob, photo_id: keepPhoto ? original?.photo_id : null,
      });
      if (original) {
        say('저장했어요');
        back(`post-${original.id}`);
      } else {
        localStorage.removeItem(draftKey(me.id, kind));
        const list = sermon ? `board-${sermon.id}` : kind;
        forget(list);
        if (sermon) forget('morning');
        if (streak && shouldCheer(streak)) cheer({ ...streak, earned: earned + streak.bonus, at: list });
        else say(`${streak?.grew ? `${streak.count}일 연속! ` : '올렸어요. '}${earned ? `달란트 ${earned}개를 받았어요.` : ''}`.trim());
        finish(list);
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
  const preview = photo?.url ?? (keepPhoto ? original?.image : null);
  const shown = preview && <div className="pv"><Photo src={preview} /><button type="button" onClick={() => { setPhoto(null); setKeepPhoto(false); }}>사진 빼기</button></div>;
  const picker = (label) => (
    <label className="photo"><Icon name="camera" size={22} />{label}<input type="file" accept="image/*" aria-label={preview ? '사진 바꾸기' : '사진 넣기'} onChange={pick} /></label>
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
          {resumed && <Resume onReset={startOver}>전에 쓰던 글이에요</Resume>}
          {sermon && !hasSermonText(sermon) && <p className="t">{sermonName(sermon.preached_on)}</p>}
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
          {kind === 'share' && <>{shown}<div className="shot">{picker(preview ? '사진 바꾸기' : '사진 넣기')}</div>{heading('물건 이름', '예: 원목 의자')}{area('설명 (선택)', '물건 상태와 전달 가능한 때를 적어주세요', false, 4)}{field('place', '전달 장소 (선택)', '예: 교회 1층 로비')}{field('contact', '연락처 (선택)', '예: 010-1234-5678')}</>}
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
          {homeless && <p className="t hint">내 정보에서 공동체와 목장을 먼저 정해주세요</p>}
        </form>
      </main>
      <SubmitBar form="write" disabled={busy} note={wrong.why()} tools={(
        <div className="tools">
          {kind !== 'share' && picker('사진')}
          <button type="button" aria-label="스티커 붙이기" onClick={() => setPicking('sticker')}><Icon name="deco" size={22} />스티커</button>
          <button type="button" aria-label="글 아래에 말씀카드나 엽서 붙이기" onClick={() => setPicking('card')}><Icon name="read" size={22} />말씀카드</button>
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
      {asking && <Confirm label={`${kind === 'morning' ? '묵상을' : '감사일기를'} 올릴까요? ${openTo}`} note={openTo} ok="올리기" no="계속 쓰기" careful onOk={save} onClose={() => setAsking(false)}>{kind === 'morning' ? '묵상을' : '감사일기를'} 올릴까요?</Confirm>}
      {picking && (
        <DecoSheet only={picking} sticker={d.sticker} used={[...d.cards, ...(d.sticker ? [d.sticker] : [])]}
          owned={original ? [...original.cards, ...(original.sticker ? [original.sticker] : [])] : []} onPick={pickItem} onClose={() => setPicking(null)} />
      )}
    </>
  );
}
