import { useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { sermonName } from '../lib/dates.js';
import { BackHeader, Empty, Wait } from '../ui.jsx';
import { hasSermonText, SermonTabs } from './SermonParts.jsx';

export function useSermon(id) {
  const [sermon, setSermon] = useState(undefined);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    api.getSermon(id).then(setSermon, () => setFailed(true));
  };
  useEffect(() => { if (id) load(); }, [id]);
  return { sermon, failed, load };
}

export default function Sermon({ id }) {
  const { sermon, failed, load } = useSermon(id);
  return (
    <>
      <BackHeader title="설교 요약" fallback={`board-${id}`} />
      <main>
        <Wait ready={sermon !== undefined} failed={failed} onRetry={load} />
        {sermon === null && <Empty>삭제된 설교예요.</Empty>}
        {sermon && (
          <>
            <div style={{ padding: '12px 0 14px' }}>
              <h2 className="big" style={{ marginTop: 0 }}>{sermon.title}</h2>
              <p className="t">{sermonName(sermon.preached_on)} · {sermon.passage}</p>
            </div>
            {hasSermonText(sermon) ? <SermonTabs sermon={sermon} /> : <Empty>아직 설교 내용이 없어요.</Empty>}
            <button className="btn after" onClick={() => go(`write-morning-${id}`)}>묵상 쓰기</button>
          </>
        )}
      </main>
    </>
  );
}
