import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { back } from '../lib/router.js';
import { sermonName } from '../lib/dates.js';
import { errorText, when } from '../lib/format.js';
import { KINDS, SHARE_STATUS } from '../lib/kinds.js';
import { Aff, Avatar, BackHeader, Confirm, Empty, Icon, Photos, PhotoSlides, Segments, ShareBadge, To, useApp, Wait } from '../ui.jsx';
import { Cards } from '../Items.jsx';
import { openDeal } from './Chat.jsx';
import { Heading, PostActions, PostAuthor, PostBody } from './PostParts.jsx';

// 전화번호면 눌러서 바로 걸 수 있게 한다
const Contact = ({ text }) => (
  <p className="contact"><span>연락처</span>{/^[\d\s+()-]{8,}$/.test(text) ? <a href={`tel:${text.replace(/[^\d+]/g, '')}`}>{text}</a> : text}</p>
);

export default function Post({ id, tab }) {
  const { me, say } = useApp();
  const [post, setPost] = useState(undefined);
  const [comments, setComments] = useState([]);
  const [failed, setFailed] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [erasing, setErasing] = useState(null); // 지울지 묻고 있는 댓글
  const input = useRef(null);
  const end = useRef(null);

  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([api.getPost(id), api.listComments(id)]);
      setPost(p);
      setComments(c);
      setFailed(null);
    } catch (e) {
      setFailed(e);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function run(action, done) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await action();
      await load();
      done?.(result);
    } catch (e) {
      say(errorText(e));
    }
    setBusy(false);
  }

  async function talk() {
    if (busy) return;
    setBusy(true);
    try {
      await openDeal(post);
    } catch (e) {
      say(errorText(e));
      setBusy(false);
    }
  }

  const send = (e) => {
    e.preventDefault();
    const body = text.trim();
    if (body) run(() => api.addComment(id, body), ({ earned }) => {
      setText('');
      end.current?.scrollIntoView({ block: 'end' });
      if (earned) say(`달란트 ${earned}개를 받았어요`);
    });
  };

  const fallback = post?.sermon_id ? `board-${post.sermon_id}` : post?.group_id ? 'alerts' : post?.kind ?? tab;
  const header = <BackHeader title={post ? post.group_name ?? KINDS[post.kind].name : ''} fallback={fallback} />;
  if (!post) {
    return <>{header}<main>{post === null ? <Empty>삭제되었거나 볼 수 없는 글이에요</Empty> : <Wait ready={false} failed={failed} onRetry={load} />}</main></>;
  }

  const share = post.kind === 'share';

  const commentForm = (
    <form className={share && !post.mine ? 'bar in' : 'bar'} onSubmit={send}>
      <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} autoComplete="off" aria-label="댓글" placeholder={comments.length ? '댓글을 입력하세요' : '첫 댓글을 남겨보세요'} />
      <button className={text.trim() ? 'send' : 'send idle'} aria-label="댓글 보내기" disabled={busy}><Icon name="send" /></button>
    </form>
  );

  return (
    <>
      {header}
      <main>
        <Wait ready failed={failed} onRetry={load} />
        <article className={share ? 'ware' : ''}>
          {share && <PhotoSlides list={post.photos} alt={post.title} />}
          <PostAuthor post={post} about={post.preached_on && sermonName(post.preached_on)} onDeleted={() => back(fallback)} onDecorated={load} />
          {share && (
            <>
              <div className="name"><Heading title={post.title} big /></div>
              <div className="meta">{!post.mine && <ShareBadge status={post.share_status} />}{post.place && <span>{post.place}</span>}</div>
            </>
          )}
          <div className="open read"><PostBody post={post} />{!share && <Photos list={post.photos} />}</div>
          {share && post.contact && <Contact text={post.contact} />}
          <Cards ids={post.cards} />
          {share && post.mine && (
            <><p className="lab">나눔 상태</p>
              <Segments options={Object.entries(SHARE_STATUS)} value={post.share_status}
                onChange={(s) => run(() => api.setShareStatus(post.id, s), () => say('나눔 상태를 바꿨어요'))} /></>
          )}
          <PostActions post={post} onChange={(c) => setPost((p) => ({ ...p, ...c }))} onTalk={() => input.current.focus()} />
        </article>
        {comments.length > 0 && <h2 className="ch">댓글 {comments.length}</h2>}
        {comments.map((c) => (
          <div className="cm" key={c.id}>
            <Avatar name={c.author} photo={c.avatar} size="s" of={c.author_id} />
            <div>
              <div className="said"><To id={c.author_id} className="nm"><b>{c.author}</b></To><Aff>{c.aff}</Aff><p className="txt">{c.body}</p></div>
              <div className="cmfoot"><span>{when(c.created_at)}</span>{(c.mine || me.is_owner) && <button onClick={() => setErasing(c.id)}>삭제</button>}</div>
            </div>
          </div>
        ))}
        {share && !post.mine && commentForm}
        <div ref={end} />
      </main>
      {share && !post.mine
        ? <div className="bar"><button className="btn" disabled={busy} onClick={talk}>나눔 채팅하기</button></div>
        : commentForm}
      {erasing && (
        <Confirm label="댓글 삭제" ok="삭제하기" danger busy={busy} onClose={() => setErasing(null)}
          onOk={() => { setErasing(null); run(() => api.deleteComment(erasing), () => say('댓글을 삭제했어요')); }}>이 댓글을 삭제할까요?</Confirm>
      )}
    </>
  );
}
