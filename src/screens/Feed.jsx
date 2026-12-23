import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import appLogo from '../assets/app-logo.webp';
import giftImage from '../assets/gift.webp';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { when } from '../lib/format.js';
import { KINDS } from '../lib/kinds.js';
import { Avatar, Empty, Failed, Icon, Photo, ShareBadge, useApp } from '../ui.jsx';
import { Cards, COIN, isShiny } from '../Items.jsx';
import { GroupList } from './Groups.jsx';
import { Heading, PostActions, PostAuthor, PostBody } from './PostParts.jsx';
import { Calendar, latestBoard, SermonCard, WeekNav } from './SermonWeek.jsx';

// 글을 보고 돌아왔을 때 목록과 스크롤 위치를 그대로 보여주기 위해 화면별로 기억해 둔다
const memory = {};
export const forget = (key) => delete memory[key];
export const clearFeeds = () => Object.keys(memory).forEach(forget);
export const showMine = (kind) => { memory[kind] = { filter: kind === 'comm' ? 'all' : 'mine', scroll: 0 }; };

// 기억해 둔 것을 먼저 보여주고, 화면이 열리거나 앱으로 돌아올 때 새로 불러온다
export const remember = (key) => { memory[key] ??= { filter: 'all', scroll: 0 }; };
export function useRemembered(key, filter, fetch) {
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

export function Posts({ data, setData, load, reload, kind, empty, showBoard }) {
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
          <article key={p.id} className={isShiny(p.sticker) ? 'hi' : ''}>
            <PostAuthor post={p} showBoard={showBoard} onDeleted={() => drop(p.id)} />
            <div className="open" role="link" tabIndex={0} style={{ cursor: 'pointer' }}
              onClick={() => go(`post-${p.id}`)} onKeyDown={(e) => e.key === 'Enter' && go(`post-${p.id}`)}>
              <PostBody post={p} clamp /><Photo src={p.image} /><Cards ids={p.cards} />
            </div>
            <PostActions post={p} onChange={(c) => patch(p.id, c)} onTalk={() => go(`post-${p.id}`)} onDecorated={reload} />
          </article>
        )))}
      {data.more && <button className="link" disabled={busy} onClick={more}>더 보기</button>}
    </>
  );
}

export const PAGE = 20;

// 아침묵상의 '주일설교'는 boardId의 설교(없으면 가장 최근 설교)와 그 묵상 글을 보여준다
export default function Feed({ kind, boardId }) {
  const { me, badges, refreshBadges } = useApp();
  const key = boardId ? `board-${boardId}` : kind;
  remember(key);
  const [filter, setFilter] = useState(memory[key].filter);
  const count = useRef(PAGE);
  const boards = kind === 'morning' && filter === 'all';
  const groups = kind === 'comm';
  // 모임 목록은 어느 카테고리에서나 같은 자료를 쓰므로 다시 부르지 않는다
  const query = groups ? '' : filter;

  const fetch = useCallback(async (old) => {
    refreshBadges();
    if (groups) return api.listGroups();
    count.current = Math.max(count.current, old?.posts?.length ?? 0);
    if (boards) {
      // 볼 설교를 이미 알면 목록과 글을 한 번에 받는다
      const known = boardId ?? old?.board?.id;
      const posts = (sermon) => api.listPosts({ kind, sermon, count: count.current });
      const [all, feed] = await Promise.all([api.listBoards(), known && posts(known)]);
      const board = boardId ? all.find((b) => b.id === boardId) ?? null : latestBoard(all);
      return { boards: all, board, ...(board && (board.id === known ? feed : await posts(board.id))) };
    }
    return api.listPosts({ kind, filter: query, count: count.current });
  }, [kind, query, boards, boardId, groups, refreshBadges]);
  const { data, setData, failed, load, main } = useRemembered(key, filter, fetch);

  const choose = (next) => {
    if (next === filter) return;
    if (boardId) {
      memory[kind] = { filter: next, scroll: 0 };
      return go(kind, { replace: true });
    }
    count.current = PAGE;
    if (!groups) {
      memory[kind].data = undefined;
      setData(undefined);
    }
    setFilter(next);
    main.ref.current.scrollTop = 0;
  };
  const more = () => {
    count.current = data.posts.length + PAGE;
    return load();
  };

  return (
    <>
      <header>
        <h1 className="logo"><img src={appLogo} alt="사랑이톡" /></h1>
        <button className="purse" onClick={() => go('shop')} aria-label={`달란트 ${badges.talent}개, 상점 열기`}><img src={COIN} alt="" />{badges.talent}</button>
        <button className="ic" onClick={() => go('alerts')} aria-label={badges.unread ? `알림 ${badges.unread}개` : '알림'}>
          <Icon name="bell" size={25} />{badges.unread > 0 && <span className="dot">{badges.unread > 99 ? '99+' : badges.unread}</span>}
        </button>
        <button className="ic" onClick={() => go('me')} aria-label={badges.pending ? `내 정보, 승인 대기 ${badges.pending}명` : '내 정보'}>
          <Avatar name={me.name} size="s" />{badges.pending > 0 && <span className="dot">{badges.pending}</span>}
        </button>
      </header>
      <main {...main}>
        <div className="chips">
          {KINDS[kind].filters.map(([name, label]) => (
            <button key={name} className="chip" aria-pressed={name === filter} onClick={() => choose(name)}>{label}</button>
          ))}
        </div>
        {failed && !data && <Failed onRetry={load} />}
        {boards && data && !data.board && <NoSermon boards={data.boards} />}
        {boards && data?.board && (
          <>
            <WeekNav boards={data.boards} board={data.board} onChoose={(b) => openBoard(b, data.boards)} />
            <SermonCard board={data.board} />
            {data.posts && <Posts data={data} setData={setData} load={more} reload={load} kind={kind} empty={<>아직 묵상이 없어요.<br />첫 묵상을 남겨보세요.</>} />}
          </>
        )}
        {groups && data && <GroupList groups={data} filter={filter} />}
        {!boards && !groups && data && (
          <Posts data={data} setData={setData} load={more} reload={load} kind={kind} showBoard empty={<>아직 글이 없어요.<br />첫 글을 남겨보세요.</>} />
        )}
      </main>
    </>
  );
}

// 다른 설교로 갈 때 설교 카드는 바로 보여주고 글은 이어서 불러온다
function openBoard(board, boards) {
  const key = `board-${board.id}`;
  memory[key] = { ...memory[key], filter: 'all', scroll: 0, data: { ...memory[key]?.data, boards, board } };
  go(key, { replace: true });
}

function NoSermon({ boards }) {
  const { me } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Empty art="morning">{boards.length ? '삭제된 설교예요.' : '아직 등록된 설교가 없어요.'}</Empty>
      {(boards.length > 0 || me.is_admin) && <button className="btn g" onClick={() => setOpen(true)}>달력 열기</button>}
      {open && <Calendar boards={boards} onClose={() => setOpen(false)} onChoose={(b) => { setOpen(false); openBoard(b, boards); }} />}
    </>
  );
}

const ShareRow = ({ post }) => (
  <button className={`item ${isShiny(post.sticker) ? 'hi' : ''}`} onClick={() => go(`post-${post.id}`)}>
    {post.image ? <Photo src={post.image} alt={post.title} /> : <img className="pic" src={giftImage} alt="" />}
    <div>
      <Heading sticker={post.sticker} title={post.title} />
      <span className="t">{post.place && `${post.place} · `}{when(post.created_at)}</span>
      <div className="meta">
        <ShareBadge status={post.share_status} />
        <span><Icon name="heart" size={17} />{post.like_count}</span>
        <span><Icon name="talk" size={17} />{post.comment_count}</span>
      </div>
    </div>
  </button>
);
