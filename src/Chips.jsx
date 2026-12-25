import { slideIn } from './lib/swipe.js';

// 화면 위쪽의 카테고리 탭. 고른 것 아래에 줄을 긋는다. options는 [이름, 글자]이다
export default function Chips({ options, value, onChoose }) {
  const at = options.findIndex(([key]) => key === value);
  const choose = (key, i) => {
    if (i === at) return;
    onChoose(key);
    slideIn(Math.sign(i - at));
  };
  return (
    <div className="tabs">
      {options.map(([key, label], i) => (
        <button key={key} className="tab" aria-pressed={i === at} onClick={() => choose(key, i)}>{label}</button>
      ))}
    </div>
  );
}
