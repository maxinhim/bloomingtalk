import { useEffect, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { back, finish } from '../lib/router.js';
import { sermonName } from '../lib/dates.js';
import { errorText } from '../lib/format.js';
import { AUDIENCE, KINDS } from '../lib/kinds.js';
import { BackHeader, Empty, Failed, Icon, Photo, Segments, farmName, realFarms, useApp } from '../ui.jsx';
import { forget } from './Feed.jsx';
import { Cards, Sticker } from '../Items.jsx';
import DecoSheet from './DecoSheet.jsx';
import { hasSermonText, SermonPeek } from './SermonParts.jsx';

const BLANK = { ref: '', body: '', items: ['', '', ''], title: '', place: '', contact: '', audience: 'all', farm: null, sticker: null, cards: [], group: null };
const draftKey = (me, kind) => `draft-${me}-${kind}`;

const AUDIENCES = Object.entries(AUDIENCE).map(([key, { name }]) => [key, name]);

function loadDraft(key) {
  try {
    const { is_private, ...saved } = JSON.parse(localStorage.getItem(key)) ?? {};
    return { ...BLANK, ...(is_private && { audience: 'me' }), ...saved };
  } catch {
    return BLANK;
  }
}

// kind가 있으면 새 글, id가 있으면 수정. 묵상은 sermonId의 설교(없으면 가장 최근 설교)에, 모임 글은 groupId의 모임에 올린다
export default function Write({ kind, id, sermonId, groupId }) {
  const { me } = useApp();
  const [ready, setReady] = useState(kind === 'share' || (kind === 'thanks' && !me.is_pastor) ? {} : null);
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setFailed(false);
    try {
      const original = id ? await api.getPost(id) : undefined;
      const board = original?.sermon_id ?? sermonId;
      const sermon = kind === 'morning' || original?.sermon_id ? await (board ? api.getSermon(board) : api.latestSermon()) : undefined;
      const groups = kind === 'comm' ? (await api.listGroups()).filter((g) => g.joined) : [];
      // 담당 교역자는 목장이 없어 자기 공동체의 목장 가운데 하나를 고른다
      const mine = me.is_pastor && ['morning', 'thanks'].includes(original?.kind ?? kind) && (await api.listOrg()).find((c) => c.id === me.community_id);
      setReady({ original, sermon, groups, farms: mine ? realFarms(mine) : null });
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => { if (!ready) load(); }, []);

  const problem = id && !ready?.original?.mine ? '수정할 수 없는 글이에요.' : kind === 'morning' && !ready?.sermon ? '아직 등록된 설교가 없어요.'
    : kind === 'comm' && !ready?.groups.length && '아직 들어간 모임이 없어요.';
  if (!ready || problem) {
    return <><BackHeader title={id ? '글 수정' : KINDS[kind].write} fallback={kind ?? 'share'} /><main>{failed ? <Failed onRetry={load} /> : ready && <Empty>{problem}</Empty>}</main></>;
  }
  const { original, sermon, groups, farms } = ready;
  if (!id) {
    const draft = loadDraft(draftKey(me.id, kind));
    const group = [Number(groupId), draft.group, me.farm_id].find((g) => groups?.some((x) => x.id === g)) ?? groups?.[0]?.id;
    return <Editor kind={kind} sermon={sermon} groups={groups} farms={farms} initial={{ ...draft, group, ref: '' }} />;
  }
  const { ref, body, items, title, place, contact, audience, sticker, cards } = original;
  return <Editor kind={original.kind} original={original} sermon={sermon} farms={farms} initial={{ ref, body, items, title, place, contact, audience, farm: audience === 'farm' ? original.audience_id : null, sticker, cards }} />;
}

function Editor({ kind, original, sermon, groups, farms, initial }) {
  const { me, say } = useApp();
  const [d, setD] = useState(initial);
  const [photo, setPhoto] = useState(null);
  const [keepPhoto, setKeepPhoto] = useState(!!original?.photo_id);
  const [picking, setPicking] = useState(null);
  const [busy, setBusy] = useState(false);
  const focusLast = useRef(false);
  const set = (change) => setD((prev) => ({ ...prev, ...change }));

  // 공동체나 목장에 공개하려는데 소속이 없는지, 담당 교역자라 목장을 골라야 하는지
  const homeless = ['community', 'farm'].includes(d.audience) && !me.community_id && d.audience !== original?.audience;
  const choosing = d.audience === 'farm' && !!farms;

  useEffect(() => {
    if (!original) localStorage.setItem(draftKey(me.id, kind), JSON.stringify(d));
  }, [d]);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  async function pick(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const blob = await api.shrink(file);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      say('이 사진은 열 수 없어요');
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (kind === 'morning' && !d.body.trim()) return say('묵상을 적어주세요');
    if (kind === 'thanks' && !d.items.some((x) => x.trim())) return say('감사한 일을 적어주세요');
    if (kind === 'share' && !d.title.trim()) return say('물건 이름을 적어주세요');
    if (kind === 'comm' && !d.body.trim() && !photo && !keepPhoto) return say('나눌 이야기를 적어주세요');
    if (homeless) return say('내 정보에서 공동체와 목장을 먼저 정해주세요');
    if (choosing && !d.farm) return say('공개할 목장을 골라주세요');
    setBusy(true);
    try {
      const { earned } = await api.savePost({
        ...d, id: original?.id, kind, sermon: sermon?.id, photo: photo?.blob, photo_id: keepPhoto ? original?.photo_id : null,
      });
      if (original) {
        say('저장했어요');
        back(`post-${original.id}`);
      } else {
        localStorage.removeItem(draftKey(me.id, kind));
        const list = sermon ? `board-${sermon.id}` : kind === 'comm' ? `room-${d.group}` : kind;
        forget(list);
        if (sermon) forget('morning');
        say(earned ? `올렸어요. 달란트 ${earned}개를 받았어요` : '올렸어요');
        finish(list);
      }
    } catch (err) {
      say(errorText(err));
      setBusy(false);
    }
  }

  const field = (key, label, placeholder) => (
    <><label htmlFor={key}>{label}</label>
      <input className="f" id={key} maxLength={60} placeholder={placeholder} value={d[key]} onChange={(e) => set({ [key]: e.target.value })} /></>
  );
  const area = (label, placeholder) => (
    <><label htmlFor="body">{label}</label>
      <textarea className="f" id="body" rows={7} maxLength={3000} placeholder={placeholder} value={d.body} onChange={(e) => set({ body: e.target.value })} /></>
  );
  const heading = (label, placeholder) => (
    <><label htmlFor="title">{label}</label>
      <div className="trow">
        <button type="button" className={d.sticker ? 'on1' : ''} aria-label={d.sticker ? '스티커 바꾸기' : '제목에 스티커 붙이기'} onClick={() => setPicking('sticker')}>
          {d.sticker ? <Sticker id={d.sticker} /> : <><Icon name="deco" size={22} /><span>스티커</span></>}
        </button>
        <input className="f" id="title" maxLength={60} placeholder={placeholder} value={d.title} onChange={(e) => set({ title: e.target.value })} />
      </div></>
  );
  const pickItem = (item) => (picking === 'sticker' ? set({ sticker: item?.id ?? null }) : set({ cards: [...d.cards, item.id] }));
  const preview = photo?.url ?? (keepPhoto ? original?.image : null);

  return (
    <>
      <BackHeader title={original ? '글 수정' : KINDS[kind].write} fallback={original ? `post-${original.id}` : kind}>
        <button className="done" form="write" disabled={busy}>{busy ? '올리는 중' : original ? '저장' : '올리기'}</button>
      </BackHeader>
      {sermon && hasSermonText(sermon) && <SermonPeek sermon={sermon} />}
      <main>
        <form id="write" onSubmit={submit}>
          {sermon && <div className="mine"><h2>내 묵상</h2><span className="t">{sermonName(sermon.preached_on)}</span></div>}
          {kind === 'comm' && (
            <>
              {!original && (
                <><p className="lab">올릴 모임</p>
                  <div className="pick">{groups.map((g) => <button key={g.id} type="button" className="chip" aria-pressed={g.id === d.group} onClick={() => set({ group: g.id })}>{g.name}</button>)}</div></>
              )}
              {heading('제목', '제목 (선택)')}{area('나눌 이야기', '모임 식구들과 나누고 싶은 이야기를 적어보세요')}
            </>
          )}
          {kind === 'morning' && <>{heading('제목', '제목 (선택)')}{area('묵상', '말씀을 읽고 든 생각을 적어보세요')}</>}
          {kind === 'thanks' && (
            <>
              {heading('제목', '제목 (선택)')}
              <p className="lab">오늘의 감사</p>
              {d.items.map((x, i) => (
                <div className="g3" key={i}><Icon name="heart" size={20} />
                  <input className="f" maxLength={200} aria-label={`감사 ${i + 1}`} placeholder="감사한 일" value={x}
                    ref={(el) => { if (el && focusLast.current && i === d.items.length - 1) { focusLast.current = false; el.focus(); } }}
                    onChange={(e) => set({ items: d.items.map((y, j) => (j === i ? e.target.value : y)) })} />
                </div>
              ))}
              {d.items.length < 10 && (
                <button type="button" className="add" onClick={() => { focusLast.current = true; set({ items: [...d.items, ''] }); }}>
                  <Icon name="plus" size={22} />한 줄 더
                </button>
              )}
            </>
          )}
          {kind === 'share' && <>{heading('물건 이름', '예: 원목 의자')}{area('설명', '물건 상태와 전달 가능한 때를 적어주세요')}{field('place', '전달 장소', '예: 교회 1층 로비')}{field('contact', '연락처', '예: 010-1234-5678 (선택)')}</>}
          {preview
            ? <div className="pv"><Photo src={preview} /><button type="button" onClick={() => { setPhoto(null); setKeepPhoto(false); }}>사진 빼기</button></div>
            : <label className="photo"><Icon name="camera" />사진 추가<input type="file" accept="image/*" onChange={pick} /></label>}
          <p className="lab">말씀카드·엽서</p>
          <Cards ids={d.cards} onRemove={(i) => set({ cards: d.cards.filter((_, j) => j !== i) })} />
          <button type="button" className="add" onClick={() => setPicking('card')}><Icon name="plus" size={22} />글 아래에 붙이기</button>
          {['morning', 'thanks'].includes(kind) && (
            <><p className="lab">공개 범위</p>
              <Segments options={AUDIENCES} value={d.audience} onChange={(v) => set({ audience: v })} />
              {choosing && (
                <select className="f" aria-label="공개할 목장" value={d.farm ?? ''} onChange={(e) => set({ farm: Number(e.target.value) || null })}>
                  <option value="">공개할 목장을 골라주세요</option>
                  {d.farm && !farms.some((f) => f.id === d.farm) && <option value={d.farm}>처음 고른 목장</option>}
                  {farms.map((f) => <option key={f.id} value={f.id}>{farmName(f)}</option>)}
                </select>
              )}
              <p className="t hint" aria-live="polite">
                {homeless ? '내 정보에서 공동체와 목장을 먼저 정해주세요' : choosing ? '고른 목장 사람들만 볼 수 있어요' : AUDIENCE[d.audience].note}
              </p></>
          )}
        </form>
      </main>
      {picking && (
        <DecoSheet only={picking} sticker={d.sticker} used={[...d.cards, ...(d.sticker ? [d.sticker] : [])]}
          owned={original ? [...original.cards, ...(original.sticker ? [original.sticker] : [])] : []} onPick={pickItem} onClose={() => setPicking(null)} />
      )}
    </>
  );
}
