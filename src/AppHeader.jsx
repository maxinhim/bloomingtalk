import icon from './assets/icon.webp';
import mark from './assets/mark.webp';
import morning from './assets/titles/morning.webp';
import mypage from './assets/titles/mypage.webp';
import share from './assets/titles/share.webp';
import thanks from './assets/titles/thanks.webp';
import { go } from './lib/router.js';
import { Avatar, Icon, useApp } from './ui.jsx';
import Peek from './Peek.jsx';
import { COIN } from './Items.jsx';

// 화면 이름을 글자 로고로 그린 그림
const TITLES = { morning, thanks, share, mypage };

// 다섯 탭의 머리글. 메인 화면은 앱 아이콘만, 다른 탭은 심볼과 글자 로고를 보여주고, 누르면 메인 화면으로 간다
export default function AppHeader({ tab, title }) {
  const { me, badges } = useApp();
  const news = badges.unread + badges.messages;
  const goHome = () => {
    document.querySelector('main')?.scrollTo(0, 0);
    go('home');
  };
  return (
    <header>
      <h1 className="home"><button onClick={goHome} aria-label={`${title}, 메인 화면으로`}>{tab === 'home' ? <img className="mark" src={mark} alt="" /> : <><img src={icon} alt="" /><img className="title" src={TITLES[tab]} alt="" /></>}</button></h1>
      <button className="purse" onClick={() => go('shop')} aria-label={`달란트 ${badges.talent}개, 상점 열기`}><img src={COIN} alt="" />{badges.talent}</button>
      <button className="ic" onClick={() => go(badges.messages && !badges.unread ? 'alerts-message' : 'alerts')} aria-label={news ? `알림 ${news}개` : '알림'}>
        <Icon name="bell" size={25} />{news > 0 && <span className="dot new" />}
      </button>
      <button className="ic" onClick={() => go('me')} aria-label={badges.pending ? `내 정보, 승인 대기 ${badges.pending}명` : '내 정보'}>
        <Avatar name={me.name} photo={me.avatar} size="s" />{badges.pending > 0 && <span className="dot">{badges.pending}</span>}
      </button>
      <Peek />
    </header>
  );
}
