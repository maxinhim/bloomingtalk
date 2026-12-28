import icon from './assets/icon.webp';
import mark from './assets/mark.webp';
import { go } from './lib/router.js';
import { Avatar, Icon, useApp } from './ui.jsx';
import Peek from './Peek.jsx';
import { COIN } from './Items.jsx';

// 다섯 탭의 머리글. 왼쪽 아이콘을 누르면 메인 화면으로 간다. 오른쪽 끝은 내 페이지로 가는 프로필 사진이고, 내 페이지에서는 설정으로 가는 톱니바퀴다
export default function AppHeader({ tab, title }) {
  const { me, badges } = useApp();
  const mine = tab === 'mypage';
  const news = badges.unread + badges.messages;
  const goHome = () => {
    document.querySelector('main')?.scrollTo(0, 0);
    go('home');
  };
  return (
    <header>
      <h1 className="home"><button onClick={goHome} aria-label={`${title}, 메인 화면으로`}>{tab === 'home' ? <img className="mark" src={mark} alt="" /> : <img src={icon} alt="" />}</button></h1>
      <button className="purse" onClick={() => go('shop')} aria-label={`달란트 ${badges.talent}개, 상점 열기`}><img src={COIN} alt="" />{badges.talent}</button>
      <button className="ic" onClick={() => go(badges.messages && !badges.unread ? 'alerts-message' : 'alerts')} aria-label={news ? `알림 ${news}개` : '알림'}>
        <Icon name="bell" size={25} />{news > 0 && <span className="dot new" />}
      </button>
      <button className="ic" onClick={() => go(mine ? 'settings' : 'mypage')} aria-label={`${mine ? '설정' : '내 페이지'}${badges.pending ? `, 승인 대기 ${badges.pending}명` : ''}`}>
        {mine ? <Icon name="gear" size={25} /> : <Avatar name={me.name} photo={me.avatar} size="s" />}{badges.pending > 0 && <span className="dot">{badges.pending}</span>}
      </button>
      <Peek />
    </header>
  );
}
