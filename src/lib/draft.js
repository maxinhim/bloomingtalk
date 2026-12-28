// 글쓰기의 임시 저장. 글 종류와 상관없이 가장 최근 것 하나만 이 휴대폰에 둔다.
// 쓰는 동안의 내용은 writing에 따로 적어 두었다가, 앱이 갑자기 닫혔으면 다음에 글을 쓸 때 임시 저장으로 옮긴다
const draftKey = (me) => `draft-${me}`;
const writingKey = (me) => `writing-${me}`;

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // 휴대폰의 저장 공간이 모자라다
  }
};

export const getDraft = (me) => read(draftKey(me));
export const saveDraft = (me, draft) => write(draftKey(me), draft);
export const dropDraft = (me) => localStorage.removeItem(draftKey(me));

export const saveWriting = (me, writing) => write(writingKey(me), writing);
export const dropWriting = (me) => localStorage.removeItem(writingKey(me));

// 임시 저장한 글의 사진들. 한 장만 넣을 수 있던 때에는 photo에 적었다
export const draftPhotos = (draft) => draft?.photos ?? (draft?.photo ? [draft.photo] : []);

// 적거나 붙인 것이 있는지
export const hasText = (d) => [d.title, d.body, d.place, d.contact, ...d.items].some((x) => x.trim()) || !!d.sticker || d.cards.length > 0;

// 새 글을 열 때 이어 쓸 글. 임시 저장한 글이 다른 종류면 그대로 두고 null을 돌려준다
export function openDraft(me, kind) {
  const old = `draft-${me}-${kind}`; // 종류마다 따로 저장하던 때의 글
  let draft = getDraft(me);
  let left = read(writingKey(me));
  if (!left && !draft) {
    left = read(old);
    localStorage.removeItem(old);
  }
  if (left && hasText(left)) {
    // 쓰는 동안에는 사진을 적어 두지 않으니, 이어 쓰던 글이면 임시 저장에 있던 사진을 살린다
    left = { kind, photos: draft?.kind === left.kind ? draftPhotos(draft) : draftPhotos(left), ...left };
    if (saveDraft(me, left)) draft = left;
  }
  dropWriting(me);
  return draft?.kind === kind ? draft : null;
}
