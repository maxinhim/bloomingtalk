import icon from './assets/icon.webp';
import { go } from './lib/router.js';
import { Avatar, Icon, useApp } from './ui.jsx';
import { COIN } from './Items.jsx';

// 메인 화면과 네 탭의 머리글. 앱 아이콘을 누르면 메인 화면으로 간다
export default function AppHeader() {
  const { me, badges } = useApp();
  const goHome = () => {
    document.querySelector('main')?.scrollTo(0, 0);
    go('home');
  };
  return (
    <header>
      <h1 className="home"><button onClick={goHome} aria-label="사랑이톡 메인 화면"><img src={icon} alt="" /></button></h1>
      <button className="purse" onClick={() => go('shop')} aria-label={`달란트 ${badges.talent}개, 상점 열기`}><img src={COIN} alt="" />{badges.talent}</button>
      <button className="ic" onClick={() => go('alerts')} aria-label={badges.unread ? `알림 ${badges.unread}개` : '알림'}>
        <Icon name="bell" size={25} />{badges.unread > 0 && <span className="dot">{badges.unread > 99 ? '99+' : badges.unread}</span>}
      </button>
      <button className="ic" onClick={() => go('me')} aria-label={badges.pending ? `내 정보, 승인 대기 ${badges.pending}명` : '내 정보'}>
        <Avatar name={me.name} photo={me.avatar} size="s" />{badges.pending > 0 && <span className="dot">{badges.pending}</span>}
      </button>
    </header>
  );
}
