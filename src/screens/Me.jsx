import { useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { back, go } from '../lib/router.js';
import { errorText, passwordProblem } from '../lib/format.js';
import { KINDS } from '../lib/kinds.js';
import { MEDAL_KINDS } from '../../shared/medal.js';
import { STREAK_KINDS } from '../../shared/streak.js';
import { isDark, setDark } from '../lib/theme.js';
import { disablePush, enablePush, PUSH_TEXT, pushState } from '../lib/push.js';
import { COIN } from '../Items.jsx';
import { Avatar, AvatarPicker, BackHeader, ChurchLogo, Confirm, FarmPicker, Icon, Password, Segments, Sheet, SubmitBar, useApp, useLoad, useWrong } from '../ui.jsx';
import { MedalPair } from '../Medal.jsx';
import { peekOn, setPeek } from '../Peek.jsx';
import { clearFeeds, showMine } from './Feed.jsx';

const Row = ({ to, icon, children, end }) => (
  <button onClick={() => go(to)}>{icon}<span>{children}</span>{end}<Icon name="next" size={18} /></button>
);

export default function Me({ tab }) {
  const { me, loadMe, say, font, setFont, badges, refreshBadges } = useApp();
  const [asking, setAsking] = useState(null);
  const { data: counts = {} } = useLoad(api.countMine);
  const { data: streak } = useLoad(api.getStreak);
  useEffect(() => { refreshBadges(); }, []);

  return (
    <>
      <BackHeader title="내 정보" fallback={tab} />
      <main>
        <div className="card profile">
          <Avatar name={me.name} photo={me.avatar} size="m" />
          <div><b>{me.name}</b><span className="t">{me.aff ?? '공동체와 목장을 골라주세요'}</span></div>
          <button className="edit" onClick={() => go('me-edit')}>수정</button>
        </div>
        {streak && <MedalPair counts={streak.medals} mine />}
        {me.is_admin && (
          <div className="rows">
            {me.is_owner && <Row to="members" icon={<Icon name="person" size={24} />} end={badges.pending > 0 && <span className="st">승인 대기 {badges.pending}명</span>}>교인 관리</Row>}
            <Row to="org" icon={<Icon name="people" size={24} />}>공동체·목장 관리</Row>
          </div>
        )}
        <div className="rows">
          <Row to="streak" icon={<Icon name="sprout" size={24} />} end={streak && <span className="runs">{Object.keys(STREAK_KINDS).map((kind) => <b key={kind}>{MEDAL_KINDS[kind]} {streak[kind].count}일</b>)}</span>}>메달과 연속 기록</Row>
          <Row to="talent" icon={<img src={COIN} alt="" />} end={<b>{badges.talent}</b>}>내 달란트</Row>
          <Row to="shop" icon={<Icon name="shop" size={24} />}>달란트 상점</Row>
        </div>
        <h2 className="sect">내가 쓴 글</h2>
        <div className="cnt">
          {Object.entries(KINDS).map(([key, k]) => (
            <button key={key} onClick={() => { showMine(key); go(key); }}><b>{counts[key] ?? '-'}</b>{k.name}</button>
          ))}
        </div>
        <h2 className="sect">글자 크기</h2>
        <Segments options={[['normal', '보통'], ['large', '크게'], ['huge', '아주 크게']]} value={font} onChange={setFont} />
        <h2 className="sect">설정</h2>
        <div className="rows">
          <DarkSwitch />
          <PushSwitch />
          <PeekSwitch />
          <button onClick={() => setAsking('password')}><span>비밀번호 바꾸기</span><Icon name="next" size={18} /></button>
          <button onClick={() => setAsking('logout')}><span>로그아웃</span></button>
        </div>
        <ChurchLogo className="church" />
      </main>
      {asking === 'password' && <PasswordSheet onClose={() => setAsking(null)} />}
      {asking === 'logout' && (
        <Confirm label="로그아웃" note="다시 들어올 때 이메일과 비밀번호를 적어야 해요" ok="로그아웃하기"
          onOk={() => api.logout().then(loadMe, (e) => say(errorText(e)))} onClose={() => setAsking(null)}>로그아웃할까요?</Confirm>
      )}
    </>
  );
}

// 이 기기에서 어두운 화면으로 볼지
function DarkSwitch() {
  const [on, setOn] = useState(isDark);
  return (
    <button role="switch" aria-checked={on} onClick={() => { setDark(!on); setOn(!on); }}>
      <span>다크모드</span><i className="sw" />
    </button>
  );
}

// 이 기기에서 새 알림을 종 아래 말풍선으로 미리 보여줄지
function PeekSwitch() {
  const [on, setOn] = useState(peekOn);
  return (
    <button role="switch" aria-checked={on} onClick={() => { setPeek(!on); setOn(!on); }}>
      <span>알림 미리보기</span><i className="sw" />
    </button>
  );
}

// 이 기기에서 휴대폰 알림(메시지, 차량 운행)을 받을지
function PushSwitch() {
  const { say } = useApp();
  const [state, setState] = useState(pushState);
  const change = async (on) => {
    const next = on ? await enablePush() : await disablePush();
    say(PUSH_TEXT[next]);
    setState(next);
  };
  const ready = ['on', 'off'].includes(state);
  return (
    <button role="switch" aria-checked={state === 'on'} disabled={!ready} onClick={() => change(state !== 'on')}>
      <span>휴대폰 알림{!ready && <small>{PUSH_TEXT[state]}</small>}</span>{ready && <i className="sw" />}
    </button>
  );
}

function PasswordSheet({ onClose }) {
  const { say } = useApp();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const wrong = useWrong(current + next);
  async function save(e) {
    e.preventDefault();
    if (!current) return wrong.fail('지금 비밀번호를 적어주세요', 'current');
    if (passwordProblem(next)) return wrong.fail(passwordProblem(next), 'next');
    setBusy(true);
    try {
      await api.changePassword(current, next);
      onClose();
      say('비밀번호를 바꿨어요');
    } catch (err) {
      wrong.failed(err, err.code === 'bad_password' ? 'current' : undefined);
      setBusy(false);
    }
  }
  return (
    <Sheet label="비밀번호 바꾸기" onClose={onClose}>
      <form noValidate onSubmit={save}>
        <label htmlFor="current" style={{ marginTop: 0 }}>지금 비밀번호</label>
        <Password {...wrong.on('current')} autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        {wrong.why('current')}
        <label htmlFor="next">새 비밀번호</label>
        <Password {...wrong.on('next')} autoComplete="new-password" required placeholder="8자 이상" value={next} onChange={(e) => setNext(e.target.value)} />
        {wrong.why('next')}{wrong.why()}
        <button className="btn" style={{ marginTop: 20 }} disabled={busy}>{busy ? '바꾸는 중' : '바꾸기'}</button>
      </form>
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}

// 이름, 프로필 사진, 소속을 고친다
export function MeEdit() {
  const { me, loadMe, say } = useApp();
  const [name, setName] = useState(me.name);
  const [place, setPlace] = useState({ community: me.community_id, farm: me.farm_id });
  const { data: org } = useLoad(api.listOrg);
  const [busy, setBusy] = useState(false);
  const wrong = useWrong(`${name}/${place.community}/${place.farm}`);

  async function changePhoto(image) {
    try {
      await api.setAvatar(image);
      clearFeeds();
      await loadMe();
      say(image ? '프로필 사진을 바꿨어요' : '프로필 사진을 지웠어요');
    } catch (err) {
      say(errorText(err));
    }
  }

  async function save(e) {
    e.preventDefault();
    if (!name.trim()) return wrong.fail('이름을 적어주세요', 'name');
    if (org?.length > 0 && !place.farm && (place.community || !me.pastor_title)) return place.community ? wrong.fail('목장을 골라주세요', 'farm') : wrong.fail('공동체를 골라주세요', 'community');
    setBusy(true);
    try {
      await api.saveMe(name.trim(), place.farm);
      clearFeeds();
      await loadMe();
      say('저장했어요');
      back('me');
    } catch (err) {
      wrong.failed(err);
      setBusy(false);
    }
  }

  return (
    <>
      <BackHeader title="내 정보 수정" fallback="me" />
      <main>
        <form className="me" id="me" onSubmit={save}>
          <AvatarPicker name={me.name} photo={me.avatar} onPick={changePhoto} />
          {me.avatar && <button type="button" className="off" onClick={() => changePhoto(null)}>사진 지우기</button>}
          <div><label htmlFor="name">이름</label><input className="f" {...wrong.on('name')} maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />{wrong.why('name')}
            {org?.length > 0 && <FarmPicker org={org} value={place} onChange={setPlace} wrong={wrong} />}</div>
        </form>
      </main>
      <SubmitBar form="me" disabled={busy} note={wrong.why()}>{busy ? '저장하는 중' : '저장'}</SubmitBar>
    </>
  );
}
