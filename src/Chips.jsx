import { Icon } from './ui.jsx';
import { slideIn } from './lib/swipe.js';

// 화면 위쪽의 카테고리 버튼들. options는 [이름, 글자]이고 내 글 버튼에는 사람 모양을 붙인다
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
        <button key={key} className="chip" aria-pressed={i === at} onClick={() => choose(key, i)}>
          {key === 'mine' && <Icon name="person" size={17} />}{label}
        </button>
      ))}
    </div>
  );
}
