// 스티커, 말씀카드, 엽서를 그리는 조각들
import { getItem, itemLabel } from '../shared/shop.js';
import { Icon } from './ui.jsx';

const files = import.meta.glob('./assets/items/*.webp', { eager: true, import: 'default' });
const art = (name) => files[`./assets/items/${name}.webp`];
export const COIN = art('coin');

export function ItemArt({ item }) {
  if (item.type === 'sticker') return <img className="stk" src={art(item.id)} alt={itemLabel(item)} loading="lazy" />;
  return (
    <span className={`vc ${item.type === 'postcard' ? 'pc' : ''}`}>
      <img src={art(item.art ?? item.id)} alt="" loading="lazy" />
      <span>{item.text}{item.type === 'verse' && <small>{item.name}</small>}</span>
    </span>
  );
}

export const Sticker = ({ id }) => {
  const item = id && getItem(id);
  return item ? <img className="tk" src={art(id)} alt={itemLabel(item)} /> : null;
};

// 글에 붙은 스티커 모두: 글을 쓸 때 붙인 것(id 0)이 맨 앞이고, 그 뒤에 교인들이 붙인 차례대로
export const stickersOf = (post) => [
  ...(post.sticker ? [{ id: 0, item: post.sticker, by: post.author_id, name: post.author, mine: post.mine }] : []), ...post.stickers,
].filter((s) => getItem(s.item));

// 스티커 자리. 한 줄 안에서 자리가 모자라면 줄을 늘리지 않고 조금씩 겹친다
export const Stickers = ({ list }) => list.map((s) => <span key={s.id}><Sticker id={s.item} /></span>);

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
