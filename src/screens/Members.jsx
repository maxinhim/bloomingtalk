import { useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { errorText, when } from '../lib/format.js';
import { Avatar, BackHeader, Confirm, Empty, Icon, Sheet, To, useApp, useLoad, useWrong, Wait } from '../ui.jsx';

// 대표 관리자만 쓴다
export default function Members() {
  const { me, say, loadMe } = useApp();
  const [members, setMembers] = useState(null);
  const [org, setOrg] = useState([]);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(null);

  const load = async () => {
    try {
      const [people, groups] = await Promise.all([api.listMembers(), api.listOrg()]);
      setMembers(people);
      setOrg(groups);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => { if (me.is_owner) load(); }, [me.is_owner]);

  async function reset(member) {
    try {
      const { password } = await api.resetPassword(member.id);
      setAsking({ member, step: 'password', password });
    } catch (e) {
      setAsking(null);
      say(errorText(e));
    }
  }

  async function change(member, status) {
    setAsking(null);
    try {
      await api.setMemberStatus(member.id, status);
      await load();
      say(status === 'approved' ? `${member.name}님을 승인했어요` : `${member.name}님을 차단했어요`);
    } catch (e) {
      say(errorText(e));
    }
  }

  async function remove(member) {
    setAsking(null);
    try {
      await api.deleteMember(member.id);
      await load();
      say(`${member.name}님의 아이디를 삭제했어요`);
    } catch (e) {
      say(errorText(e));
    }
  }

  async function appoint(member, on) {
    setAsking(null);
    try {
      await api.setAdmin(member.id, on);
      await load();
      say(on ? `${member.name}님을 관리자로 지정했어요` : `${member.name}님의 관리자 권한을 뺐어요`);
    } catch (e) {
      say(errorText(e));
    }
  }

  async function setPastor(member, title, dept) {
    setAsking(null);
    try {
      await api.setPastor(member.id, title, dept);
      await Promise.all([load(), member.id === me.id && loadMe()]);
      say(title ? `${member.name}님을 교역자로 지정했어요` : `${member.name}님을 교역자에서 해제했어요`);
    } catch (e) {
      say(errorText(e));
    }
  }

  const group = (title, status, action) => {
    const list = members.filter((m) => m.status === status);
    return list.length > 0 && (
      <section>
        <h2 className="sect">{title} {list.length}명</h2>
        <div className="list">{list.map((m) => (
          <div className="member" key={m.id}>
            <Avatar name={m.name} photo={m.avatar} size="s" of={m.status === 'approved' && m.id} />
            <div>{m.status === 'approved' ? <To id={m.id} className="nm"><b>{m.name}</b></To> : <b>{m.name}</b>}{m.is_admin && <span className="st role">{m.is_owner ? '대표 관리자' : '관리자'}</span>}<span className="t">{[m.aff, !m.is_admin && `${when(m.created_at)} 가입`].filter(Boolean).join(' · ')}</span></div>
            {action(m)}
          </div>
        ))}</div>
      </section>
    );
  };
  const block = (m) => <button className="btn g" onClick={() => setAsking({ member: m, step: 'block' })}>차단</button>;
  const drop = (m) => <button className="btn g" onClick={() => setAsking({ member: m, step: 'delete' })}>삭제</button>;
  const manage = (m) => <button className="btn g" onClick={() => setAsking({ member: m, step: 'menu' })}>관리</button>;
  const approve = (m) => <button className="btn" onClick={() => change(m, 'approved')}>승인</button>;

  return (
    <>
      <BackHeader title="교인 관리" fallback="settings" />
      <main>
        {!me.is_owner && <Empty>대표 관리자만 볼 수 있어요</Empty>}
        {me.is_owner && <Wait ready={members} failed={failed} onRetry={load} />}
        {members && (
          <>
            <JoinCode />
            {group('승인 대기', 'pending', (m) => <>{block(m)}{approve(m)}</>)}
            {group('교인', 'approved', manage)}
            {group('차단됨', 'blocked', (m) => <>{drop(m)}{approve(m)}</>)}
          </>
        )}
      </main>
      {asking?.step === 'menu' && (
        <Sheet key="menu" label="교인 관리" onClose={() => setAsking(null)}>
          <p>{asking.member.name}님</p>
          <button className="btn g" onClick={() => setAsking({ ...asking, step: 'pastor' })}>{isPastor(org, asking.member) ? '교역자 명칭·부서 바꾸기' : '교역자로 지정하기'}</button>
          {!asking.member.is_owner && <button className="btn g" onClick={() => setAsking({ ...asking, step: 'admin' })}>{asking.member.is_admin ? '관리자 해제하기' : '관리자로 지정하기'}</button>}
          {!asking.member.is_owner && <button className="btn g" onClick={() => setAsking({ ...asking, step: 'reset' })}>비밀번호 새로 만들기</button>}
          {!asking.member.is_admin && <button className="btn g on" onClick={() => setAsking({ ...asking, step: 'block' })}>차단하기</button>}
          {!asking.member.is_admin && <button className="btn g on" onClick={() => setAsking({ ...asking, step: 'delete' })}>아이디 삭제하기</button>}
          <button className="btn g" onClick={() => setAsking(null)}>닫기</button>
        </Sheet>
      )}
      {asking?.step === 'pastor' && (
        <PastorSheet key="pastor" org={org} member={asking.member} onClose={() => setAsking(null)} onSave={(title, dept) => setPastor(asking.member, title, dept)} />
      )}
      {asking?.step === 'admin' && (
        <Confirm label="관리자 지정" ok={asking.member.is_admin ? '해제하기' : '지정하기'} onOk={() => appoint(asking.member, !asking.member.is_admin)} onClose={() => setAsking(null)}
          note={asking.member.is_admin ? '교인으로는 그대로 쓸 수 있어요' : '광고와 설교 올리기, 차량 운행, 공동체·목장 관리를 할 수 있어요'}>
          {asking.member.name}님{asking.member.is_admin ? '의 관리자 권한을 뺄까요?' : '을 관리자로 지정할까요?'}
        </Confirm>
      )}
      {asking?.step === 'reset' && (
        <Confirm label="비밀번호 새로 만들기" note="지금 비밀번호는 쓸 수 없게 되고, 모든 기기에서 로그아웃돼요" ok="새로 만들기" onOk={() => reset(asking.member)} onClose={() => setAsking(null)}>{asking.member.name}님의 비밀번호를 새로 만들까요?</Confirm>
      )}
      {asking?.step === 'password' && (
        <Sheet key="password" label="새 비밀번호" onClose={() => setAsking(null)}>
          <p>새 비밀번호를 {asking.member.name}님에게 알려주세요<span className="t">이 창을 닫으면 다시 볼 수 없어요. 로그인한 뒤 설정에서 바꿀 수 있어요.</span></p>
          <div className="secret">{asking.password}</div>
          <button className="btn" onClick={() => setAsking(null)}>확인</button>
        </Sheet>
      )}
      {asking?.step === 'delete' && (
        <Confirm label="아이디 삭제 확인" note="글과 댓글, 채팅도 모두 지워지고 되돌릴 수 없어요" ok="삭제하기" danger onOk={() => remove(asking.member)} onClose={() => setAsking(null)}>{asking.member.name}님의 아이디를 삭제할까요?</Confirm>
      )}
      {asking?.step === 'block' && (
        <Confirm label="차단 확인" note="나중에 다시 승인할 수 있어요" ok="차단하기" danger onOk={() => change(asking.member, 'blocked')} onClose={() => setAsking(null)}>{asking.member.name}님이 앱을 쓰지 못하게 할까요?</Confirm>
      )}
    </>
  );
}

// 가입할 때 코드를 받을지와 그 코드를 정한다
function JoinCode() {
  const { say } = useApp();
  const { data, load } = useLoad(api.getJoinCode);
  // 코드를 적는 창. 저장하면서 켤지를 담는다
  const [editing, setEditing] = useState(null);
  if (!data) return null;

  async function save(code, on) {
    try {
      await api.saveJoinCode(code, on);
      await load();
      setEditing(null);
      say(on ? '이제 코드를 아는 사람만 가입해요' : data.is_on ? '이제 코드 없이 가입해요' : '가입 코드를 저장했어요');
    } catch (e) {
      say(errorText(e));
    }
  }

  return (
    <>
      <div className="rows">
        <button role="switch" aria-checked={data.is_on} onClick={() => (data.is_on || data.code ? save(data.code, !data.is_on) : setEditing({ on: true }))}>
          <span>가입할 때 코드 받기<small>{data.is_on ? '코드를 아는 사람만 가입할 수 있어요' : '지금은 누구나 코드 없이 바로 가입해요'}</small></span><i className="sw" />
        </button>
        <button onClick={() => setEditing({ on: data.is_on })}><span>가입 코드</span><b>{data.code || '정하기'}</b><Icon name="next" size={18} /></button>
      </div>
      {editing && (
        <Sheet label="가입 코드" onClose={() => setEditing(null)}>
          <form onSubmit={(e) => { e.preventDefault(); save(new FormData(e.currentTarget).get('code').trim(), editing.on); }}>
            <label htmlFor="join-code" style={{ marginTop: 0 }}>가입 코드</label>
            <input className="f" id="join-code" name="code" autoComplete="off" autoCapitalize="none" minLength={4} maxLength={20} required placeholder="4~20자" defaultValue={data.code} />
            <button className="btn" style={{ marginTop: 20 }}>저장</button>
          </form>
          <button className="btn g" onClick={() => setEditing(null)}>닫기</button>
        </Sheet>
      )}
    </>
  );
}

const homeOf = (org, member) => org.find((c) => c.farms.some((f) => f.id === member.farm_id));
const isPastor = (org, member) => !!member.pastor_title || !!homeOf(org, member)?.farms.some((f) => f.is_pastor && f.id === member.farm_id);

// 교역자의 명칭과 맡은 교육부서를 정한다. 부서를 맡지 않아도 된다
function PastorSheet({ org, member, onSave, onClose }) {
  const home = homeOf(org, member);
  const [title, setTitle] = useState(member.pastor_title);
  // 교육부서 번호, 'keep'(지금 소속 그대로), 'none'(소속 없음)
  const [place, setPlace] = useState(home?.is_dept ? String(home.id) : home ? 'keep' : 'none');
  const wrong = useWrong(title);
  const save = (e) => {
    e.preventDefault();
    if (!title.trim()) return wrong.fail('명칭을 적어주세요', 'pastor-title');
    onSave(title.trim(), place === 'keep' ? undefined : place === 'none' ? null : Number(place));
  };
  return (
    <Sheet label="교역자 지정" onClose={onClose}>
      <form onSubmit={save}>
        <p style={{ padding: 0 }}>{member.name}님 교역자 지정</p>
        <label htmlFor="pastor-title">명칭</label>
        <input className="f" {...wrong.on('pastor-title')} maxLength={20} placeholder="예: 전도사, 행정목사" value={title} onChange={(e) => setTitle(e.target.value)} />
        {wrong.why('pastor-title')}
        <label htmlFor="pastor-place">맡은 교육부서</label>
        <select className="f" id="pastor-place" value={place} onChange={(e) => setPlace(e.target.value)}>
          {org.filter((c) => c.is_dept).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          {home && !home.is_dept && <option value="keep">맡은 부서 없음 (지금 소속 그대로)</option>}
          <option value="none">맡은 부서 없음 (소속 없이 교역자만)</option>
        </select>
        <button className="btn" style={{ marginTop: 20 }}>저장</button>
      </form>
      {isPastor(org, member) && <button className="btn g on" onClick={() => onSave('')}>교역자 해제하기</button>}
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}
