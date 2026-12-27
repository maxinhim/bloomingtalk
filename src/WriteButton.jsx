import { RULES } from '../shared/shop.js';
import { bonusAt } from '../shared/streak.js';
import * as api from './lib/api.js';
import { go } from './lib/router.js';
import { Avatar, Fab, Icon, useApp, useLoad } from './ui.jsx';

const write = (kind, at) => go(at ? `write-${kind}-${at}` : `write-${kind}`);

// 목록 맨 위에서 글쓰기를 권하는 줄. 물건나눔에는 두지 않는다
const PROMPTS = { morning: '어떤 말씀이 마음에 남았나요?', thanks: '오늘은 어떤 일이 감사했나요?' };

// 오늘 쓰면 이 종류의 연속 기록이 어떻게 되는지. 이미 썼거나 이어지는 기록이 없으면 빈 글
function streakPrompt(s) {
  if (!s || s.wroteToday) return '';
  const next = s.weekend ? s.rescue : s.count + 1;
  return next > 1 ? `오늘 쓰면 ${next}일 연속, 달란트 ${RULES.thanks.amount + bonusAt(next)}개예요` : '';
}

export function WritePrompt({ kind, at }) {
  const { me } = useApp();
  const { data: streak } = useLoad(api.getStreak);
  return (
    <button className="prompt" onClick={() => write(kind, at)}>
      <Avatar name={me.name} photo={me.avatar} /><span>{streakPrompt(streak?.[kind]) || PROMPTS[kind]}</span><Icon name="pen" size={20} />
    </button>
  );
}

// 지금 보는 탭의 글을 바로 쓰는 단추. at은 글을 올릴 설교. 위에 권하는 줄이 있는 목록에서는 동그랗게만 둔다
export default function WriteButton({ kind, at }) {
  return <Fab round={kind in PROMPTS} onClick={() => write(kind, at)}>글쓰기</Fab>;
}
