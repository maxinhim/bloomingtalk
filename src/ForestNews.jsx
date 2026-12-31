import { useEffect, useState } from 'react';
import pic from './assets/forest/news.webp';
import { koreaToday } from './lib/dates.js';
import { go } from './lib/router.js';
import { preloadForest } from './screens/Forest.jsx';
import { Sheet, useApp } from './ui.jsx';

// 말씀의숲이 새로 생겼다고 알리는 창. 모든 교인에게 연 뒤 일주일 동안(서버가 정한다) 앱을 열 때마다 한 번 띄운다.
// 다섯 탭에서만(here) 띄워, 알림을 눌러 글이나 대화로 바로 들어온 사람을 가로막지 않는다. 앱을 닫지 않고 오래 떠났다가 돌아온 것도 새로 연 것으로 친다
const AWAY = 30 * 60000;
const HIDE = 'forestnews'; // 오늘 하루 보지 않기를 누른 날

export default function ForestNews({ here }) {
  const { badges } = useApp();
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    let left = Date.now();
    const onShow = () => {
      if (document.visibilityState === 'hidden') left = Date.now();
      // 다른 창을 열어 둔 채 돌아왔으면 그 위에 겹쳐 띄우지 않는다
      else if (Date.now() - left > AWAY && !document.getElementById('sheet')) setSeen(false);
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);
  useEffect(() => { if (badges.forest_news) preloadForest(); }, [badges.forest_news]);
  if (!here || !badges.forest_news || seen || localStorage.getItem(HIDE) === koreaToday()) return null;

  const close = () => setSeen(true);
  const enter = () => { close(); go('forest'); };
  const hide = () => { localStorage.setItem(HIDE, koreaToday()); close(); };
  return (
    <Sheet label="말씀의숲이 새로 생겼어요" onClose={close}>
      <img className="newforest" src={pic} alt="" />
      {/* 앱을 열자마자 뜨므로, 누르지 않은 단추에 초점 테두리가 보이지 않게 글에 초점을 둔다 */}
      <p data-safe tabIndex={-1}>말씀의숲이 새로 생겼어요<span className="t">묵상과 감사로 나만의 숲을 가꿔 보세요</span></p>
      <button className="btn" onClick={enter}>말씀의숲으로 바로 이동하기</button>
      <div className="pair wide"><button className="btn g" onClick={hide}>오늘 하루 보지 않기</button><button className="btn g" onClick={close}>취소</button></div>
    </Sheet>
  );
}
