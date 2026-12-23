import { useState } from 'react';
import * as api from '../lib/api.js';
import { errorText } from '../lib/format.js';
import appLogo from '../assets/app-logo.webp';
import icon from '../assets/icon.webp';
import { ChurchLogo, FarmPicker, useApp, useLoad } from '../ui.jsx';

const Brand = () => (
  <>
    <img className="icon" src={icon} alt="" />
    <img className="name" src={appLogo} alt="사랑이톡" />
  </>
);

export default function Auth() {
  const { loadMe } = useApp();
  const [joining, setJoining] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [place, setPlace] = useState({ community: null, farm: null });
  const { data: org, load: loadOrg } = useLoad(api.listOrg);

  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = form.get('email').trim();
    const password = form.get('password');
    const name = form.get('name')?.trim();
    if (joining && !name) return setError('이름을 입력해주세요.');
    if (joining && !org) { loadOrg(); return setError('잠시 후 다시 눌러주세요.'); }
    if (joining && org.length > 0 && !place.farm) return setError('공동체와 목장을 골라주세요.');
    setBusy(true);
    setError('');
    try {
      await (joining ? api.signup({ email, password, name, farm: place.farm }) : api.login({ email, password }));
      if (await loadMe() === undefined) setError('연결이 원활하지 않아요. 다시 눌러주세요.');
    } catch (failed) {
      setError(errorText(failed));
    }
    setBusy(false);
  }

  return (
    <main className="login">
      <form className="auth" noValidate onSubmit={submit}>
        <Brand />
        <h1>묵상과 감사, 나눔을 함께해요</h1>
        {joining && <p className="lead">가입하면 관리자가 확인한 뒤 승인해요.</p>}
        {joining && <><label htmlFor="name">이름</label><input className="f" id="name" name="name" autoComplete="name" maxLength={20} required placeholder="교회에서 쓰는 이름" />
          {org?.length > 0 && <FarmPicker org={org} value={place} onChange={setPlace} />}</>}
        <label htmlFor="email">이메일</label>
        <input className="f" id="email" name="email" type="email" autoComplete="email" required placeholder="example@email.com" />
        <label htmlFor="password">비밀번호</label>
        <input className="f" id="password" name="password" type="password" minLength={joining ? 8 : undefined} required
          autoComplete={joining ? 'new-password' : 'current-password'} placeholder={joining ? '8자 이상' : ''} />
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? '잠시만요' : joining ? '가입하기' : '로그인'}</button>
        <button type="button" className="link" onClick={() => { setJoining(!joining); setError(''); }}>
          {joining ? '이미 가입했어요. 로그인하기' : '처음이신가요? 가입하기'}
        </button>
        {!joining && <p className="note" style={{ paddingTop: 0 }}>비밀번호를 잊었다면 교회 관리자에게 알려주세요</p>}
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
          {blocked ? '교회 관리자에게 문의해주세요.' : <>{me.name}님, 가입해주셔서 감사합니다.<br />{me.aff && <>{me.aff} 소속으로 신청했어요.<br /></>}관리자가 확인하면 바로 이용할 수 있어요.</>}
        </p>
        {!blocked && <button className="btn" onClick={loadMe}>승인되었는지 확인</button>}
        <button className="link" onClick={() => api.logout().then(loadMe)}>로그아웃</button>
      </div>
    </main>
  );
}
