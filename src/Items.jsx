// 스티커, 말씀카드, 엽서를 그리는 조각들
import { useEffect, useState } from 'react';
import { getItem, itemLabel } from '../shared/shop.js';
import { peel, peeled } from './lib/peel.js';
import { Icon } from './ui.jsx';

const files = import.meta.glob('./assets/items/*.webp', { eager: true, import: 'default' });
const art = (name) => files[`./assets/items/${name}.webp`];
export const COIN = art('coin');

// 끝이 살짝 떼진 스티커. 떼진 그림이 만들어지기 전이나 만들지 못할 때는 원래 그림을 보여준다
function Peeled({ item, seed = item.id, className }) {
  const src = art(item.id);
  const [, redraw] = useState(0);
  const url = peeled(src, seed);
  useEffect(() => {
    if (url) return undefined;
    let on = true;
    peel(src, seed).then(() => on && redraw((x) => x + 1)).catch(() => {});
    return () => { on = false; };
  }, [src, seed, url]);
  return <img className={className} src={url ?? src} alt={itemLabel(item)} />;
}

// seed는 떼진 자리를 정한다. 글에 붙은 스티커는 저마다 다르고, 다시 열어도 그대로다
export function ItemArt({ item, seed }) {
  if (item.type === 'sticker') return <Peeled className="stk" item={item} seed={seed} />;
  return (
    <span className={`vc ${item.type === 'postcard' ? 'pc' : ''}`}>
      <img src={art(item.art ?? item.id)} alt="" loading="lazy" />
      <span>{item.text}{item.type === 'verse' && <small>{item.name}</small>}</span>
    </span>
  );
}

export const Sticker = ({ id, seed }) => {
  const item = id && getItem(id);
  return item ? <Peeled className="tk" item={item} seed={seed} /> : null;
};

// 글에 붙은 스티커 모두: 글을 쓸 때 붙인 것(id 0)이 맨 앞이고, 그 뒤에 교인들이 붙인 차례대로
export const stickersOf = (post) => [
  ...(post.sticker ? [{ id: 0, item: post.sticker, by: post.author_id, name: post.author, mine: post.mine }] : []), ...post.stickers,
].filter((s) => getItem(s.item)).map((s) => ({ ...s, seed: `${post.id}-${s.id}` }));

// 스티커 자리. 한 줄 안에서 자리가 모자라면 줄을 늘리지 않고 조금씩 겹친다
export const Stickers = ({ list }) => list.map((s) => <span key={s.id}><Sticker id={s.item} seed={s.seed} /></span>);

export function Cards({ ids, onRemove }) {
  const cards = ids.map((id, index) => ({ item: getItem(id), index })).filter((c) => c.item);
  if (!cards.length) return null;
  return (
    <div className={`deco ${onRemove ? 'ed' : ''}`}>
      {cards.map(({ item, index }) => (onRemove
        ? <button key={index} type="button" aria-label={`${itemLabel(item)} 떼기`} onClick={() => onRemove(index)}><ItemArt item={item} /><i><Icon name="plus" size={16} /></i></button>
        : <ItemArt key={index} item={item} />))}
    </div>
  );
}

// 물건을 골라 누르는 칸들
export const Goods = ({ items, className = '', counts, prices, onPick }) => (
  <div className={`shop ${!className && items[0]?.type !== 'sticker' ? 'w' : ''} ${className}`}>
    {items.map((item) => (
      <button key={item.id} type="button" className="good" onClick={() => onPick(item)}>
        {counts && <span className="un" aria-label={`${counts[item.id]}개`}>{counts[item.id]}</span>}
        <ItemArt item={item} />
        <span>{item.name}</span>
        {prices && <span className="pr"><img src={COIN} alt="달란트" />{item.price}</span>}
      </button>
    ))}
  </div>
);
