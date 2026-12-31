// 달란트 상점: 지금의 내 숲을 보여주고, 달란트를 쓰는 곳인 말씀의숲으로 보낸다. 물건은 숲 안에서 고르고 산다
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import paintPic from '../assets/forest/paint.webp';
import wearPic from '../assets/forest/wear.webp';
import { BackHeader, COIN, Empty, Icon, useApp, useLoad, Wait } from '../ui.jsx';
import { ForestView, forestSaved } from './Forest.jsx';

// 카드 어디를 눌러도 to로 간다. children은 어디로 가는지 알려주는 글자다
export const Wallet = ({ label, talent, to, children }) => (
  <button className="wallet" onClick={() => go(to)}><img src={COIN} alt="" /><span><span className="t">{label}</span><b>{talent}</b></span><em>{children}</em></button>
);

const PLACES = [['deco', paintPic, '숲 꾸미기', '소품, 길, 하늘'], ['look', wearPic, '내 모습 꾸미기', '옷, 모자, 신발']];

export default function Shop({ tab }) {
  const { badges, refreshBadges } = useApp();
  const { data, failed, load } = useLoad(async () => {
    await forestSaved();
    const [door] = await Promise.all([api.forestDoor(), refreshBadges()]);
    return { door };
  });
  return (
    <>
      <BackHeader title="달란트 상점" fallback={tab} />
      <main>
        <Wallet label="내 달란트" talent={badges.talent} to="talent">모으는 방법</Wallet>
        <Wait ready={!!data} failed={failed} onRetry={load} />
        {data && !data.door && <Empty art="share">새 상점을 준비하고 있어요.<br />모은 달란트는 그대로 있어요.</Empty>}
        {data?.door && (
          <>
            <div className="myforest">
              <ForestView />
              <button onClick={() => go('forest')}>내 말씀의숲 들어가기<Icon name="next" size={18} /></button>
            </div>
            <div className="spend">
              {PLACES.map(([open, pic, name, note]) => (
                <button key={open} onClick={() => go(`forest-${open}`)}><img src={pic} alt="" /><b>{name}</b><span className="t">{note}</span></button>
              ))}
            </div>
          </>
        )}
      </main>
    </>
  );
}
