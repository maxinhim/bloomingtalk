import { useEffect, useState } from 'react';
import { koreaToday } from './lib/dates.js';
import { useApp } from './ui.jsx';
import FarmNews from './FarmNews.jsx';
import ForestNews from './ForestNews.jsx';

// 앱을 열 때마다 한 번 띄우는 안내 창들. 언제까지 띄울지는 서버가 정하고(badges), 앞의 것을 닫아야 다음 것이 뜬다.
// 다섯 탭에서만(here) 띄워, 알림을 눌러 글이나 대화로 바로 들어온 사람을 가로막지 않는다. 앱을 닫지 않고 오래 떠났다가 돌아온 것도 새로 연 것으로 친다
const AWAY = 30 * 60000;
const NEWS = [['farm_news', 'farmnews', FarmNews], ['forest_news', 'forestnews', ForestNews]]; // badges의 이름, 오늘 하루 보지 않기를 누른 날을 적는 곳, 창

export default function News({ here }) {
  const { badges } = useApp();
  const [seen, setSeen] = useState([]);
  useEffect(() => {
    let left = Date.now();
    const onShow = () => {
      if (document.visibilityState === 'hidden') left = Date.now();
      // 다른 창을 열어 둔 채 돌아왔으면 그 위에 겹쳐 띄우지 않는다
      else if (Date.now() - left > AWAY && !document.getElementById('sheet')) setSeen([]);
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);

  const next = here && NEWS.find(([key, hide]) => badges[key] && !seen.includes(key) && localStorage.getItem(hide) !== koreaToday());
  if (!next) return null;
  const [key, hide, Window] = next;
  const close = () => setSeen((old) => [...old, key]);
  return <Window onClose={close} onHide={() => { localStorage.setItem(hide, koreaToday()); close(); }} />;
}
