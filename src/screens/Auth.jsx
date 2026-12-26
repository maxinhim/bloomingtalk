import { useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { emailProblem, passwordProblem } from '../lib/format.js';
import mark from '../assets/mark.webp';
import { AvatarPicker, ChurchLogo, FarmPicker, Password, useApp, useLoad, useWrong } from '../ui.jsx';

const Brand = () => <img className="mark" src={mark} alt="사톡" />;

// 안내 풍선. 꼬리가 바로 아래 칸을 가리킨다
const Tip = ({ id, className = '', children }) => <p id={id} className={`tip ${className}`}>{children}</p>;

export default function Auth() {
  const { loadMe, say } = useApp();
  const [joining, setJoining] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrong = useWrong(joining);
  const view = useRef(null);
  const [avatar, setAvatar] = useState(null);
  const [place, setPlace] = useState({ community: null, farm: null });
  const { data: org, load: loadOrg } = useLoad(api.listOrg);
  const { data: info, load: loadInfo } = useLoad(api.joinInfo);

  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = form.get('email').trim();
    const password = form.get('password');
    const name = form.get('name')?.trim();
    const code = form.get('code')?.trim();
    if (joining && !name) return wrong.fail('이름을 적어주세요', 'name');
    if (joining && !(org && info)) { loadOrg(); loadInfo(); return wrong.fail('공동체 목록을 아직 불러오지 못했어요. 잠시 후 다시 눌러주세요.'); }
    if (joining && org.length > 0 && !place.farm) return org.some((c) => c.id === place.community) ? wrong.fail('목장을 골라주세요', 'farm') : wrong.fail('공동체를 골라주세요', 'community');
    if (joining && info.code && !code) return wrong.fail('가입 코드를 적어주세요', 'code');
    if (emailProblem(email)) return wrong.fail(emailProblem(email), 'email');
    if (joining ? passwordProblem(password) : !password) return wrong.fail(passwordProblem(password), 'password');
    if (joining && password !== form.get('again')) return wrong.fail(form.get('again') ? '비밀번호가 서로 달라요' : '비밀번호를 한 번 더 적어주세요', 'again');
    setBusy(true);
    wrong.clear();
    try {
      await (joining ? api.signup({ email, password, name, farm: place.farm, avatar, code }) : api.login({ email, password }));
      const entered = await loadMe();
      if (entered === undefined) wrong.failed();
      else if (joining && entered) say(`${name}님, 반가워요. 가입했어요.`);
    } catch (failed) {
      wrong.failed(failed, { bad_code: 'code', bad_email: 'email', email_exists: 'email', weak_password: 'password', farm_required: 'community' }[failed.code]);
      // 화면을 열어 둔 사이 코드를 켰으면 입력 칸이 나오게 한다
      if (failed.code === 'bad_code') loadInfo();
    }
    setBusy(false);
  }

  return (
    <main className="login" ref={view}>
      <form className="auth" noValidate onSubmit={submit} onChange={wrong.clear}>
        <Brand />
        <h1>묵상과 감사, 나눔을 함께해요</h1>
        {joining && (
          <>
            <Tip className="up">프로필 사진을 설정할 수 있어요</Tip>
            <AvatarPicker photo={avatar} onPick={setAvatar} />
            <label htmlFor="name">이름</label>
            <Tip id="tip-name">반드시 <b>실명</b>으로 입력해주세요</Tip>
            <input className="f" aria-describedby="tip-name" {...wrong.on('name')} name="name" autoComplete="name" maxLength={20} required placeholder="실명" />
            {wrong.why('name')}
            {org?.length > 0 && (
              <>
                <Tip className="gap">반드시 <b>실제 소속</b>을 골라주세요</Tip>
                <FarmPicker org={org} value={place} onChange={setPlace} wrong={wrong} />
              </>
            )}
            <p className="warn">실명과 실제 소속대로 설정하지 않으면 아이디가 임의로 삭제될 수 있어요</p>
          </>
        )}
        {joining && info?.code && (
          <>
            <label htmlFor="code">가입 코드</label>
            <input className="f" {...wrong.on('code')} name="code" autoComplete="off" autoCapitalize="none" maxLength={20} required placeholder="교회에서 알려준 코드" />
            {wrong.why('code')}
          </>
        )}
        <label htmlFor="email">이메일</label>
        <input className="f" {...wrong.on('email')} name="email" type="email" autoComplete="email" required placeholder="example@email.com" />
        {wrong.why('email')}
        <label htmlFor="password">비밀번호</label>
        <Password {...wrong.on('password')} name="password" required
          autoComplete={joining ? 'new-password' : 'current-password'} placeholder={joining ? '8자 이상' : ''} />
        {wrong.why('password')}
        {joining && (
          <>
            <label htmlFor="again">비밀번호 확인</label>
            <Password {...wrong.on('again')} name="again" label="비밀번호 확인" required autoComplete="new-password" placeholder="한 번 더 적어주세요" />
            {wrong.why('again')}
          </>
        )}
        {wrong.why()}
        <button className="btn" disabled={busy}>{busy ? '잠시만요' : joining ? '가입하기' : '로그인'}</button>
        <button type="button" className="btn g" onClick={() => { setJoining(!joining); view.current.scrollTop = 0; }}>
          {joining ? '이미 가입했어요. 로그인하기' : '처음이신가요? 가입하기'}
        </button>
        {!joining && <p className="note" style={{ paddingTop: 16 }}>비밀번호를 잊었다면 교회 관리자에게 알려주세요</p>}
        {!joining && <ChurchLogo className="church" />}
      </form>
    </main>
  );
}

export function Waiting() {
  const { me, loadMe } = useApp();
  const blocked = me.status === 'blocked';
  return (
    <main className="login">
      <div className="auth">
        <Brand />
        <h1>{blocked ? '이용할 수 없는 계정이에요' : '승인을 기다리고 있어요'}</h1>
        <p className="lead">
          {blocked ? '교회 관리자에게 문의해주세요' : <>{me.name}님, 가입해주셔서 감사합니다.<br />{me.aff && <>{me.aff} 소속으로 신청했어요.<br /></>}관리자가 확인하면 바로 이용할 수 있어요.</>}
        </p>
        {!blocked && <button className="btn" onClick={loadMe}>승인되었는지 확인</button>}
        <button className="link" onClick={() => api.logout().then(loadMe)}>로그아웃</button>
      </div>
    </main>
  );
}
