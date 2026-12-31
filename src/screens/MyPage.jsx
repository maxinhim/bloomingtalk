import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { when } from '../lib/format.js';
import { KINDS } from '../lib/kinds.js';
import { go } from '../lib/router.js';
import { useSwipe } from '../lib/swipe.js';
import { STREAK_KINDS } from '../../shared/streak.js';
import { MEDAL_KINDS } from '../../shared/medal.js';
import AppHeader from '../AppHeader.jsx';
import Chips from '../Chips.jsx';
import { MedalPair } from '../Medal.jsx';
import Pull from '../Pull.jsx';
import forestPic from '../assets/forest/door.webp';
import { Avatar, Empty, Icon, ShareBadge, useApp, Wait } from '../ui.jsx';
import { PAGE, remember, useRemembered } from './Feed.jsx';
import { preloadForest } from './Forest.jsx';

const FILTERS = [['all', '전체'], ...Object.entries(KINDS).map(([key, k]) => [key, k.name])];

// 내 페이지 탭: 내 프로필과 기록, 그 아래에 내가 쓴 모든 글의 미리보기
export default function MyPage() {
  const { me, badges, refreshBadges } = useApp();
  const [filter, setFilter] = useState(() => remember('mypage').filter);
  const count = useRef(PAGE);
  const wall = useRef(null);

  const fetch = useCallback(async (old) => {
    refreshBadges();
    count.current = Math.max(count.current, old?.posts?.length ?? 0);
    const [person, streak, feed, forest] = await Promise.all([
      api.getProfile(me.id), api.getStreak(), api.listPosts({ author: me.id, kind: filter === 'all' ? undefined : filter, count: count.current }),
      api.forestDoor().catch(() => null),
    ]);
    return { person, streak, forest, ...feed };
  }, [me.id, filter, refreshBadges]);
  const { data, setData, failed, load, main } = useRemembered('mypage', filter, fetch);
  useEffect(() => { if (data?.forest) preloadForest(); }, [!data?.forest]);
  const total = (name) => (name === 'all' ? Object.keys(KINDS).reduce((n, k) => n + total(k), 0) : data?.person.counts[name] ?? 0);

  // 받아 둔 글에서 먼저 골라 보여주고 나머지는 이어서 받는다. 글을 내려 보던 중이면 글의 처음으로 간다
  const choose = (name) => {
    count.current = PAGE;
    setData((d) => d && { ...d, posts: d.posts.filter((p) => name === 'all' || p.kind === name) });
    setFilter(name);
    const top = wall.current?.offsetTop - main.ref.current.offsetTop;
    if (main.ref.current.scrollTop > top) main.ref.current.scrollTop = top;
  };
  const swipe = useSwipe(FILTERS.map(([key]) => key), filter, choose);
  const [busy, setBusy] = useState(false);
  const more = async () => {
    count.current = data.posts.length + PAGE;
    setBusy(true);
    await load();
    setBusy(false);
  };

  return (
    <>
      <AppHeader tab="mypage" title="내 페이지" />
      <Pull onRefresh={load} />
      <main {...main}>
        <div className="myself">
          <Avatar name={me.name} photo={me.avatar} size="l" />
          <div><h2>{me.name}</h2><span className="t">{me.aff ?? '공동체와 목장을 골라주세요'}</span></div>
          <button className="edit" onClick={() => go('me-edit')}>프로필 수정</button>
        </div>
        <Wait ready={data} failed={failed} onRetry={load} />
        {data && (
          <>
            <div className="stats">
              {Object.keys(STREAK_KINDS).map((kind) => (
                <button key={kind} onClick={() => go('streak')}><b>{data.streak[kind].count}일</b>{MEDAL_KINDS[kind]} 연속</button>
              ))}
              <button onClick={() => go('talent')}><b>{badges.talent}</b>내 달란트</button>
            </div>
            <MedalPair counts={data.person.medals} mine />
            {data.forest && <ForestDoor {...data.forest} />}
            <section className="wall" ref={wall} {...swipe}>
              <h2>내가 쓴 글 <small>{total('all')}</small></h2>
              <Chips options={FILTERS} value={filter} onChoose={choose} />
              {total(filter) === 0 && <NoPosts kind={filter} />}
              {total(filter) > 0 && !data.posts.length && <Wait ready={false} failed={failed} onRetry={load} />}
              {data.posts.length > 0 && <div className="tiles">{data.posts.map((p) => <Tile key={p.id} post={p} />)}</div>}
              {data.more && <button className="link" disabled={busy} onClick={more}>더 보기</button>}
            </section>
          </>
        )}
      </main>
    </>
  );
}

// 말씀의숲으로 들어가는 문. 지금 숲에 있는 일을 하나만 알려 준다
const ForestDoor = ({ fresh, notes, ripe, dry }) => (
  <button className="door" onClick={() => go('forest')}>
    <img src={forestPic} alt="" />
    <span>
      <b>말씀의숲</b>
      <span className="t">
        {fresh ? '나만의 숲을 가꿔 보세요' : notes ? `게시판에 새 글이 ${notes}개 있어요` : ripe ? '다 익은 열매를 거두어 주세요' : dry ? '밭이 물을 기다려요' : '숲이 조용히 자라고 있어요'}
      </span>
    </span>
    <Icon name="next" />
  </button>
);

// 글 하나의 미리보기. 사진이 있으면 사진을 가득 채우고, 없으면 옅은 바탕 하나에 글을 크게 보여준다. 종류는 작은 아이콘의 모양과 색으로 구별한다
const LOCKS = { community: '공동체만', farm: '목장만', me: '나만 보기' };
function Tile({ post: p }) {
  const [broken, setBroken] = useState(false);
  const photo = !broken && p.photos[0]?.url;
  const title = p.title || p.ref;
  const text = p.items.length ? p.items.join('\n') : p.body;
  return (
    <button className={`tile ${p.kind} ${photo ? 'pictured' : ''}`} onClick={() => go(`post-${p.id}`)}>
      {photo && <img src={photo} alt="" loading="lazy" onError={() => setBroken(true)} />}
      <span className="top">
        <span className="kind"><Icon name={KINDS[p.kind].icon} size={16} />{KINDS[p.kind].name}</span>
        {LOCKS[p.audience] && <span className="lock" role="img" aria-label={LOCKS[p.audience]}><Icon name="lock" size={15} /></span>}
        {p.kind === 'share' && p.share_status !== 'open' && <ShareBadge status={p.share_status} />}
      </span>
      <span className="say">{title && <b>{title}</b>}{text && <span>{text}</span>}</span>
      <span className="foot">
        <span>{when(p.created_at)}</span>
        {p.like_count > 0 && <span aria-label={`좋아요 ${p.like_count}개`}><Icon name="heart" size={14} />{p.like_count}</span>}
        {p.comment_count > 0 && <span aria-label={`댓글 ${p.comment_count}개`}><Icon name="talk" size={14} />{p.comment_count}</span>}
      </span>
    </button>
  );
}

function NoPosts({ kind }) {
  const to = kind === 'all' ? 'thanks' : kind;
  return (
    <Empty art={to}>아직 쓴 글이 없어요.<br />첫 글을 남기면 여기에 모여요.
      <button className="btn soft" onClick={() => go(`write-${to}`)}>{KINDS[to].write}</button>
    </Empty>
  );
}
