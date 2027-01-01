// 내 달란트함: 가진 달란트와 지금의 내 숲, 달란트를 얻고 쓴 내역. 달란트는 말씀의숲 안에서 쓴다
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { BackHeader, COIN, Icon, useApp, useLoad, Wait } from '../ui.jsx';
import { ForestView, forestSaved } from './Forest.jsx';
import TalentLog from './TalentLog.jsx';

// 카드 어디를 눌러도 to로 간다. children은 어디로 가는지 알려주는 글자다
const Wallet = ({ label, talent, to, children }) => (
  <button className="wallet" onClick={() => go(to)}><img src={COIN} alt="" /><span><span className="t">{label}</span><b>{talent}</b></span><em>{children}</em></button>
);

export default function Shop({ tab }) {
  const { badges, refreshBadges } = useApp();
  const { data, failed, load } = useLoad(async () => {
    await forestSaved();
    const [door, box] = await Promise.all([api.forestDoor(), api.openTalentBox()]);
    await refreshBadges(); // 달란트함을 연 뒤에 받아야 새 달란트 표시가 사라진다
    return { door, box };
  });
  return (
    <>
      <BackHeader title="내 달란트함" fallback={tab} />
      <main>
        <Wallet label="내 달란트" talent={badges.talent} to="talent">모으는 방법</Wallet>
        <Wait ready={!!data} failed={failed} onRetry={load} />
        {data?.door && (
          <div className="myforest">
            <ForestView />
            <button onClick={() => go('forest')}>내 말씀의숲 들어가기<Icon name="next" size={18} /></button>
          </div>
        )}
        {data && <TalentLog first={data.box.log} seen={data.box.seen} />}
      </main>
    </>
  );
}
