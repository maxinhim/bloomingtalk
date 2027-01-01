import { useEffect } from 'react';
import pic from './assets/forest/news.webp';
import { go } from './lib/router.js';
import { preloadForest } from './screens/Forest.jsx';
import { Sheet } from './ui.jsx';

// 말씀의숲이 새로 생겼다고 알리는 창. 모든 교인에게 연 뒤 일주일 동안 뜬다 (News.jsx)
export default function ForestNews({ onClose, onHide }) {
  useEffect(() => { preloadForest(); }, []);
  const enter = () => { onClose(); go('forest'); };
  return (
    <Sheet label="말씀의숲이 새로 생겼어요" onClose={onClose}>
      <img className="newforest" src={pic} alt="" />
      {/* 앱을 열자마자 뜨므로, 누르지 않은 단추에 초점 테두리가 보이지 않게 글에 초점을 둔다 */}
      <p data-safe tabIndex={-1}>말씀의숲이 새로 생겼어요<span className="t">묵상과 감사로 나만의 숲을 가꿔 보세요</span></p>
      <button className="btn" onClick={enter}>말씀의숲으로 바로 이동하기</button>
      <div className="pair wide"><button className="btn g" onClick={onHide}>오늘 하루 보지 않기</button><button className="btn g" onClick={onClose}>취소</button></div>
    </Sheet>
  );
}
