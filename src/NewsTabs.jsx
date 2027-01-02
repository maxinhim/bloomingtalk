import Chips from './Chips.jsx';
import { go } from './lib/router.js';
import { useSwipe } from './lib/swipe.js';
import { useApp } from './ui.jsx';

// 광고 탭 위쪽의 갈래. 값은 화면 경로다. 갈래를 옮긴 것은 뒤로 가기에 쌓지 않는다
const TABS = [['home', '광고'], ['rides', '운행신청'], ['polls', '각종투표']];
const open = (key) => go(key, { replace: true });

export const useNewsSwipe = (value) => useSwipe(TABS.map(([key]) => key), value, open);

export default function NewsTabs({ value }) {
  const { badges } = useApp();
  // 아직 보지 않은 새 광고, 배정할 인원(관리자)과 아직 하지 않은 투표
  const todo = { rides: [badges.waiting, '배정할 인원'], polls: [badges.polls, '하지 않은 투표'] };
  const label = ([key, name]) => {
    if (key === 'home' && badges.notice_new) return [key, <>{name}<span className="un new" role="img" aria-label="새 광고" /></>];
    const [n, what] = todo[key] ?? [0];
    return [key, n > 0 ? <>{name}<span className="un" aria-label={`${what} ${n}`}>{n > 99 ? '99+' : n}</span></> : name];
  };
  return <Chips options={TABS.map(label)} value={value} onChoose={open} />;
}
