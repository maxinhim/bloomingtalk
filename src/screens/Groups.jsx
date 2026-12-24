import { useCallback, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { back, go } from '../lib/router.js';
import { errorText } from '../lib/format.js';
import { Aff, Avatar, BackHeader, Empty, Failed, Icon, Segments, Sheet, SubmitBar, farmName, useApp, useLoad } from '../ui.jsx';
import { ITEMS } from '../../shared/shop.js';
import { Goods } from '../Items.jsx';
import WriteButton from '../WriteButton.jsx';
import { forget, PAGE, Posts, remember, useRemembered } from './Feed.jsx';

const GroupIcon = ({ style }) => <span className="gi" style={style} aria-hidden="true"><Icon name="people" size={25} /></span>;
export const Unread = ({ count }) => (count > 0 ? <span className="un" aria-label={`안 읽은 대화 ${count}개`}>{count > 99 ? '99+' : count}</span> : null);

const about = (g, farms) => {
  if (g.type === 'farm') return g.leader ? `목자 ${g.leader}` : `교인 ${g.people}명`;
  if (g.type === 'community') return `목장 ${farms}개 · 교인 ${g.people}명`;
  return g.description || `교인 ${g.people}명`;
};

// 안 읽은 대화가 있으면 채팅을, 없으면 게시판을 연다
function GroupRow({ group, name = group.name, note, tag = true, icon = true }) {
  let detail = note;
  if (group.joined && group.last_body) detail = `${group.last_mine ? '나' : group.last_author}: ${group.last_body}`;
  let badge = null;
  if (group.joined && group.unread > 0) badge = <Unread count={group.unread} />;
  else if (group.waiting) badge = <span className="st b">승인 대기</span>;
  else if (group.joined && tag) badge = <span className="st">내 모임</span>;
  return (
    <button className="group" onClick={() => go(`${group.joined && group.unread > 0 ? 'chat' : 'room'}-${group.id}`)}>
      {icon && <GroupIcon />}
      <div><b>{name}</b><span className="t">{detail}</span></div>
      {badge}
      {!icon && <Icon name="next" size={18} />}
    </button>
  );
}

export const Fold = ({ title, note, open, onToggle, children }) => (
  <section className="fold">
    <button aria-expanded={open} onClick={onToggle}><b>{title}</b><span className="t">{note}</span><Icon name="down" size={20} /></button>
    {open && <div>{children}</div>}
  </section>
);

// 펼쳐 둔 공동체. 모임을 보고 돌아와도 그대로 남는다
let opened;

export function GroupList({ groups, filter }) {
  const { me } = useApp();
  const [open, setOpen] = useState(opened === undefined ? me.community_id : opened);
  const farmsOf = (id) => groups.filter((g) => g.parent_id === id);
  const toggle = (id) => {
    opened = open === id ? null : id;
    setOpen(opened);
  };

  if (filter === 'all') {
    const mine = groups.filter((g) => g.joined);
    return (
      <>
        {!me.farm_id && groups.some((g) => g.type === 'farm') && <button className="btn soft" onClick={() => go('me-edit')}>내 공동체와 목장 고르기</button>}
        {mine.map((g) => <GroupRow key={g.id} group={g} note={about(g, farmsOf(g.id).length)} tag={false} />)}
        {mine.length === 0 && <Empty art="comm">아직 들어간 모임이 없어요.</Empty>}
      </>
    );
  }
  if (filter === 'farm') {
    return <div className="list folds">{groups.filter((g) => g.type === 'community').map((c) => (
      <Fold key={c.id} title={c.name} note={`목장 ${farmsOf(c.id).length}개`} open={open === c.id} onToggle={() => toggle(c.id)}>
        {farmsOf(c.id).map((g) => <GroupRow key={g.id} group={g} name={farmName({ name: g.short, leader: g.leader })} note={`교인 ${g.people}명`} icon={false} />)}
      </Fold>
    ))}</div>;
  }
  const list = groups.filter((g) => g.type === filter);
  return (
    <>
      {filter === 'club' && <button className="btn soft" onClick={() => go('club-new')}><Icon name="plus" size={20} />새 모임 만들기</button>}
      {list.map((g) => <GroupRow key={g.id} group={g} note={about(g, farmsOf(g.id).length)} />)}
      {list.length === 0 && <Empty art="comm">아직 모임이 없어요.</Empty>}
    </>
  );
}

// 모임 하나 ----------------------------------------------------------------

export const loadGroup = async (id) => (await api.listGroups()).find((g) => g.id === id) ?? null;

export function RoomHeader({ group }) {
  const { say, loadMe } = useApp();
  const [sheet, setSheet] = useState(null);

  async function leave(action, done) {
    setSheet(null);
    try {
      await action(group.id);
      await loadMe();
      forget('comm');
      forget(`room-${group.id}`);
      go('comm', { replace: true });
      say(done);
    } catch (e) {
      say(errorText(e));
    }
  }

  return (
    <BackHeader title={group?.name ?? ''} fallback="comm">
      {group?.joined && (
        <button className="ic people" aria-label={`교인 ${group.people}명 보기`} onClick={() => go(`people-${group.id}`)}>
          교인{group.requests > 0 && <span className="dot">{group.requests}</span>}
        </button>
      )}
      {group?.joined && group.type === 'club' && <button className="ic" aria-label="모임 메뉴" onClick={() => setSheet('menu')}><Icon name="more" /></button>}
      {sheet === 'menu' && (
        <Sheet label="모임 메뉴" onClose={() => setSheet(null)}>
          {group.mine
            ? <><button className="btn g" onClick={() => go(`club-${group.id}`)}>모임 수정하기</button><button className="btn g on" onClick={() => setSheet('delete')}>모임 삭제하기</button></>
            : <button className="btn g on" onClick={() => leave(api.leaveClub, '모임에서 나왔어요')}>모임 나가기</button>}
          <button className="btn g" onClick={() => setSheet(null)}>닫기</button>
        </Sheet>
      )}
      {sheet === 'delete' && (
        <Sheet key="delete" label="삭제 확인" onClose={() => setSheet(null)}>
          <p>모임을 삭제할까요?<span className="t">모임의 글과 대화도 모두 사라져요</span></p>
          <button className="btn g" onClick={() => setSheet(null)}>취소</button>
          <button className="btn" onClick={() => leave(api.deleteClub, '모임을 삭제했어요')}>삭제</button>
        </Sheet>
      )}
    </BackHeader>
  );
}

export const RoomTabs = ({ group, tab }) => (
  <Segments value={tab} onChange={(t) => go(`${t}-${group.id}`, { replace: true })}
    options={[['room', '게시판'], ['chat', <>단체 채팅{tab === 'room' && <Unread count={group.unread} />}</>]]} />
);

export function Room({ id }) {
  const { say } = useApp();
  const key = `room-${id}`;
  remember(key);
  const count = useRef(PAGE);
  const fetch = useCallback(async (old) => {
    count.current = Math.max(count.current, old?.posts?.length ?? 0);
    const [group, feed] = await Promise.all([loadGroup(id), api.listPosts({ kind: 'comm', group: id, count: count.current })]);
    return { group, ...feed };
  }, [id]);
  const { data, setData, failed, load, main } = useRemembered(key, 'all', fetch);
  const group = data?.group;
  const more = () => {
    count.current = data.posts.length + PAGE;
    return load();
  };
  async function run(action, done) {
    try {
      await action(id);
      await load();
      say(done);
    } catch (e) {
      say(errorText(e));
    }
  }

  return (
    <>
      <RoomHeader group={group} />
      <main {...main}>
        {failed && !data && <Failed onRetry={load} />}
        {group === null && <Empty>삭제된 모임이에요.</Empty>}
        {group && !group.joined && (
          <div className="empty">
            <GroupIcon style={{ margin: '0 auto 14px' }} />
            <h2 className="big" style={{ margin: '0 0 4px', color: 'var(--ink)' }}>{group.name}</h2>
            {group.description && <>{group.description}<br /></>}
            {group.owner && `리더 ${group.owner} · `}{group.type === 'farm' && group.leader && `목자 ${group.leader} · `}교인 {group.people}명
            <p className="t" style={{ marginTop: 18 }}>
              {group.type !== 'club' ? `이 ${group.type === 'farm' ? '목장' : '공동체'}에 소속된 교인만 볼 수 있어요.`
                : group.waiting ? '신청했어요. 리더가 승인하면 들어올 수 있어요.' : '가입한 사람만 글과 대화를 볼 수 있어요.'}
            </p>
            <div style={{ padding: '14px 24px 0' }}>
              {group.type !== 'club' ? <button className="btn g" onClick={() => go('me-edit')}>내 소속 바꾸기</button>
                : group.waiting ? <button className="btn g" onClick={() => run(api.leaveClub, '신청을 취소했어요')}>신청 취소</button>
                  : <button className="btn" onClick={() => run(api.applyClub, '가입을 신청했어요')}>가입 신청</button>}
            </div>
          </div>
        )}
        {group?.joined && (
          <>
            <div className="rseg"><RoomTabs group={group} tab="room" /></div>
            <Posts data={group.type === 'farm' ? { ...data, posts: data.posts.map((p) => ({ ...p, aff: null })) } : data} setData={setData} load={more} reload={load} kind="comm" empty={<>아직 글이 없어요.<br />첫 이야기를 나눠보세요.</>} />
          </>
        )}
      </main>
      {group?.joined && <WriteButton kind="comm" at={id} />}
    </>
  );
}

export function People({ id }) {
  const { say } = useApp();
  const { data, failed, load } = useLoad(() => Promise.all([loadGroup(id), api.listPeople(id)]), [id]);
  const [giving, setGiving] = useState(null);
  const [group, people] = data ?? [];

  async function answer(person, accept) {
    try {
      await api.answerClub(id, person.id, accept);
      await load();
      say(accept ? `${person.name}님이 들어왔어요` : '신청을 거절했어요');
    } catch (e) {
      say(errorText(e));
    }
  }

  const waiting = people?.filter((p) => p.waiting) ?? [];
  const inside = people?.filter((p) => !p.waiting) ?? [];
  const role = { farm: '목자', community: '담당 교역자', club: '리더' }[group?.type];
  return (
    <>
      <BackHeader title={group ? `${group.name} 교인` : ''} fallback={`room-${id}`} />
      <main>
        {failed && <Failed onRetry={load} />}
        {waiting.length > 0 && <h2 className="sect">가입 신청 {waiting.length}</h2>}
        {waiting.length > 0 && <div className="list">{waiting.map((p) => (
          <div className="member" key={p.id}>
            <Avatar name={p.name} photo={p.avatar} /><div><b>{p.name}</b><Aff>{p.aff}</Aff></div>
            <button className="btn g" onClick={() => answer(p, false)}>거절</button>
            <button className="btn" onClick={() => answer(p, true)}>승인</button>
          </div>
        ))}</div>}
        {data && <h2 className="sect">교인 {inside.length}</h2>}
        {inside.length > 0 && <div className="list">{inside.map((p) => (
          <div className="member" key={p.id}>
            <Avatar name={p.name} photo={p.avatar} />
            <div><b>{p.name}</b>{group.type !== 'farm' && <Aff>{p.aff}</Aff>}{(p.me || p.leads) && <span className="t">{[p.me && '나', p.leads && role].filter(Boolean).join(' · ')}</span>}</div>
            {!p.me && <><button className="btn g" onClick={() => setGiving(p)}>선물</button><button className="btn soft" onClick={() => go(`dm-${p.id}`)}>채팅</button></>}
          </div>
        ))}</div>}
      </main>
      {giving && <GiftSheet person={giving} onClose={() => setGiving(null)} />}
    </>
  );
}

function GiftSheet({ person, onClose }) {
  const { data, failed, load } = useLoad(api.getShop);
  const items = data ? ITEMS.filter((x) => data.inventory[x.id] > 0) : [];
  const leave = (route) => { onClose(); go(route); };
  return (
    <Sheet label="선물하기" onClose={onClose}>
      <p>{data && !items.length ? '선물할 것이 없어요' : `${person.name}님에게 무엇을 선물할까요?`}</p>
      {failed && <Failed onRetry={load} />}
      {items.length > 0 && <Goods className="scroll" items={items} counts={data.inventory} onPick={(x) => leave(`give-${x.id}-${person.id}`)} />}
      <button className={`btn ${items.length ? 'g' : ''}`} onClick={() => leave('shop')}>상점 가기</button>
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}

// 기타모임 만들기와 수정 --------------------------------------------------------

export function ClubForm({ id }) {
  const { data: group, failed, load } = useLoad(() => (id ? loadGroup(id) : {}), [id]);
  const title = id ? '모임 수정' : '새 모임 만들기';
  if (!group || (id && !group.mine)) {
    return <><BackHeader title={title} fallback="comm" /><main>{failed ? <Failed onRetry={load} /> : group !== undefined && <Empty>수정할 수 없는 모임이에요.</Empty>}</main></>;
  }
  return <ClubEditor title={title} group={group} />;
}

function ClubEditor({ title, group }) {
  const { say, loadMe } = useApp();
  const [name, setName] = useState(group.name ?? '');
  const [description, setDescription] = useState(group.description ?? '');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return say('모임 이름을 적어주세요');
    setBusy(true);
    try {
      const { id } = await api.saveClub({ id: group.id, name, description });
      await loadMe();
      forget('comm');
      forget(`room-${id}`);
      say(group.id ? '저장했어요' : '모임을 만들었어요');
      if (group.id) back(`room-${id}`);
      else go(`room-${id}`, { replace: true });
    } catch (err) {
      say(errorText(err));
      setBusy(false);
    }
  }

  return (
    <>
      <BackHeader title={title} fallback={group.id ? `room-${group.id}` : 'comm'} />
      <main>
        <form id="club" onSubmit={submit}>
          <label htmlFor="name">모임 이름</label>
          <input className="f" id="name" maxLength={20} placeholder="예: 토요 등산모임" value={name} onChange={(e) => setName(e.target.value)} />
          <label htmlFor="description">소개</label>
          <textarea className="f" id="description" rows={3} maxLength={100} placeholder="언제, 어떻게 모이는지 적어주세요" value={description} onChange={(e) => setDescription(e.target.value)} />
          {!group.id && <p className="note">만든 사람이 리더가 되어 가입 신청을 승인해요</p>}
        </form>
      </main>
      <SubmitBar form="club" disabled={busy}>{group.id ? '저장' : '만들기'}</SubmitBar>
    </>
  );
}
