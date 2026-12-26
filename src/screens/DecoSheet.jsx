import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { errorText } from '../lib/format.js';
import { ITEMS, MAX_CARDS } from '../../shared/shop.js';
import { Sheet, useApp, useLoad, Wait } from '../ui.jsx';
import { Goods } from '../Items.jsx';

const count = (ids, id) => ids.filter((x) => x === id).length;

// 붙일 것을 보관함에서 고른다.
// post만 있으면 올린 글에 바로 붙이고, onPick이 있으면 쓰는 중인 글에 고른 것을 돌려준다.
// only: 'sticker' 또는 'card'. owned: 고치는 글에 이미 붙어 있던 것, used: 지금 붙여 놓은 것
export default function DecoSheet({ post, only, owned = [], used = [], sticker, onPick, onClose, onDone }) {
  const { say } = useApp();
  const { data, failed, load } = useLoad(api.getShop);
  const current = post ? post.sticker : sticker;
  const cards = post ? post.cards : used.filter((id) => id !== sticker);

  const left = (id) => (data.inventory[id] ?? 0) + count(owned, id) - count(used, id);
  const items = data ? ITEMS.filter((x) => left(x.id) > 0 && (!only || (only === 'sticker') === (x.type === 'sticker'))) : [];

  async function attach(item) {
    const isSticker = item.type === 'sticker';
    if (!isSticker && cards.length >= MAX_CARDS) return say('한 글에 6개까지 붙일 수 있어요');
    onClose();
    if (onPick) return onPick(item);
    try {
      await api.decorate(post.id, isSticker ? { sticker: item.id } : { card: item.id });
      say('붙였어요');
      onDone();
    } catch (e) {
      say(errorText(e));
    }
  }

  async function detach() {
    onClose();
    if (onPick) return onPick(null);
    try {
      await api.decorate(post.id, { sticker: null });
      say('떼어서 보관함에 넣었어요');
      onDone();
    } catch (e) {
      say(errorText(e));
    }
  }

  const empty = data && items.length === 0;
  const title = { sticker: '제목에 붙일 스티커를 골라주세요', card: '글 아래에 붙일 카드를 골라주세요' }[only] ?? '무엇을 붙일까요?';
  return (
    <Sheet label="꾸미기" onClose={onClose}>
      <p>{empty ? (only === 'sticker' ? '가진 스티커가 없어요' : '붙일 것이 없어요') : title}</p>
      <Wait ready={!!data} failed={failed} onRetry={load} />
      {items.length > 0 && <Goods className="scroll" items={items} counts={Object.fromEntries(items.map((x) => [x.id, left(x.id)]))} onPick={attach} />}
      {current && only !== 'card' && <button type="button" className="btn g" onClick={detach}>붙인 스티커 떼기</button>}
      <button type="button" className={`btn ${empty ? '' : 'g'}`} onClick={() => { onClose(); go('shop'); }}>상점 가기</button>
      <button type="button" className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}
