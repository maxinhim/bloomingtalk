import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as api from './lib/api.js';
import { go, useRoute } from './lib/router.js';
import { KINDS } from './lib/kinds.js';
import { useSwipe } from './lib/swipe.js';
import { errorText } from './lib/format.js';
import { AppContext, Empty, Failed, Icon, useApp } from './ui.jsx';
import WriteButton from './WriteButton.jsx';
import Auth, { Waiting } from './screens/Auth.jsx';
import Feed, { clearFeeds } from './screens/Feed.jsx';
import Home from './screens/Home.jsx';
import NoticeForm from './screens/NoticeForm.jsx';
import Post from './screens/Post.jsx';
import Write from './screens/Write.jsx';
import Alerts from './screens/Alerts.jsx';
import Me from './screens/Me.jsx';
import Members from './screens/Members.jsx';
import Sermon from './screens/Sermon.jsx';
import SermonForm from './screens/SermonForm.jsx';
import { ClubForm, People, Room } from './screens/Groups.jsx';
import Chat from './screens/Chat.jsx';
import Shop, { Give, Talent } from './screens/Shop.jsx';
import Org from './screens/Org.jsx';

const FONT_SIZES = { normal: '16px', large: '18px', huge: '20.5px' };
const loadFont = () => {
  const saved = localStorage.getItem('font');
  return saved in FONT_SIZES ? saved : 'normal';
};

export default function App() {
  // undefined는 확인하는 중, null은 로그인하지 않은 상태
  const [me, setMe] = useState(undefined);
  const [badges, setBadges] = useState({ unread: 0, pending: 0, talent: 0 });
  const [failed, setFailed] = useState(null);
  const [font, setFont] = useState(loadFont);
  const [toast, setToast] = useState('');
  const timer = useRef();

  const say = useCallback((text) => {
    setToast(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 2200);
  }, []);

  useEffect(() => {
    document.documentElement.style.fontSize = FONT_SIZES[font];
    localStorage.setItem('font', font);
  }, [font]);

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
  const refreshBadges = useCallback(() => api.badges().then(setBadges, () => {}), []);

  useEffect(() => {
    api.onSignedOut(() => setMe(null));
    loadMe();
    const onShow = () => document.visibilityState === 'visible' && loadMe();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [loadMe]);

  const id = me?.id;
  useEffect(() => clearFeeds, [id]);

  const ctx = useMemo(() => ({ me, loadMe, say, font, setFont, badges, refreshBadges }), [me, loadMe, say, font, badges, refreshBadges]);

  let screen;
  if (me === undefined) screen = <main>{failed?.code ? <Empty>{errorText(failed)}<button className="link" onClick={loadMe}>다시 시도</button></Empty> : failed && <Failed onRetry={loadMe} />}</main>;
  else if (me === null) screen = <Auth />;
  else if (me.status !== 'approved') screen = <Waiting />;
  else screen = <Main key={me.id} />;

  return (
    <AppContext.Provider value={ctx}>
      <div id="app">
        {screen}
        {toast && <div id="toast" role="status">{toast}</div>}
      </div>
    </AppContext.Provider>
  );
}

const TABS = [['home', { name: '광고', icon: 'news' }], ...Object.entries(KINDS)];

function Main() {
  const { me } = useApp();
  const route = useRoute();
  const [page, arg, board] = route.split('-');
  const inMorning = page === 'board' || page === 'sermon';
  const lastTab = useRef('home');
  if (KINDS[page] || page === 'home') lastTab.current = page;
  if (inMorning) lastTab.current = 'morning';
  if (['room', 'chat', 'people', 'club'].includes(page)) lastTab.current = 'comm';
  const tab = lastTab.current;

  const swipe = useSwipe(TABS.map(([key]) => key), tab, go);

  let screen;
  let nav = true;
  let canWrite = true;
  if (page === 'post' && arg) {
    screen = <Post key={arg} id={arg} tab={tab} />;
    nav = false;
  } else if (page === 'write' && KINDS[arg]) {
    screen = <Write key={route} kind={arg} sermonId={arg === 'morning' ? board : undefined} groupId={arg === 'comm' ? board : undefined} />;
    nav = false;
  } else if (page === 'edit' && arg) {
    screen = <Write key={route} id={arg} />;
    nav = false;
  } else if (page === 'newboard' || (page === 'editboard' && arg)) {
    screen = page === 'newboard' ? <SermonForm key={route} date={route.slice('newboard-'.length)} /> : <SermonForm key={route} id={arg} />;
    nav = false;
  } else if (page === 'notice') {
    screen = <NoticeForm />;
    nav = false;
  } else if (page === 'chat' && arg) {
    screen = <Chat key={route} id={Number(arg)} />;
    nav = false;
  } else if (page === 'club' && arg) {
    screen = <ClubForm key={route} id={arg === 'new' ? undefined : Number(arg)} />;
    nav = false;
  } else if (page === 'give' && arg) {
    screen = <Give key={route} itemId={arg} to={route.split('-').slice(2).join('-')} />;
    nav = false;
  } else if (['people', 'shop', 'talent', 'org'].includes(page)) {
    screen = { people: <People key={route} id={Number(arg)} />, shop: <Shop tab={tab} />, talent: <Talent />, org: <Org /> }[page];
    canWrite = false;
  } else if (page === 'me' || page === 'members') {
    screen = page === 'me' ? <Me tab={tab} /> : <Members />;
    canWrite = false;
  } else if (page === 'room' && arg) {
    screen = <Room key={route} id={Number(arg)} />;
    canWrite = me.groups.includes(Number(arg));
  } else if (page === 'board' && arg) screen = <Feed key={route} kind="morning" boardId={Number(arg)} />;
  else if (page === 'sermon' && arg) screen = <Sermon key={route} id={arg} />;
  else if (page === 'alerts') screen = <Alerts tab={tab} />;
  else if (tab === 'home') {
    screen = <Home />;
    canWrite = false;
  } else screen = <Feed key={tab} kind={tab} />;

  return (
    <>
      {screen}
      {nav && canWrite && <WriteButton key={`write-button-${route}`} board={inMorning ? arg : undefined} group={page === 'room' ? arg : undefined} />}
      {nav && (
        <nav aria-label="주요 메뉴" {...swipe}>
          {TABS.map(([key, k]) => (
            <button key={key} aria-current={key === (inMorning ? 'morning' : page === 'room' ? 'comm' : page) ? 'page' : undefined}
              onClick={() => (key === page ? document.querySelector('main')?.scrollTo(0, 0) : go(key))}>
              <i><Icon name={k.icon} size={26} /></i>{k.name}
            </button>
          ))}
        </nav>
      )}
    </>
  );
}
