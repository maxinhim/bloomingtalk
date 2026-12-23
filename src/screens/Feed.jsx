import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import emblem from '../assets/emblem-small.png';
import giftImage from '../assets/gift.webp';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { boardName, isThisWeek, when } from '../lib/format.js';
import { KINDS } from '../lib/kinds.js';
import { Avatar, BackHeader, Empty, Failed, Icon, Photo, ShareBadge, useApp } from '../ui.jsx';
import { PostActions, PostAuthor, PostBody } from './PostParts.jsx';
import { hasSermonText } from './SermonParts.jsx';

const FILTER_KEYS = { 전체: 'all', '주차별 게시판': 'all', 나눔중: 'open' };
const filterKey = (label) => FILTER_KEYS[label] ?? 'mine';

// 글을 보고 돌아왔을 때 목록과 스크롤 위치를 그대로 보여주기 위해 화면별로 기억해 둔다
const memory = {};
export const forget = (key) => delete memory[key];
export const clearFeeds = () => Object.keys(memory).forEach(forget);
export const showMine = (kind) => { memory[kind] = { filter: 'mine', scroll: 0 }; };

// 기억해 둔 것을 먼저 보여주고, 화면이 열리거나 앱으로 돌아올 때 새로 불러온다
function useRemembered(key, filter, fetch) {
  const [data, setData] = useState(() => memory[key].data);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const view = useRef(null);

  const load = useCallback(async () => {
    const call = ++latest.current;
    setFailed(false);
    try {
      const next = await fetch(memory[key].data);
      if (call === latest.current) setData(next);
    } catch {
      if (call === latest.current) setFailed(true);
    }
  }, [key, fetch]);

  useEffect(() => { memory[key] = { ...memory[key], filter, data }; }, [key, filter, data]);
  useLayoutEffect(() => { view.current.scrollTop = memory[key].scroll; }, []);
  useEffect(() => {
    load();
    const onShow = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      latest.current += 1;
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [load]);

  const onScroll = (e) => { if (memory[key]) memory[key].scroll = e.currentTarget.scrollTop; };
  return { data, setData, failed, load, main: { ref: view, onScroll, className: 'glow' } };
}

function Posts({ data, setData, load, kind, empty, showBoard }) {
  const [busy, setBusy] = useState(false);
  const patch = (id, change) => setData((d) => ({ ...d, posts: d.posts.map((p) => (p.id === id ? { ...p, ...change } : p)) }));
  const drop = (id) => setData((d) => ({ ...d, posts: d.posts.filter((p) => p.id !== id) }));
  const more = async () => {
    setBusy(true);
    await load();
    setBusy(false);
  };
  if (data.posts.length === 0) return <Empty art={kind}>{empty}</Empty>;
  return (
    <>
      {data.posts.map((p) => (kind === 'share'
        ? <ShareRow key={p.id} post={p} />
        : (
          <article key={p.id}>
            <PostAuthor post={p} showBoard={showBoard} onDeleted={() => drop(p.id)} />
            <div className="open" role="link" tabIndex={0} style={{ cursor: 'pointer' }}
              onClick={() => go(`post-${p.id}`)} onKeyDown={(e) => e.key === 'Enter' && go(`post-${p.id}`)}>
              <PostBody post={p} clamp /><Photo src={p.image} />
            </div>
            <PostActions post={p} onChange={(c) => patch(p.id, c)} onTalk={() => go(`post-${p.id}`)} />
          </article>
        )))}
      {data.more && <button className="link" disabled={busy} onClick={more}>더 보기</button>}
    </>
  );
}

const PAGE = 20;

export default function Feed({ kind }) {
  const { me } = useApp();
  memory[kind] ??= { filter: 'all', scroll: 0 };
  const [filter, setFilter] = useState(memory[kind].filter);
  const count = useRef(PAGE);
  const boards = kind === 'morning' && filter === 'all';
  const [unread, setUnread] = useState(0);
  const [pending, setPending] = useState(0);

  const fetch = useCallback((old) => {
    api.countUnread().then(setUnread);
    if (me.is_admin) api.countPending().then(setPending);
    if (boards) return api.listBoards();
    count.current = Math.max(count.current, old?.posts?.length ?? 0);
    return api.listPosts({ kind, filter }, me.id, count.current);
  }, [kind, filter, boards, me.id, me.is_admin]);
  const { data, setData, failed, load, main } = useRemembered(kind, filter, fetch);

  const choose = (key) => {
    if (key === filter) return;
    count.current = PAGE;
    memory[kind].data = undefined;
    setData(undefined);
    setFilter(key);
    main.ref.current.scrollTop = 0;
  };
  const more = () => {
    count.current = data.posts.length + PAGE;
    return load();
  };

  return (
    <>
      <header>
        <h1 className="logo"><img src={emblem} alt="" />사랑이톡</h1>
        <button className="ic" onClick={() => go('alerts')} aria-label={unread ? `알림 ${unread}개` : '알림'}>
          <Icon name="bell" size={25} />{unread > 0 && <span className="dot">{unread > 99 ? '99+' : unread}</span>}
        </button>
        <button className="ic" onClick={() => go('me')} aria-label={pending ? `내 정보, 승인 대기 ${pending}명` : '내 정보'}>
          <Avatar name={me.name} size="s" />{pending > 0 && <span className="dot">{pending}</span>}
        </button>
      </header>
      <main {...main}>
        <div className="chips">
          {KINDS[kind].filters.map((label) => (
            <button key={label} className="chip" aria-pressed={filterKey(label) === filter} onClick={() => choose(filterKey(label))}>{label}</button>
          ))}
        </div>
        {failed && !data && <Failed onRetry={load} />}
        {boards && data && <Boards boards={data} />}
        {!boards && data && (
          <Posts data={data} setData={setData} load={more} kind={kind} showBoard empty={<>아직 글이 없어요.<br />첫 글을 남겨보세요.</>} />
        )}
      </main>
    </>
  );
}

function Boards({ boards }) {
  const { me } = useApp();
  return (
    <>
      {boards.length === 0 && <Empty art="morning">아직 게시판이 없어요.</Empty>}
      {boards.map((b) => (
        <button key={b.id} className="week" onClick={() => go(`board-${b.id}`)}>
          <div className="top">{boardName(b.preached_on)}{isThisWeek(b.preached_on) && <span className="st">이번 주</span>}</div>
          <h2>{b.title}</h2>
          <span className="t">{b.passage} · 묵상 {b.count}</span>
        </button>
      ))}
      {me.is_admin && <button className="link" onClick={() => go('newboard')}>새 주차 게시판 만들기</button>}
    </>
  );
}

// 한 주의 게시판: 설교 안내와 그 주의 묵상 글
export function Board({ id }) {
  const { me } = useApp();
  const key = `board-${id}`;
  memory[key] ??= { filter: 'all', scroll: 0 };
  const count = useRef(PAGE);
  const fetch = useCallback(async (old) => {
    count.current = Math.max(count.current, old?.posts?.length ?? 0);
    const [sermon, posts] = await Promise.all([api.getSermon(id), api.listPosts({ kind: 'morning', sermonId: id }, me.id, count.current)]);
    return { sermon, ...posts };
  }, [id, me.id]);
  const { data, setData, failed, load, main } = useRemembered(key, 'all', fetch);
  const sermon = data?.sermon;
  const more = () => {
    count.current = data.posts.length + PAGE;
    return load();
  };

  return (
    <>
      <BackHeader title={sermon ? boardName(sermon.preached_on) : ''} fallback="morning" />
      <main {...main}>
        {failed && !data && <Failed onRetry={load} />}
        {sermon === null && <Empty>삭제된 게시판이에요.</Empty>}
        {sermon && (
          <>
            <div className="sermon">
              <h2>{sermon.title}</h2>
              {sermon.subtitle && <p className="t">{sermon.subtitle}</p>}
              <p className="t">{sermon.passage}</p>
              {hasSermonText(sermon) && <button className="btn" onClick={() => go(`sermon-${id}`)}>설교 요약</button>}
              {me.is_admin && <button className="link" onClick={() => go(`editboard-${id}`)}>게시판 수정</button>}
            </div>
            <Posts data={data} setData={setData} load={more} kind="morning" empty={<>아직 묵상이 없어요.<br />첫 묵상을 남겨보세요.</>} />
          </>
        )}
      </main>
    </>
  );
}

const ShareRow = ({ post }) => (
  <button className="item" onClick={() => go(`post-${post.id}`)}>
    {post.image ? <Photo src={post.image} alt={post.title} /> : <img className="pic" src={giftImage} alt="" />}
    <div>
      <h2>{post.title}</h2>
      <span className="t">{post.place && `${post.place} · `}{when(post.created_at)}</span>
      <div className="meta">
        <ShareBadge status={post.share_status} />
        <span><Icon name="heart" size={17} />{post.likeCount}</span>
        <span><Icon name="talk" size={17} />{post.commentCount}</span>
      </div>
    </div>
  </button>
);
