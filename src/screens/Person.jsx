import { useCallback, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { go, isReturn } from '../lib/router.js';
import { KINDS } from '../lib/kinds.js';
import AppHeader from '../AppHeader.jsx';
import { Avatar, BackHeader, Empty, Icon, Wait } from '../ui.jsx';
import { MedalPair } from '../Medal.jsx';
import Pull from '../Pull.jsx';
import { forget, PAGE, Posts, remember, useRemembered } from './Feed.jsx';
import { GiftSheet } from './Groups.jsx';

const FILTERS = [['all', '전체'], ...Object.entries(KINDS).map(([key, k]) => [key, k.name])];

// own이면 '내 페이지' 탭으로 연 내 프로필이다.
// 한 사람의 프로필: 선물과 채팅, 그리고 그 사람이 쓴 글 가운데 내가 볼 수 있는 글
export default function Person({ id, tab, own }) {
  const key = own ? 'mypage' : `person-${id}`;
  // 글이나 채팅을 보고 돌아오면 보던 종류와 자리 그대로, 이름을 새로 누르면 맨 위부터 보여준다
  const [filter, setFilter] = useState(() => {
    if (!own && !isReturn()) forget(key);
    return remember(key).filter;
  });
  const [giving, setGiving] = useState(false);
  const count = useRef(PAGE);

  const fetch = useCallback(async (old) => {
    count.current = Math.max(count.current, old?.posts?.length ?? 0);
    const [person, feed] = await Promise.all([
      api.getProfile(id),
      api.listPosts({ author: id, kind: filter === 'all' ? undefined : filter, count: count.current }),
    ]);
    return { person, ...feed };
  }, [id, filter]);
  const { data, setData, failed, load, main } = useRemembered(key, filter, fetch);
  const person = data?.person;
  const total = (name) => (name === 'all' ? Object.keys(KINDS).reduce((n, k) => n + total(k), 0) : person.counts[name] ?? 0);

  // 받아 둔 글에서 먼저 골라 보여주고 나머지는 이어서 받는다
  const choose = (name) => {
    count.current = PAGE;
    setData((d) => ({ ...d, posts: d.posts.filter((p) => name === 'all' || p.kind === name) }));
    setFilter(name);
  };
  const more = () => {
    count.current = data.posts.length + PAGE;
    return load();
  };

  return (
    <>
      {own ? <AppHeader tab="mypage" title="내 페이지" /> : <BackHeader title="프로필" fallback={tab} />}
      <Pull onRefresh={load} />
      <main {...main}>
        <Wait ready={!!data} failed={failed} onRetry={load} />
        {person === null && <Empty>찾을 수 없는 사람이에요</Empty>}
        {person && (
          <>
            <div className="person">
              <Avatar name={person.name} photo={person.avatar} size="l" />
              <h2>{person.name}</h2>
              {person.aff && <span className="t">{person.aff}</span>}
              <MedalPair counts={person.medals} mine={person.me} />
              {person.me && <div className="reach"><button className="btn soft" onClick={() => go('me')}>내 정보</button></div>}
              {!person.me && !person.active && <span className="t">지금은 선물이나 채팅을 할 수 없어요</span>}
              {!person.me && person.active && (
                <div className="reach">
                  <button className="btn soft" onClick={() => setGiving(true)}><Icon name="gift" size={20} />선물하기</button>
                  <button className="btn" onClick={() => go(`dm-${id}`)}><Icon name="talk" size={20} />채팅하기</button>
                </div>
              )}
            </div>
            <h2 className="sect">쓴 글</h2>
            {total('all') === 0 ? <Empty>아직 글이 없어요</Empty> : (
              <>
                <div className="cnt pickable">{FILTERS.map(([name, label]) => (
                  <button key={name} aria-pressed={filter === name} onClick={() => name !== filter && choose(name)}><b>{total(name)}</b>{label}</button>
                ))}</div>
                {total(filter) > 0 && !data.posts.length ? <Wait ready={false} failed={failed} onRetry={load} />
                  : <Posts data={data} setData={setData} load={more} reload={load} inProfile empty="아직 글이 없어요" />}
              </>
            )}
          </>
        )}
      </main>
      {giving && <GiftSheet person={person} onClose={() => setGiving(false)} />}
    </>
  );
}
