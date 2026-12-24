import icon from './assets/icon.webp';
import home from './assets/titles/home.webp';
import morning from './assets/titles/morning.webp';
import rides from './assets/titles/rides.webp';
import share from './assets/titles/share.webp';
import thanks from './assets/titles/thanks.webp';
import { go } from './lib/router.js';
import { Avatar, Icon, useApp } from './ui.jsx';
import { COIN } from './Items.jsx';

// 화면 이름을 글자 로고로 그린 그림
const TITLES = { home, morning, thanks, share, rides };

// 다섯 탭의 머리글. 앱 심볼과 지금 탭의 글자 로고를 보여주고, 누르면 메인 화면으로 간다.
// 메인 화면의 로고에는 심볼이 이미 들어 있다
export default function AppHeader({ tab, title }) {
  const { me, badges } = useApp();
  const news = badges.unread + badges.messages;
  const goHome = () => {
    document.querySelector('main')?.scrollTo(0, 0);
    go('home');
  };
  return (
    <header>
      <h1 className="home"><button onClick={goHome} aria-label={`${title}, 메인 화면으로`}>{tab !== 'home' && <img src={icon} alt="" />}<img className="title" src={TITLES[tab]} alt="" /></button></h1>
      <button className="purse" onClick={() => go('shop')} aria-label={`달란트 ${badges.talent}개, 상점 열기`}><img src={COIN} alt="" />{badges.talent}</button>
      <button className="ic" onClick={() => go(badges.messages && !badges.unread ? 'alerts-message' : 'alerts')} aria-label={news ? `알림 ${news}개` : '알림'}>
        <Icon name="bell" size={25} />{news > 0 && <span className="dot">{news > 99 ? '99+' : news}</span>}
      </button>
      <button className="ic" onClick={() => go('me')} aria-label={badges.pending ? `내 정보, 승인 대기 ${badges.pending}명` : '내 정보'}>
        <Avatar name={me.name} photo={me.avatar} size="s" />{badges.pending > 0 && <span className="dot">{badges.pending}</span>}
      </button>
    </header>
  );
}
