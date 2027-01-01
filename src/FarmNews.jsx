import { useState } from 'react';
import * as api from './lib/api.js';
import { clearFeeds } from './screens/Feed.jsx';
import { FarmPicker, Sheet, useApp, useLoad, useWrong, Wait } from './ui.jsx';

// 새해 목장을 고르라는 창. 관리자가 새 명단을 넣은 뒤 일주일 동안, 아직 고르지 않은 교인에게 뜬다 (News.jsx)
export default function FarmNews({ onClose, onHide }) {
  const { badges, me } = useApp();
  const [year] = useState(badges.farm_news);
  const [picking, setPicking] = useState(false);
  if (picking) return <Pick key="pick" year={year} onClose={onClose} />;
  return (
    <Sheet key="ask" label={`${year}년 새로운 목장으로 변경하기`} onClose={onClose}>
      <p className="opening" data-safe tabIndex={-1}>{year}년 새로운 목장으로 변경하기<span className="t">새해 목장이 나왔어요. 내 목장을 골라주세요{me.aff && <><br />지금 소속: {me.aff}</>}</span></p>
      <button className="btn" onClick={() => setPicking(true)}>목장 변경하기</button>
      <div className="pair wide"><button className="btn g" onClick={onHide}>오늘 하루 보지 않기</button><button className="btn g" onClick={onClose}>취소</button></div>
    </Sheet>
  );
}

function Pick({ year, onClose }) {
  const { me, loadMe, refreshBadges, say } = useApp();
  const [place, setPlace] = useState({ community: me.community_id, farm: me.farm_id });
  const { data: org, failed, load } = useLoad(api.listOrg);
  const [busy, setBusy] = useState(false);
  const wrong = useWrong(`${place.community}/${place.farm}`);
  // 지금 목장이 새 명단에 없으면 고르지 않은 것으로 본다
  const old = org?.some((c) => c.farms.some((f) => f.is_old && f.id === place.farm));

  async function save(e) {
    e.preventDefault();
    if (!place.farm || old) return place.community ? wrong.fail('목장을 골라주세요', 'farm') : wrong.fail('공동체를 골라주세요', 'community');
    setBusy(true);
    try {
      await api.chooseFarm(place.farm);
      clearFeeds();
      await Promise.all([loadMe(), refreshBadges()]);
      say('새 목장을 저장했어요');
      onClose();
    } catch (err) {
      wrong.failed(err);
      setBusy(false);
    }
  }

  return (
    <Sheet label={`${year}년 목장 고르기`} onClose={onClose}>
      <form onSubmit={save}>
        <p className="opening" data-safe tabIndex={-1} style={{ padding: 0 }}>{year}년 목장 고르기</p>
        <Wait ready={!!org} failed={failed} onRetry={load} />
        {org && <FarmPicker org={org} value={old ? { ...place, farm: null } : place} onChange={setPlace} wrong={wrong} />}
        {wrong.why()}
        <button className="btn" style={{ marginTop: 20 }} disabled={busy || !org}>{busy ? '저장하는 중' : '저장'}</button>
      </form>
      <button className="btn g" onClick={onClose}>취소</button>
    </Sheet>
  );
}
