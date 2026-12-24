import { slideIn } from './lib/swipe.js';

// 화면 위쪽의 카테고리 버튼들. options는 [이름, 글자]이다
export default function Chips({ options, value, onChoose }) {
  const at = options.findIndex(([key]) => key === value);
  const choose = (key, i) => {
    if (i === at) return;
    onChoose(key);
    slideIn(Math.sign(i - at));
  };
  return (
    <div className="chips">
      {options.map(([key, label], i) => (
        <button key={key} className="chip" aria-pressed={i === at} onClick={() => choose(key, i)}>{label}</button>
      ))}
    </div>
  );
}
