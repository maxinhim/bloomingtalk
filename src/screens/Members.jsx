import { useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { errorText, when } from '../lib/format.js';
import { Avatar, BackHeader, Empty, Failed, Sheet, useApp } from '../ui.jsx';

export default function Members() {
  const { me, say } = useApp();
  const [members, setMembers] = useState(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(null);

  const load = async () => {
    setFailed(false);
    try {
      setMembers(await api.listMembers());
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => { if (me.is_admin) load(); }, [me.is_admin]);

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

  const group = (title, status, action) => {
    const list = members.filter((m) => m.status === status);
    return list.length > 0 && (
      <section>
        <p className="lab">{title} {list.length}</p>
        {list.map((m) => (
          <div className="member" key={m.id}>
            <Avatar name={m.name} size="s" />
            <div><b>{m.name}</b><span className="t">{[m.aff, m.is_admin ? '관리자' : `${when(m.created_at)} 가입`].filter(Boolean).join(' · ')}</span></div>
            {action(m)}
          </div>
        ))}
      </section>
    );
  };
  const block = (m) => <button className="btn g" onClick={() => setAsking({ member: m, step: 'block' })}>차단</button>;
  const manage = (m) => <button className="btn g" onClick={() => setAsking({ member: m, step: 'menu' })}>관리</button>;
  const approve = (m) => <button className="btn" onClick={() => change(m, 'approved')}>승인</button>;

  return (
    <>
      <BackHeader title="교인 관리" fallback="me" />
      <main>
        {!me.is_admin && <Empty>관리자만 볼 수 있어요.</Empty>}
        {failed && !members && <Failed onRetry={load} />}
        {members && (
          <>
            {group('승인 대기', 'pending', (m) => <>{block(m)}{approve(m)}</>)}
            {group('교인', 'approved', (m) => !m.is_admin && manage(m))}
            {group('차단됨', 'blocked', approve)}
          </>
        )}
      </main>
      {asking?.step === 'menu' && (
        <Sheet key="menu" label="교인 관리" onClose={() => setAsking(null)}>
          <p>{asking.member.name}님</p>
          <button className="btn g" onClick={() => setAsking({ ...asking, step: 'reset' })}>비밀번호 새로 만들기</button>
          <button className="btn g on" onClick={() => setAsking({ ...asking, step: 'block' })}>차단하기</button>
          <button className="btn g" onClick={() => setAsking(null)}>닫기</button>
        </Sheet>
      )}
      {asking?.step === 'reset' && (
        <Sheet key="reset" label="비밀번호 새로 만들기" onClose={() => setAsking(null)}>
          <p>{asking.member.name}님의 비밀번호를 새로 만들까요?<span className="t">지금 비밀번호는 쓸 수 없게 되고, 모든 기기에서 로그아웃돼요</span></p>
          <button className="btn g" onClick={() => setAsking(null)}>취소</button>
          <button className="btn" onClick={() => reset(asking.member)}>새로 만들기</button>
        </Sheet>
      )}
      {asking?.step === 'password' && (
        <Sheet key="password" label="새 비밀번호" onClose={() => setAsking(null)}>
          <p>새 비밀번호를 {asking.member.name}님에게 알려주세요<span className="t">이 창을 닫으면 다시 볼 수 없어요. 로그인한 뒤 내 정보에서 바꿀 수 있어요.</span></p>
          <div className="secret">{asking.password}</div>
          <button className="btn" onClick={() => setAsking(null)}>확인</button>
        </Sheet>
      )}
      {asking?.step === 'block' && (
        <Sheet key="block" label="차단 확인" onClose={() => setAsking(null)}>
          <p>{asking.member.name}님이 앱을 쓰지 못하게 할까요?</p>
          <button className="btn g" onClick={() => setAsking(null)}>취소</button>
          <button className="btn" onClick={() => change(asking.member, 'blocked')}>차단</button>
        </Sheet>
      )}
    </>
  );
}
