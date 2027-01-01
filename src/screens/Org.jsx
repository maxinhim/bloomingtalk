import { useState } from 'react';
import * as api from '../lib/api.js';
import { errorText } from '../lib/format.js';
import { Avatar, BackHeader, communityName, Confirm, Empty, farmName, FarmPicker, Icon, realFarms, Segments, Sheet, useApp, useLoad, useWrong, Wait } from '../ui.jsx';
import { Fold } from './Groups.jsx';

// 관리자용: 공동체와 목장 편성, 교인 소속
export default function Org() {
  const { me, say, loadMe } = useApp();
  const [tab, setTab] = useState('org');
  const [open, setOpen] = useState(null);
  const [sheet, setSheet] = useState(null);
  const { data, failed, load } = useLoad(() => (me.is_admin ? Promise.all([api.listOrg(), api.listMembers()]) : null));
  const [org, members] = data ?? [];
  const close = () => setSheet(null);
  const pastors = (c) => members.filter((m) => m.status === 'approved' && c.farms.some((f) => f.is_pastor && f.id === m.farm_id)).map((m) => [m.name, m.pastor_title].filter(Boolean).join(' ')).join(', ');
  const people = (c) => members.filter((m) => m.status === 'approved' && c.farms.some((f) => f.id === m.farm_id)).length;

  async function run(action, done) {
    try {
      await action();
      close();
      await Promise.all([load(), loadMe()]);
      say(done);
    } catch (e) {
      say(errorText(e));
    }
  }

  async function importFile(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let content;
    try {
      content = JSON.parse(await file.text());
    } catch {
      return say('초기 자료 파일이 아니에요');
    }
    run(() => api.importData(content), '초기 자료를 넣었어요');
  }

  // 새해 목장 명단 파일을 읽어, 무엇이 달라지는지 먼저 보여준다
  async function readFarms(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const list = JSON.parse(await file.text());
      setSheet({ type: 'farms', list, count: await api.newFarms(list, true) });
    } catch (err) {
      say(err instanceof SyntaxError || err.code === 'invalid' ? '새 목장 명단 파일이 아니에요' : errorText(err));
    }
  }

  const remove = ({ item, community }) => {
    const ids = community ? [item.id] : item.farms.map((f) => f.id);
    const count = members.filter((m) => ids.includes(m.farm_id)).length;
    setSheet({ type: 'remove', item, count, name: community ? `${community.name} ${item.name}` : communityName(item) });
  };

  if (!me.is_admin) return <><BackHeader title="공동체·목장 관리" fallback="settings" /><main><Empty>관리자만 볼 수 있어요</Empty></main></>;
  return (
    <>
      <BackHeader title="공동체·목장 관리" fallback="settings">
        {tab === 'org' && org && <button className="edit" onClick={() => setSheet({ type: 'edit' })}><Icon name="plus" size={18} />추가</button>}
      </BackHeader>
      <main>
        <Segments options={[['org', '공동체·목장'], ['people', '교인 소속']]} value={tab} onChange={setTab} />
        <Wait ready={!!data} failed={failed} onRetry={load} />
        {tab === 'org' && org?.length === 0 && (
          <><Empty>아직 편성이 없어요.<br />받은 초기 자료 파일로 한 번에 넣을 수 있어요.</Empty>
            <label className="btn upload">초기 자료 불러오기<input type="file" accept=".json,application/json" onChange={importFile} /></label></>
        )}
        {tab === 'org' && org?.length > 0 && <div className="list folds">{org.map((c) => (
          <Fold key={c.id} title={communityName(c)} note={c.is_dept ? `교인 ${people(c)}명` : `목장 ${realFarms(c).length}개`} open={open === c.id} onToggle={() => setOpen(open === c.id ? null : c.id)}>
            <div className="group"><div><b>담당 교역자</b><span className="t">{pastors(c) || (c.is_dept ? '아직 없어요. 대표 관리자가 교인 관리에서 지정해요' : '아직 없어요. 가입할 때 고르거나 교인 소속에서 정해요')}</span></div></div>
            {!c.is_dept && realFarms(c).map((f) => (
              <button key={f.id} className="group" onClick={() => setSheet({ type: 'edit', item: f, community: c })}>
                <div><b>{f.name}</b><span className="t">{f.leader ? `목자 ${f.leader}` : '목자 없음'}</span></div><span className="t" style={{ flex: 'none' }}>수정</span>
              </button>
            ))}
            {c.farms.some((f) => f.is_old) && <p className="t">지난 목장. 교인이 새로 고를 수 없어요</p>}
            {c.farms.filter((f) => f.is_old).map((f) => (
              <button key={f.id} className="group" onClick={() => setSheet({ type: 'edit', item: f, community: c })}>
                <div><b>{farmName(f)}</b><span className="t">남은 교인 {members.filter((m) => m.farm_id === f.id).length}명</span></div><span className="t" style={{ flex: 'none' }}>수정</span>
              </button>
            ))}
            <div className="two">
              {!c.is_dept && <button className="btn g" onClick={() => setSheet({ type: 'edit', community: c })}><Icon name="plus" size={18} />목장 추가</button>}
              <button className="btn g" onClick={() => setSheet({ type: 'edit', item: c })}>{c.is_dept ? '부서 수정' : '공동체 수정'}</button>
            </div>
          </Fold>
        ))}</div>}
        {tab === 'org' && org?.length > 0 && <label className="btn soft upload">새 목장 명단 불러오기<input type="file" accept=".json,application/json" onChange={readFarms} /></label>}
        {tab === 'people' && <div className="list">{members?.map((m) => (
          <div className="member" key={m.id}>
            <Avatar name={m.name} photo={m.avatar} /><div><b>{m.name}</b><span className="t">{m.aff ?? '소속 없음'}</span></div>
            <button className="btn g" onClick={() => setSheet({ type: 'move', member: m })}>소속 수정</button>
          </div>
        ))}</div>}
      </main>
      {sheet?.type === 'edit' && (
        <EditSheet {...sheet} onClose={close} onRemove={() => remove(sheet)}
          onSave={(fields) => run(() => api.saveOrg({ id: sheet.item?.id, community: sheet.community?.id, ...fields }), '저장했어요')} />
      )}
      {sheet?.type === 'farms' && (
        <Confirm label="새 목장 명단" careful ok="바꾸기" note={`이어지는 목장 ${sheet.count.kept}개, 새 목장 ${sheet.count.added}개, 지난 목장이 되는 곳 ${sheet.count.old}개예요. 오늘부터 일주일 동안 교인들에게 새 목장을 고르라는 창이 떠요`}
          onClose={close} onOk={() => run(() => api.newFarms(sheet.list), '새 목장으로 바꿨어요')}>{sheet.list.year}년 목장으로 바꿀까요?</Confirm>
      )}
      {sheet?.type === 'move' && (
        <MoveSheet org={org} member={sheet.member} onClose={close} onSave={(farm) => run(() => api.moveMember(sheet.member.id, farm), '소속을 바꿨어요')} />
      )}
      {sheet?.type === 'remove' && (sheet.count ? (
        <Sheet key="blocked" label="삭제할 수 없음" onClose={close}>
          <p>소속된 교인이 {sheet.count}명 있어요<span className="t">교인들이 다른 소속으로 옮긴 뒤에 삭제할 수 있어요</span></p>
          <button className="btn g" onClick={close}>닫기</button>
        </Sheet>
      ) : (
        <Confirm key="remove" label="삭제 확인" note="이 모임의 글과 대화도 모두 사라져요" ok="삭제하기" danger onClose={close}
          onOk={() => run(() => api.deleteOrg(sheet.item.id), '삭제했어요')}>{sheet.name}, 삭제할까요?</Confirm>
      ))}
    </>
  );
}

function EditSheet({ item, community, onSave, onRemove, onClose }) {
  const [name, setName] = useState(item?.name ?? '');
  const [leader, setLeader] = useState(item?.leader ?? '');
  const wrong = useWrong(name);
  const save = (e) => {
    e.preventDefault();
    if (!name.trim()) return wrong.fail('이름을 적어주세요', 'org-name');
    onSave({ name, leader });
  };
  const kind = community ? '목장' : item?.is_dept ? '교육부서' : '공동체';
  return (
    <Sheet label={`${kind} ${item ? '수정' : '추가'}`} onClose={onClose}>
      <form onSubmit={save}>
        <p style={{ padding: 0 }}>{community && `${community.name} 공동체 · `}{kind} {item ? '수정' : '추가'}</p>
        <label htmlFor="org-name">이름</label>
        <input className="f" {...wrong.on('org-name')} maxLength={20} placeholder={community ? '예: 1목장' : '예: 남성A'} value={name} onChange={(e) => setName(e.target.value)} />
        {wrong.why('org-name')}
        {community && <><label htmlFor="org-leader">목자 (선택)</label>
          <input className="f" id="org-leader" maxLength={20} placeholder="목자 이름" value={leader} onChange={(e) => setLeader(e.target.value)} /></>}
        <button className="btn" style={{ marginTop: 20 }}>저장</button>
      </form>
      {item && <button className="btn g on" onClick={onRemove}>삭제하기</button>}
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}

function MoveSheet({ org, member, onSave, onClose }) {
  const [place, setPlace] = useState({ community: org.find((c) => c.farms.some((f) => f.id === member.farm_id))?.id ?? null, farm: member.farm_id });
  const wrong = useWrong(place);
  const save = (e) => {
    e.preventDefault();
    if (!place.farm) return place.community ? wrong.fail('목장을 골라주세요', 'farm') : wrong.fail('공동체를 골라주세요', 'community');
    onSave(place.farm);
  };
  return (
    <Sheet label="소속 수정" onClose={onClose}>
      <form onSubmit={save}>
        <p style={{ padding: 0 }}>{member.name}님의 소속</p>
        <FarmPicker org={org} value={place} onChange={setPlace} wrong={wrong} />
        <button className="btn" style={{ marginTop: 20 }}>저장</button>
      </form>
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}
