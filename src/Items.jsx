// 스티커, 말씀카드, 엽서를 그리는 조각들
import { getItem, itemLabel, tier } from '../shared/shop.js';
import { Icon } from './ui.jsx';

const files = import.meta.glob('./assets/items/*.webp', { eager: true, import: 'default' });
const art = (name) => files[`./assets/items/${name}.webp`];
export const COIN = art('coin');

export function ItemArt({ item }) {
  if (item.type === 'sticker') return <img className={`stk s${tier(item)}`} src={art(item.id)} alt={itemLabel(item)} />;
  return (
    <span className={`vc ${item.type === 'postcard' ? 'pc' : ''}`}>
      <img src={art(item.id)} alt="" />
      <span>{item.text}{item.type === 'verse' && <small>{item.name}</small>}</span>
    </span>
  );
}

// 제목 앞에 붙는 스티커. 비쌀수록 크고 눈에 띈다
export function Sticker({ id }) {
  const item = id && getItem(id);
  if (!item) return null;
  const level = tier(item);
  return (
    <span className={`tk k${level}`}>
      <img src={art(id)} alt={itemLabel(item)} />
      {level === 3 && <img className="sp" src={art('spark')} alt="" />}
    </span>
  );
}
export const isShiny = (id) => !!id && !!getItem(id) && tier(getItem(id)) === 3;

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
