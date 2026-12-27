import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { getItem } from '../../shared/shop.js';
import giftImage from '../assets/gift.webp';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { useSwipe } from '../lib/swipe.js';
import { when } from '../lib/format.js';
import { KINDS } from '../lib/kinds.js';
import { Empty, Icon, Photo, Photos, ShareBadge, useApp, Wait } from '../ui.jsx';
import Chips from '../Chips.jsx';
import WriteButton, { WritePrompt } from '../WriteButton.jsx';
import AppHeader from '../AppHeader.jsx';
import Pull from '../Pull.jsx';
import { Cards, ItemArt, Stickers, stickersOf } from '../Items.jsx';
import { Heading, PostActions, PostAuthor, PostBody } from './PostParts.jsx';
import { goRegister, latestBoard, SermonCard } from './SermonWeek.jsx';

// 글을 보고 돌아왔을 때 목록과 스크롤 위치를 그대로 보여주기 위해 화면별로 기억해 둔다
const memory = {};
export const forget = (key) => delete memory[key];
export const clearFeeds = () => Object.keys(memory).forEach(forget);
export const showMine = (kind) => { memory[kind] = { filter: 'mine', scroll: 0 }; };

// 기억해 둔 것을 먼저 보여주고, 화면이 열리거나 앱으로 돌아올 때 새로 불러온다
export const remember = (key) => { memory[key] ??= { filter: 'all', scroll: 0 }; return memory[key]; };
export function useRemembered(key, filter, fetch) {
  const [data, setData] = useState(() => memory[key].data);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const view = useRef(null);

  const load = useCallback(async () => {
    const call = ++latest.current;
    if (!memory[key].data) setFailed(false);
    try {
      const next = await fetch(memory[key].data);
      if (call === latest.current) { setData(next); setFailed(false); }
      return true;
    } catch {
      if (call === latest.current) setFailed(true);
      return false;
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

// 글을 보고 돌아왔을 때도 펼친 글은 펼친 채로 두어 스크롤 위치가 어긋나지 않게 한다
const unfolded = new Set();

const BRIEF = 40;

// 목록의 모든 글은 높이가 같다. 넘치는 글은 '더보기'로 펼치고, 사진과 카드는 작게 보여주다가 펼치면 크게 보여준다
function Fold({ post }) {
  const box = useRef(null);
  const text = useRef(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(() => unfolded.has(post.id));
  const cards = post.cards.filter(getItem);
  const extras = post.photos.length + cards.length;
  // 한두 줄짜리 글은 빈자리가 남지 않게 가운데에 크게 보여준다
  const brief = !post.title && !post.ref && !post.items.length && !extras && post.body.length <= BRIEF && !post.body.includes('\n');

  useLayoutEffect(() => {
    if (open) return undefined;
    const measure = () => text.current && setLong(text.current.scrollHeight > box.current.clientHeight + 1);
    const watch = new ResizeObserver(measure);
    watch.observe(box.current);
    measure();
    document.fonts?.ready.then(measure);
    return () => watch.disconnect();
  }, [open, post]);

  const toggle = () => {
    flushSync(() => setOpen(!open));
    if (open) unfolded.delete(post.id);
    else unfolded.add(post.id);
    // 긴 글을 접으면 보던 자리가 다른 글이 되므로 접은 글로 돌아온다
    if (open) box.current.closest('article').scrollIntoView({ block: 'nearest' });
  };
  const more = long || extras > 0;
  const view = () => go(`post-${post.id}`);

  return (
    <div ref={box} className={`glance ${open ? '' : 'shut'} ${more ? 'more' : ''} ${brief ? 'brief-post' : ''}`}>
      <div className="open" role="link" tabIndex={0} onClick={view} onKeyDown={(e) => e.key === 'Enter' && view()}>
        <div ref={text} className="words"><PostBody post={post} /></div>
        {open && <><Photos list={post.photos} /><Cards ids={cards} /></>}
        {!open && extras > 0 && (
          <div className="side">
            {post.photos.length ? <Photo src={post.photos[0].url} /> : <ItemArt item={getItem(cards[0])} />}
            {extras > 1 && <span className="extra" aria-label={`사진과 카드 ${extras}개`}>+{extras - 1}</span>}
          </div>
        )}
      </div>
      {more && <button className="unfold" aria-expanded={open} onClick={toggle}>{open ? '접기' : '더보기'}<Icon name="down" size={14} /></button>}
    </div>
  );
}

export function Posts({ data, setData, load, reload, kind, inProfile, empty }) {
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
      {data.posts.map((p) => (p.kind === 'share'
        ? <ShareRow key={p.id} post={p} />
        : (
          <article key={p.id}>
            <PostAuthor post={p} inProfile={inProfile} onDeleted={() => { drop(p.id); if (inProfile) reload(); }} onDecorated={reload} />
            <Fold post={p} />
            <PostActions post={p} onChange={(c) => patch(p.id, c)} onTalk={() => go(`post-${p.id}`)} />
          </article>
        )))}
      {data.more && <button className="link" disabled={busy} onClick={more}>더 보기</button>}
    </>
  );
}

export const PAGE = 20;

// 아침묵상은 어느 카테고리에서나 boardId의 설교(없으면 가장 최근 설교)를 위에, 그 설교의 묵상 글을 아래에 보여준다
export default function Feed({ kind, boardId }) {
  const { me, refreshBadges } = useApp();
  const key = boardId ? `board-${boardId}` : kind;
  remember(key);
  // 교육부서에는 목장이 없다
  const filters = KINDS[kind].filters.filter(([name]) => name !== 'farm' || !me.is_dept);
  const [filter, setFilter] = useState(filters.some(([name]) => name === memory[key].filter) ? memory[key].filter : 'all');
  const count = useRef(PAGE);
  const boards = kind === 'morning';

  const fetch = useCallback(async (old) => {
    refreshBadges();
    count.current = Math.max(count.current, old?.posts?.length ?? 0);
    if (boards) {
      // 볼 설교를 이미 알면 목록과 글을 한 번에 받는다
      const known = boardId ?? old?.board?.id;
      const posts = (sermon) => api.listPosts({ kind, sermon, filter, count: count.current });
      const [all, feed] = await Promise.all([api.listBoards(), known && posts(known)]);
      const board = boardId ? all.find((b) => b.id === boardId) ?? null : latestBoard(all);
      return { boards: all, board, ...(board && (board.id === known ? feed : await posts(board.id))) };
    }
    return api.listPosts({ kind, filter, count: count.current });
  }, [kind, filter, boards, boardId, refreshBadges]);
  const { data, setData, failed, load, main } = useRemembered(key, filter, fetch);

  const choose = (next) => {
    if (next === filter) return;
    count.current = PAGE;
    // 아침묵상은 설교를 그대로 두고 글만 바꾼다
    const kept = boards && data ? { boards: data.boards, board: data.board } : undefined;
    memory[key].data = kept;
    setData(kept);
    setFilter(next);
    main.ref.current.scrollTop = 0;
  };
  const swipe = useSwipe(filters.map(([name]) => name), filter, choose);
  const more = () => {
    count.current = data.posts.length + PAGE;
    return load();
  };

  return (
    <>
      <AppHeader tab={kind} title={KINDS[kind].name} />
      <Pull onRefresh={load} />
      <main {...main} {...swipe}>
        <Chips options={filters} value={filter} onChoose={choose} />
        <Wait ready={boards ? data && (!data.board || data.posts) : data} failed={failed} onRetry={load} />
        {boards && data && !data.board && <NoSermon boards={data.boards} />}
        {boards && data?.board && (
          <>
            <SermonCard boards={data.boards} board={data.board} onChoose={(b) => openBoard(b, data.boards, filter)} />
            <WritePrompt kind={kind} at={boardId} />
            {data.posts && <Posts data={data} setData={setData} load={more} reload={load} kind={kind} empty={<NoPosts kind={kind} filter={filter} />} />}
          </>
        )}
        {kind === 'thanks' && data && <WritePrompt kind={kind} />}
        {!boards && data && (
          <Posts data={data} setData={setData} load={more} reload={load} kind={kind} empty={<NoPosts kind={kind} filter={filter} />} />
        )}
      </main>
      {(!boards || data?.board) && <WriteButton kind={kind} at={boardId} />}
    </>
  );
}

// 다른 설교로 갈 때 설교 카드는 바로 보여주고 글은 이어서 불러온다
function openBoard(board, boards, filter = 'all') {
  const key = `board-${board.id}`;
  const seen = memory[key]?.filter === filter ? memory[key].data : undefined;
  memory[key] = { filter, scroll: 0, data: { ...seen, boards, board } };
  go(key, { replace: true });
}

// 비어 있는 까닭과 이곳에 무엇이 모이는지 알려준다
const NO_POSTS = {
  morning: ['묵상이', '설교를 읽고 떠오른 생각을 한 줄부터 적어보세요.'],
  thanks: ['감사일기가', '오늘 고마웠던 일을 한 가지만 적어도 좋아요.'],
  share: ['나눔 글이', '쓰지 않는 물건을 사진과 함께 올리면 필요한 분이 채팅으로 연락해요.'],
};

function NoPosts({ kind, filter }) {
  const [what, tip] = NO_POSTS[kind];
  const { me } = useApp();
  if (['community', 'farm'].includes(filter)) {
    if (!me.farm_id) return <>아직 공동체와 목장을 고르지 않았어요<button className="btn soft" onClick={() => go('me-edit')}>내 정보에서 고르기</button></>;
    if (filter === 'farm' && !me.groups.includes(me.farm_id)) return <>담당 교역자는 목장이 따로 없어요.<br />공동체에서 함께 볼 수 있어요.</>;
    return <>우리 {filter === 'farm' ? '목장' : '공동체'} {what} 아직 없어요.<br />{tip}</>;
  }
  return <>아직 {filter === 'mine' && '내가 남긴 '}{what} 없어요.<br />{tip}</>;
}

function NoSermon({ boards }) {
  const { me } = useApp();
  return (
    <>
      <Empty art="morning">{boards.length ? '삭제된 설교예요' : <>아직 올라온 설교가 없어요.<br />{me.is_admin ? '설교를 올리면 교인들이 묵상을 쓸 수 있어요.' : '설교가 올라오면 묵상을 쓸 수 있어요.'}</>}</Empty>
      {boards.length > 0 && <button className="btn g" onClick={() => go('morning', { replace: true })}>최근 설교 보기</button>}
      {!boards.length && me.is_admin && <button className="btn" onClick={() => goRegister(boards)}>설교문 추가</button>}
    </>
  );
}

const ShareRow = ({ post }) => (
  <button className={`item ${post.share_status === 'done' ? 'over' : ''}`} onClick={() => go(`post-${post.id}`)}>
    <span className="cover">
      {post.photos.length ? <Photo src={post.photos[0].url} alt={post.title} /> : <img className="pic" src={giftImage} alt="" />}
      {post.photos.length > 1 && <span className="extra" aria-label={`사진 ${post.photos.length}장`}>+{post.photos.length - 1}</span>}
    </span>
    <div>
      <div className="top"><Heading title={post.title} /><ShareBadge status={post.share_status} /></div>
      {(post.body || post.place) && <p className="sum">{post.body || post.place}</p>}
      <div className="meta">
        <span>{when(post.created_at)}</span>
        {post.body && post.place && <span className="place">{post.place}</span>}
        {post.like_count > 0 && <span><Icon name="heart" size={15} />{post.like_count}</span>}
        {post.comment_count > 0 && <span><Icon name="talk" size={15} />{post.comment_count}</span>}
        {stickersOf(post).length > 0 && <span className="stuck"><Stickers list={stickersOf(post)} /></span>}
      </div>
    </div>
  </button>
);
