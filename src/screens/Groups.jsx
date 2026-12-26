import { useState } from 'react';
import * as api from '../lib/api.js';
import { back, go } from '../lib/router.js';
import { errorText } from '../lib/format.js';
import { Aff, Avatar, BackHeader, Confirm, Empty, Icon, Sheet, SubmitBar, To, useApp, useLoad, useWrong, Wait } from '../ui.jsx';
import { ITEMS } from '../../shared/shop.js';
import { Goods } from '../Items.jsx';

export const Unread = ({ count }) => (count > 0 ? <span className="un" aria-label={`안 읽은 대화 ${count}개`}>{count > 99 ? '99+' : count}</span> : null);

export const Fold = ({ title, note, open, onToggle, children }) => (
  <section className="fold">
    <button aria-expanded={open} onClick={onToggle}><b>{title}</b><span className="t">{note}</span><Icon name="down" size={20} /></button>
    {open && <div>{children}</div>}
  </section>
);

// 단체 채팅의 머리글과 교인 목록 ----------------------------------------------------------------

export const loadGroup = async (id) => (await api.listGroups()).find((g) => g.id === id) ?? null;

export function RoomHeader({ group }) {
  const { say, loadMe } = useApp();
  const [sheet, setSheet] = useState(null);

  async function leave(action, done) {
    setSheet(null);
    try {
      await action(group.id);
      await loadMe();
      go('alerts-message', { replace: true });
      say(done);
    } catch (e) {
      say(errorText(e));
    }
  }

  return (
    <BackHeader title={group?.name ?? ''} fallback="alerts-message">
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
        <Confirm label="삭제 확인" note="모임의 글과 대화도 모두 사라져요" ok="삭제하기" danger onOk={() => leave(api.deleteClub, '모임을 삭제했어요')} onClose={() => setSheet(null)}>모임을 삭제할까요?</Confirm>
      )}
    </BackHeader>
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
      <BackHeader title={group ? `${group.name} 교인` : ''} fallback={`chat-${id}`} />
      <main>
        <Wait ready={!!data} failed={failed} onRetry={load} />
        {waiting.length > 0 && <h2 className="sect">가입 신청 {waiting.length}</h2>}
        {waiting.length > 0 && <div className="list">{waiting.map((p) => (
          <div className="member" key={p.id}>
            <To id={p.id}><Avatar name={p.name} photo={p.avatar} /><div><b>{p.name}</b><Aff>{p.aff}</Aff></div></To>
            <button className="btn g" onClick={() => answer(p, false)}>거절</button>
            <button className="btn" onClick={() => answer(p, true)}>승인</button>
          </div>
        ))}</div>}
        {data && <h2 className="sect">교인 {inside.length}명</h2>}
        {inside.length > 0 && <div className="list">{inside.map((p) => (
          <div className="member" key={p.id}>
            <To id={p.id}><Avatar name={p.name} photo={p.avatar} />
              <div><b>{p.name}</b>{group.type !== 'farm' && <Aff>{p.aff}</Aff>}{(p.me || p.leads) && <span className="t">{[p.me && '나', p.leads && role].filter(Boolean).join(' · ')}</span>}</div></To>
            {!p.me && <><button className="btn g" onClick={() => setGiving(p)}>선물</button><button className="btn soft" onClick={() => go(`dm-${p.id}`)}>채팅</button></>}
          </div>
        ))}</div>}
      </main>
      {giving && <GiftSheet person={giving} onClose={() => setGiving(null)} />}
    </>
  );
}

export function GiftSheet({ person, onClose }) {
  const { data, failed, load } = useLoad(api.getShop);
  const items = data ? ITEMS.filter((x) => data.inventory[x.id] > 0) : [];
  const leave = (route) => { onClose(); go(route); };
  return (
    <Sheet label="선물하기" onClose={onClose}>
      <p>{data && !items.length ? <>가진 선물이 없어요<span className="t">상점에서 고르면 {person.name}님에게 바로 보낼 수 있어요</span></> : `${person.name}님에게 무엇을 선물할까요?`}</p>
      <Wait ready={!!data} failed={failed} onRetry={load} />
      {items.length > 0 && <Goods className="scroll" items={items} counts={data.inventory} onPick={(x) => leave(`give-${x.id}-${person.id}`)} />}
      {data && <button className={`btn ${items.length ? 'g' : ''}`} onClick={() => leave(`shop-${person.id}`)}>상점 가기</button>}
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}

// 기타모임 수정 --------------------------------------------------------

export function ClubForm({ id }) {
  const { data: group, failed, load } = useLoad(() => loadGroup(id), [id]);
  if (!group?.mine) {
    return <><BackHeader title="모임 수정" fallback={`chat-${id}`} /><main>{group !== undefined ? <Empty>수정할 수 없는 모임이에요</Empty> : <Wait ready={false} failed={failed} onRetry={load} />}</main></>;
  }
  return <ClubEditor group={group} />;
}

function ClubEditor({ group }) {
  const { say, loadMe } = useApp();
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description);
  const [busy, setBusy] = useState(false);
  const wrong = useWrong(name + description);

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return wrong.fail('모임 이름을 적어주세요', 'name');
    setBusy(true);
    try {
      await api.saveClub({ id: group.id, name, description });
      await loadMe();
      say('저장했어요');
      back(`chat-${group.id}`);
    } catch (err) {
      wrong.failed(err);
      setBusy(false);
    }
  }

  return (
    <>
      <BackHeader title="모임 수정" fallback={`chat-${group.id}`} />
      <main>
        <form id="club" onSubmit={submit}>
          <label htmlFor="name">모임 이름</label>
          <input className="f" {...wrong.on('name')} maxLength={20} placeholder="예: 토요 등산모임" value={name} onChange={(e) => setName(e.target.value)} />
          {wrong.why('name')}
          <label htmlFor="description">소개</label>
          <textarea className="f" id="description" rows={3} maxLength={100} placeholder="언제, 어떻게 모이는지 적어주세요" value={description} onChange={(e) => setDescription(e.target.value)} />
        </form>
      </main>
      <SubmitBar form="club" disabled={busy} note={wrong.why()}>{busy ? '저장하는 중' : '저장'}</SubmitBar>
    </>
  );
}
