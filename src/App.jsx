import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as api from './lib/api.js';
import { go, onLeaving, useRoute } from './lib/router.js';
import { KINDS } from './lib/kinds.js';
import { badgesAge, followBadges } from './lib/badges.js';
import { onPush, syncPush } from './lib/push.js';
import { useSwipe } from './lib/swipe.js';
import { errorText } from './lib/format.js';
import { AppContext, COIN, Empty, Icon, useApp, Wait } from './ui.jsx';
import Auth, { Waiting } from './screens/Auth.jsx';
import Feed, { clearFeeds } from './screens/Feed.jsx';
import Home from './screens/Home.jsx';
import NoticeForm from './screens/NoticeForm.jsx';
import Post from './screens/Post.jsx';
import Write from './screens/Write.jsx';
import Alerts, { NewChat } from './screens/Alerts.jsx';
import MyPage from './screens/MyPage.jsx';
import Settings, { MeEdit } from './screens/Settings.jsx';
import Person from './screens/Person.jsx';
import Members from './screens/Members.jsx';
import Sermon from './screens/Sermon.jsx';
import SermonForm from './screens/SermonForm.jsx';
import { ClubForm, People } from './screens/Groups.jsx';
import Chat, { Deal, Direct } from './screens/Chat.jsx';
import Shop from './screens/Shop.jsx';
import Talent from './screens/Talent.jsx';
import Streak, { Cheer } from './screens/Streak.jsx';
import Org from './screens/Org.jsx';
import { Ride, RideAsk, RideForm, Rides } from './screens/Rides.jsx';
import RidePlan from './screens/RidePlan.jsx';
import { Poll, PollForm, Polls, PollVotes } from './screens/Polls.jsx';
import Forest from './screens/Forest.jsx';
import News from './News.jsx';

const FONT_SIZES = { normal: '17px', large: '19px', huge: '21px' };
const loadFont = () => {
  const saved = localStorage.getItem('font');
  return saved in FONT_SIZES ? saved : 'normal';
};

export default function App() {
  // undefined는 확인하는 중, null은 로그인하지 않은 상태
  const [me, setMe] = useState(undefined);
  const [badges, setBadges] = useState({ unread: 0, messages: 0, pending: 0, waiting: 0, polls: 0, notice_new: false, talent: 0, talent_new: false, gift_new: 0 });
  const [failed, setFailed] = useState(null);
  const [font, setFont] = useState(loadFont);
  const [toast, setToast] = useState(null);
  const [cheering, cheer] = useState(null); // 글을 올린 뒤 at 화면에서 띄우는 메달 안내
  const timer = useRef();
  const route = useRoute();

  // 잠깐 알린다. 글이 길면 읽을 시간을 더 준다. action은 { label, run }이며 '되돌리기' 같은 단추를 함께 보여준다
  const say = useCallback((text, action) => {
    setToast(text ? { text, action } : null);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), action ? 8000 : Math.min(8000, 2000 + text.length * 80));
  }, []);
  // 달란트를 받을 때마다 얼마를 왜 받았는지 잠깐 보여준다
  const gain = useCallback((coins, text) => {
    say(text);
    setToast({ coins, text });
  }, [say]);
  // 되돌리기는 그 화면에 있을 때만 쓸 수 있다
  useEffect(() => setToast((t) => (t?.action ? null : t)), [route]);

  useEffect(() => {
    document.documentElement.style.fontSize = FONT_SIZES[font];
    localStorage.setItem('font', font);
  }, [font]);

  useEffect(() => onLeaving(() => say('한 번 더 누르면 사톡이 종료돼요')), [say]);

  const loadMe = useCallback(async () => {
    try {
      const next = await api.getMe();
      setFailed(null);
      setMe((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
      return next;
    } catch (e) {
      setFailed(e);
      return undefined;
    }
  }, []);
  const refreshBadges = useCallback(() => api.badges().catch(() => {}), []);

  useEffect(() => {
    api.onSignedOut(() => setMe(null));
    loadMe();
    const onShow = () => document.visibilityState === 'visible' && loadMe();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [loadMe]);

  const id = me?.id;
  useEffect(() => clearFeeds, [id]);

  // 새 메시지 숫자. 휴대폰 알림이 오면 바로 묻고, 아니면 다른 요청에 얹어 묻는다(lib/badges.js). 얹을 요청 없이 읽고만 있으면 1분마다 따로 묻는다.
  // 2분 동안 만지지 않으면 쉬었다가 다시 만질 때 바로 묻는다
  const approved = me?.status === 'approved';
  useEffect(() => {
    if (!approved) return undefined;
    const unfollow = followBadges(setBadges);
    syncPush();
    let touched = Date.now();
    const resting = () => Date.now() - touched > 120000;
    const ask = (age) => document.visibilityState === 'visible' && badgesAge() > age && refreshBadges();
    const check = setInterval(() => resting() || ask(60000), 10000);
    const touch = () => {
      if (resting()) ask(60000);
      touched = Date.now();
    };
    const onShow = () => ask(5000);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('pointerdown', touch);
    const off = onPush(refreshBadges);
    return () => {
      unfollow();
      clearInterval(check);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('pointerdown', touch);
      off();
    };
  }, [id, approved, refreshBadges]);

  // 목장·공동체 식구의 글로 받은 달란트. 다른 창이 떠 있으면 가려지므로 다음에 확인할 때 알린다
  useEffect(() => {
    if (!badges.gift_new || document.visibilityState !== 'visible' || document.querySelector('#sheet, #photoview')) return;
    api.takeGift().then(({ amount }) => amount && gain(amount, '목장·공동체 식구들의 글'), () => {});
  }, [badges, gain]);

  const ctx = useMemo(() => ({ me, loadMe, say, gain, cheer, font, setFont, badges, refreshBadges }), [me, loadMe, say, gain, font, badges, refreshBadges]);

  let screen;
  if (me === undefined) screen = <main>{failed?.code ? <Empty>{errorText(failed)}<button className="btn soft" onClick={loadMe}>다시 시도</button></Empty> : <Wait failed={failed} onRetry={loadMe} />}</main>;
  else if (me === null) screen = <Auth />;
  else if (me.status !== 'approved') screen = <Waiting />;
  else screen = <Main key={me.id} />;

  return (
    <AppContext.Provider value={ctx}>
      <div id="app">
        {screen}
        {approved && <News here={!cheering && TABS.some(([key]) => key === route)} />}
        {id && cheering?.at === route && <Cheer grown={cheering} onClose={() => cheer(null)} />}
        <div className="toasts" role="status">
          {toast?.coins && <button key={toast.text + toast.coins} id="toast" className="coins" onClick={() => { setToast(null); go('shop'); }}><img src={COIN} alt="달란트" /><b>+{toast.coins}</b><span>{toast.text}</span></button>}
          {toast && !toast.coins && <div id="toast" onClick={() => setToast(null)}><span>{toast.text}</span>{toast.action && <button onClick={toast.action.run}>{toast.action.label}</button>}</div>}
        </div>
      </div>
    </AppContext.Provider>
  );
}

const TABS = [['home', { name: '광고', icon: 'news' }], ...Object.entries(KINDS), ['mypage', { name: '내 페이지', icon: 'person' }]];
// 광고 탭 안의 화면들. 여기에서 연 운행이나 투표도 광고 탭에 속한다
const NEWS = ['home', 'rides', 'polls'];
const UNDER_NEWS = ['ride', 'newride', 'editride', 'askride', 'planride', 'poll', 'votes', 'newpoll', 'editpoll', 'copypoll'];

function Main() {
  const { badges } = useApp();
  const route = useRoute();
  const [page, arg, board] = route.split('-');
  const inMorning = page === 'board' || page === 'sermon';
  const lastTab = useRef('home');
  if (TABS.some(([key]) => key === page)) lastTab.current = page;
  if (inMorning) lastTab.current = 'morning';
  if (NEWS.includes(page) || UNDER_NEWS.includes(page)) lastTab.current = 'home';
  if (page === 'settings') lastTab.current = 'mypage';
  const tab = lastTab.current;

  const swipe = useSwipe(TABS.map(([key]) => key), tab, go);

  let screen;
  let nav = true;
  if (page === 'post' && arg) {
    screen = <Post key={arg} id={arg} tab={tab} />;
    nav = false;
  } else if (page === 'write' && KINDS[arg]) {
    screen = <Write key={route} kind={arg} sermonId={arg === 'morning' ? board : undefined} />;
    nav = false;
  } else if (page === 'edit' && arg) {
    screen = <Write key={route} id={arg} />;
    nav = false;
  } else if (page === 'newboard' || (page === 'editboard' && arg)) {
    screen = page === 'newboard' ? <SermonForm key={route} date={route.slice('newboard-'.length)} /> : <SermonForm key={route} id={arg} />;
    nav = false;
  } else if (page === 'notice') {
    screen = <NoticeForm key={route} adding={arg === 'new'} />;
    nav = false;
  } else if (page === 'newride' || (page === 'editride' && arg)) {
    screen = <RideForm key={route} id={arg && Number(arg)} />;
    nav = false;
  } else if (['ride', 'askride', 'planride'].includes(page) && arg) {
    const Screen = { ride: Ride, askride: RideAsk, planride: RidePlan }[page];
    screen = <Screen key={route} id={Number(arg)} />;
    nav = false;
  } else if (['poll', 'votes', 'editpoll', 'copypoll'].includes(page) && arg) {
    const id = Number(arg);
    screen = { poll: <Poll key={route} id={id} />, votes: <PollVotes key={route} id={id} />, editpoll: <PollForm key={route} id={id} />, copypoll: <PollForm key={route} id={id} copying /> }[page];
    nav = false;
  } else if (page === 'newpoll') {
    screen = <PollForm key={route} />;
    nav = false;
  } else if (page === 'chat' && arg) {
    screen = <Chat key={route} id={Number(arg)} />;
    nav = false;
  } else if (page === 'dm' && arg) {
    screen = <Direct key={route} id={route.slice(3)} tab={tab} />;
    nav = false;
  } else if (page === 'person' && arg) {
    screen = <Person key={route} id={route.slice('person-'.length)} tab={tab} />;
  } else if (page === 'deal' && arg) {
    screen = <Deal key={route} id={Number(arg)} />;
    nav = false;
  } else if (page === 'club' && arg) {
    screen = <ClubForm key={route} id={Number(arg)} />;
    nav = false;
  } else if (['people', 'shop', 'talent', 'streak', 'org'].includes(page)) {
    screen = { people: <People key={route} id={Number(arg)} />, shop: <Shop tab={tab} />, talent: <Talent />, streak: <Streak />, org: <Org /> }[page];
  } else if (page === 'forest') {
    screen = <Forest key={route} to={route.slice('forest-'.length)} />;
    nav = false;
  } else if (page === 'me' && arg === 'edit') {
    screen = <MeEdit />;
    nav = false;
  } else if (page === 'settings' || page === 'members') {
    screen = page === 'settings' ? <Settings /> : <Members />;
  } else if (page === 'board' && arg) screen = <Feed key={route} kind="morning" boardId={Number(arg)} />;
  else if (page === 'sermon' && arg) screen = <Sermon key={route} id={arg} />;
  else if (page === 'alerts' || page === 'newchat') {
    screen = page === 'alerts' ? <Alerts tab={tab} messages={arg === 'message'} /> : <NewChat />;
  }
  else if (page === 'rides') screen = <Rides />;
  else if (page === 'polls') screen = <Polls />;
  else if (tab === 'home') screen = <Home />;
  else if (tab === 'mypage') screen = <MyPage />;
  else screen = <Feed key={tab} kind={tab} />;

  return (
    <>
      {screen}
      {nav && (
        <nav aria-label="주요 메뉴" {...swipe}>
          {TABS.map(([key, k]) => (
            <button key={key} aria-current={key === (inMorning ? 'morning' : NEWS.includes(page) ? 'home' : page === 'settings' ? 'mypage' : page) ? 'page' : undefined}
              onClick={() => (key === page ? document.querySelector('main')?.scrollTo(0, 0) : go(key))}>
              <i><Icon name={k.icon} size={26} />{key === 'home' && (badges.waiting > 0
                ? <span className="dot" aria-label={`배정할 인원 ${badges.waiting}명`}>{badges.waiting > 99 ? '99+' : badges.waiting}</span>
                : badges.notice_new && <span className="dot new" role="img" aria-label="새 광고" />)}</i>{k.name}
            </button>
          ))}
        </nav>
      )}
    </>
  );
}
