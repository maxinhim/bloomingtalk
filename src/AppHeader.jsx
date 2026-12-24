import icon from './assets/icon.webp';
import { go } from './lib/router.js';
import { Avatar, Icon, useApp } from './ui.jsx';
import { COIN } from './Items.jsx';

// 메인 화면과 네 탭의 머리글. 앱 아이콘과 지금 탭의 이름을 보여주고, 누르면 메인 화면으로 간다
export default function AppHeader({ title }) {
  const { me, badges } = useApp();
  const news = badges.unread + badges.messages;
  const goHome = () => {
    document.querySelector('main')?.scrollTo(0, 0);
    go('home');
  };
  return (
    <header>
      <h1 className="home"><button onClick={goHome} aria-label={`${title}, 메인 화면으로`}><img src={icon} alt="" />{title}</button></h1>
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
