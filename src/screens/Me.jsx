import { useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { errorText } from '../lib/format.js';
import { KINDS } from '../lib/kinds.js';
import { disablePush, enablePush, PUSH_TEXT, pushState } from '../lib/push.js';
import giftImage from '../assets/gift.webp';
import { COIN } from '../Items.jsx';
import { AvatarPicker, BackHeader, ChurchLogo, FarmPicker, Icon, Segments, Sheet, useApp, useLoad } from '../ui.jsx';
import { clearFeeds, showMine } from './Feed.jsx';

export default function Me({ tab }) {
  const { me, loadMe, say, font, setFont, badges, refreshBadges } = useApp();
  const [name, setName] = useState(me.name);
  const [place, setPlace] = useState({ community: me.community_id, farm: me.farm_id });
  const [asking, setAsking] = useState(false);
  const { data: counts = {} } = useLoad(api.countMine);
  const { data: org } = useLoad(api.listOrg);
  useEffect(() => { refreshBadges(); }, []);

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
    if (!name.trim()) return say('이름을 입력해주세요');
    if (org?.length > 0 && !place.farm) return say('공동체와 목장을 골라주세요');
    try {
      await api.saveMe(name.trim(), place.farm);
      clearFeeds();
      await loadMe();
      say('저장했어요');
    } catch (err) {
      say(errorText(err));
    }
  }

  return (
    <>
      <BackHeader title="내 정보" fallback={tab} />
      <main>
        <form className="me" onSubmit={save}>
          <AvatarPicker name={me.name} photo={me.avatar} onPick={changePhoto} />
          {me.avatar && <button type="button" className="off" onClick={() => changePhoto(null)}>사진 지우기</button>}
          <div className="nm"><input className="f" aria-label="이름" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} /></div>
          {org?.length > 0 && <div className="orgp"><FarmPicker org={org} value={place} onChange={setPlace} /></div>}
          <button className="btn">저장</button>
        </form>
        <div className="cnt">
          {Object.entries(KINDS).map(([key, k]) => (
            <button key={key} onClick={() => { showMine(key); go(key); }}><b>{counts[key] ?? '-'}</b>{k.name}</button>
          ))}
        </div>
        <div className="rows">
          <button onClick={() => go('talent')}><img src={COIN} alt="" /><span>내 달란트</span><b>{badges.talent}</b></button>
          <button onClick={() => go('shop')}><img src={giftImage} alt="" /><span>달란트 상점</span></button>
        </div>
        {me.is_admin && (
          <>
            <p className="lab">관리자</p>
            <div className="rows" style={{ marginTop: 0 }}>
              {me.is_owner && <button onClick={() => go('members')}><Icon name="people" size={26} /><span>교인 관리</span>{badges.pending > 0 && <span className="st" style={{ flex: 'none' }}>승인 대기 {badges.pending}명</span>}</button>}
              <button onClick={() => go('org')}><Icon name="people" size={26} /><span>공동체·목장 관리</span></button>
            </div>
          </>
        )}
        <p className="lab">글자 크기</p>
        <Segments options={[['normal', '보통'], ['large', '크게'], ['huge', '아주 크게']]} value={font} onChange={setFont} />
        <PushSwitch />
        <ChurchLogo className="church" />
        <button className="link" onClick={() => setAsking(true)}>비밀번호 바꾸기</button>
        <button className="link" style={{ marginTop: 0 }} onClick={() => api.logout().then(loadMe, (e) => say(errorText(e)))}>로그아웃</button>
      </main>
      {asking && <PasswordSheet onClose={() => setAsking(false)} />}
    </>
  );
}

// 이 기기에서 새 메시지 알림을 받을지
function PushSwitch() {
  const { say } = useApp();
  const [state, setState] = useState(pushState);
  const change = async (on) => {
    const next = on ? await enablePush() : await disablePush();
    say(PUSH_TEXT[next]);
    setState(next);
  };
  return (
    <>
      <p className="lab">새 메시지 알림 (이 기기)</p>
      {['on', 'off'].includes(state) ? <Segments options={[[true, '받기'], [false, '끄기']]} value={state === 'on'} onChange={change} /> : <p className="t">{PUSH_TEXT[state]}</p>}
    </>
  );
}

function PasswordSheet({ onClose }) {
  const { say } = useApp();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  async function save(e) {
    e.preventDefault();
    try {
      await api.changePassword(current, next);
      onClose();
      say('비밀번호를 바꿨어요');
    } catch (err) {
      say(errorText(err));
    }
  }
  return (
    <Sheet label="비밀번호 바꾸기" onClose={onClose}>
      <form onSubmit={save}>
        <label htmlFor="current" style={{ marginTop: 0 }}>지금 비밀번호</label>
        <input className="f" id="current" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        <label htmlFor="next">새 비밀번호</label>
        <input className="f" id="next" type="password" autoComplete="new-password" minLength={8} required placeholder="8자 이상" value={next} onChange={(e) => setNext(e.target.value)} />
        <button className="btn" style={{ marginTop: 20 }}>바꾸기</button>
      </form>
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}
