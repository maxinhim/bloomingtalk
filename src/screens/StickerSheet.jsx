import { useState } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { errorText, objectOf } from '../lib/format.js';
import { getItem, itemLabel, ITEMS, MAX_STICKERS } from '../../shared/shop.js';
import { Sheet, useApp, useLoad, Wait } from '../ui.jsx';
import { Goods, ItemArt, stickersOf } from '../Items.jsx';

// 올라온 글의 스티커. list는 누가 무엇을 붙였는지, pick은 내 보관함에서 골라 붙이기, drop은 남이 붙인 것을 뗄지 묻기
export default function StickerSheet({ post, start, onChange, onClose }) {
  const { say, refreshBadges } = useApp();
  const stuck = stickersOf(post);
  const full = stuck.length >= MAX_STICKERS;
  const [step, setStep] = useState(full ? 'list' : start);
  const [dropping, setDropping] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data, failed, load } = useLoad(api.getShop);
  const mine = data ? ITEMS.filter((x) => x.type === 'sticker' && data.inventory[x.id] > 0) : [];
  const leave = (route) => { onClose(); go(route); };

  // 그사이 다른 사람이 붙이거나 뗐을 수 있으니, 되든 안 되든 글을 새로 받는다
  async function run(action, done) {
    if (busy) return;
    setBusy(true);
    try {
      say(done(await action()));
      refreshBadges();
    } catch (e) {
      say(errorText(e));
    }
    const next = await api.getPost(post.id).catch(() => null);
    onClose();
    if (next) onChange({ sticker: next.sticker, stickers: next.stickers });
  }
  const attach = (item) => run(() => api.stick(post.id, item.id), ({ earned }) => (earned ? `스티커를 붙이고 달란트 ${earned}개를 돌려받았어요` : `${objectOf(itemLabel(item))} 붙였어요`));
  const drop = (s) => run(() => api.unstick(post.id, s.id), ({ lost }) => (s.mine ? `떼어서 보관함에 넣었어요${lost ? `. 달란트 ${lost}개가 빠졌어요` : ''}` : `떼어서 ${s.name}님에게 돌려줬어요`));

  if (step === 'drop') {
    return (
      <Sheet key="drop" label="스티커 떼기" onClose={onClose}>
        <p>{dropping.name}님이 붙인 스티커를 뗄까요?<span className="t">{dropping.name}님의 보관함으로 돌아가요</span></p>
        <button className="btn danger" disabled={busy} onClick={() => drop(dropping)}>떼기</button>
        <button className="btn g" data-safe onClick={() => setStep('list')}>닫기</button>
      </Sheet>
    );
  }
  if (step === 'list') {
    return (
      <Sheet key="list" label="붙은 스티커" onClose={onClose}>
        <p>붙은 스티커 {stuck.length}개{full && <span className="t">한 글에 {MAX_STICKERS}개까지 붙일 수 있어요</span>}</p>
        <div>{stuck.map((s) => (
          <div className="onpost" key={s.id}>
            <ItemArt item={getItem(s.item)} seed={s.seed} />
            <button className="to" onClick={() => leave(`person-${s.by}`)}>{s.name}</button>
            {(s.mine || post.mine) && <button className="link" disabled={busy} aria-label={`${s.name}님의 ${itemLabel(getItem(s.item))} 떼기`} onClick={() => { if (s.mine) return drop(s); setDropping(s); setStep('drop'); }}>떼기</button>}
          </div>
        ))}</div>
        {!full && <button className="btn" onClick={() => setStep('pick')}>스티커 붙이기</button>}
        <button className="btn g" onClick={onClose}>닫기</button>
      </Sheet>
    );
  }
  return (
    <Sheet key="pick" label="스티커 붙이기" onClose={onClose}>
      <p>{data && !mine.length ? <>가진 스티커가 없어요<span className="t">상점에서 사면 글에 붙일 수 있어요</span></> : '어떤 스티커를 붙일까요?'}</p>
      <Wait ready={!!data} failed={failed} onRetry={load} />
      {mine.length > 0 && <Goods className="scroll" items={mine} counts={data.inventory} onPick={attach} />}
      {data && <button className={`btn ${mine.length ? 'g' : ''}`} onClick={() => leave('shop')}>상점 가기</button>}
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}
