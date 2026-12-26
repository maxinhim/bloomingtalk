import { go } from './lib/router.js';
import { Avatar, Fab, Icon, useApp } from './ui.jsx';

const write = (kind, at) => go(at ? `write-${kind}-${at}` : `write-${kind}`);

// 목록 맨 위에서 글쓰기를 권하는 줄. 물건나눔에는 두지 않는다
const PROMPTS = { morning: '어떤 말씀이 마음에 남았나요?', thanks: '오늘은 어떤 일이 감사했나요?' };

export function WritePrompt({ kind, at }) {
  const { me } = useApp();
  return (
    <button className="prompt" onClick={() => write(kind, at)}>
      <Avatar name={me.name} photo={me.avatar} /><span>{PROMPTS[kind]}</span><Icon name="pen" size={20} />
    </button>
  );
}

// 지금 보는 탭의 글을 바로 쓰는 단추. at은 글을 올릴 설교. 위에 권하는 줄이 있는 목록에서는 동그랗게만 둔다
export default function WriteButton({ kind, at }) {
  return <Fab round={kind in PROMPTS} onClick={() => write(kind, at)}>글쓰기</Fab>;
}
