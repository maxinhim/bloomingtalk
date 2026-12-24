import { go } from './lib/router.js';
import { KINDS } from './lib/kinds.js';
import { Fab } from './ui.jsx';

// 지금 보는 탭의 글을 바로 쓰는 단추. at은 글을 올릴 설교나 모임
export default function WriteButton({ kind, at }) {
  return <Fab onClick={() => go(at ? `write-${kind}-${at}` : `write-${kind}`)}>{KINDS[kind].write}</Fab>;
}
