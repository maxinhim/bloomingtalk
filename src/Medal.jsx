// 연속 기록으로 받은 메달을 그리는 조각들. 받은 메달은 기록이 끊겨도 남으므로 가장 길었던 날수(best)로 정한다
import { MEDALS, topMedal } from '../shared/streak.js';
import { art } from './Items.jsx';
import { go } from './lib/router.js';
import { Avatar } from './ui.jsx';

export const MedalArt = ({ medal, locked }) => (
  <i className={`medal m${MEDALS.indexOf(medal) + 1} ${locked ? 'locked' : ''}`} aria-hidden="true"><img src={art(medal.id)} alt="" /></i>
);

export function MedalAvatar({ best, ...person }) {
  const medal = topMedal(best);
  return <span className="decorated"><Avatar {...person} />{medal && <MedalArt medal={medal} />}</span>;
}

// 프로필의 메달 이름. 내 것이면 연속 기록으로 간다
export function MedalName({ best, mine }) {
  const medal = topMedal(best);
  if (!medal) return null;
  const text = <><b>{medal.name} 메달</b>최고 {best}일 연속</>;
  return mine ? <button className="medalname" onClick={() => go('streak')}>{text}</button> : <span className="medalname">{text}</span>;
}
