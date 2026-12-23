// 서버(api/rpc.js)를 부른다. 같은 순간에 부른 것들은 요청 하나로 묶어 무료 사용량을 아낀다.

let queue = null;
let signedOut = () => {};
export const onSignedOut = (fn) => { signedOut = fn; };

const failure = (code) => Object.assign(new Error(code), { code });

async function flush(calls) {
  try {
    const res = await fetch('/api/rpc', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(calls.map((c) => [c.name, c.args])),
    });
    const results = await res.json();
    if (!Array.isArray(results)) throw failure(results.error);
    calls.forEach((c, i) => ('error' in results[i] ? c.reject(failure(results[i].error)) : c.resolve(results[i].ok)));
    if (results.some((r) => r.error === 'signed_out')) signedOut();
  } catch (e) {
    calls.forEach((c) => c.reject(e));
  }
}

function call(name, args = {}) {
  return new Promise((resolve, reject) => {
    if (!queue || queue.length === 12) {
      const batch = [];
      queue = batch;
      queueMicrotask(() => { if (queue === batch) queue = null; flush(batch); });
    }
    queue.push({ name, args, resolve, reject });
  });
}

// 계정 -------------------------------------------------------------------

export const getMe = () => call('me');
export const listOrg = () => call('org');
export const signup = (fields) => call('signup', fields);
export const login = (fields) => call('login', fields);
export const logout = () => call('logout');
export const saveMe = (name, farm) => call('saveMe', { name, farm });
export const changePassword = (current, next) => call('changePassword', { current, next });
export const badges = () => call('badges');
export const countMine = () => call('countMine');

// 사진 -------------------------------------------------------------------

// 긴 변 1200px의 JPEG로 줄인다. 위치 정보 같은 메타데이터도 함께 지워진다.
export async function shrink(file) {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.8));
    if (!blob) throw new Error('image');
    return blob;
  } finally {
    URL.revokeObjectURL(src);
  }
}

async function upload(blob) {
  const res = await fetch('/api/photo', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob });
  const body = await res.json();
  if (!res.ok) throw failure(body.error);
  return body.id;
}

// 글 --------------------------------------------------------------------

const withImage = (p) => p && { ...p, image: p.photo_id && `/api/photo?id=${p.photo_id}` };

export async function listPosts(query) {
  const { posts, more } = await call('posts', query);
  return { posts: posts.map(withImage), more };
}
export const getPost = async (id) => withImage(await call('post', { id }));

export async function savePost({ photo, ...fields }) {
  const photo_id = photo ? await upload(photo) : fields.photo_id;
  return call('savePost', { ...fields, photo_id });
}
export const deletePost = (id) => call('deletePost', { id });
export const setShareStatus = (id, status) => call('setShareStatus', { id, status });
export const setLike = (id, on) => call('setLike', { id, on });
export const decorate = (id, change) => call('decorate', { id, ...change });

export const listComments = (id) => call('comments', { id });
export const addComment = (id, body) => call('addComment', { id, body });
export const deleteComment = (id) => call('deleteComment', { id });

// 주일설교 ------------------------------------------------------

export const listBoards = () => call('boards');
export const getSermon = (id) => call('sermon', { id });
export const latestSermon = () => call('latestSermon');
export const saveSermon = (id, fields) => call('saveSermon', { id, ...fields });
export const deleteSermon = (id) => call('deleteSermon', { id });

// 모임과 단체 채팅 -----------------------------------------------------------

export const listGroups = () => call('groups');
export const listPeople = (id) => call('people', { id });
export const listCircle = () => call('circle');
export const saveClub = (fields) => call('saveClub', fields);
export const deleteClub = (id) => call('deleteClub', { id });
export const applyClub = (id) => call('applyClub', { id });
export const leaveClub = (id) => call('leaveClub', { id });
export const answerClub = (id, user, accept) => call('answerClub', { id, user, accept });
export const getChat = (id, range) => call('chat', { id, ...range });
export const say = (id, body) => call('say', { id, body });

// 알림, 달란트, 상점 ---------------------------------------------------------

export const listAlerts = () => call('alerts');
export const getShop = () => call('shop');
export const getTalent = () => call('talent');
export const buy = (item) => call('buy', { item });
export const gift = (to, item, body) => call('gift', { to, item, body });

// 메인 화면의 교회 광고
export const getNotice = () => call('notice');
export const saveNotice = (fields) => call('saveNotice', fields);

// 관리자 ------------------------------------------------------------------

export const listMembers = () => call('members');
export const setMemberStatus = (id, status) => call('setMemberStatus', { id, status });
export const setAdmin = (id, on) => call('setAdmin', { id, on });
export const moveMember = (id, farm) => call('moveMember', { id, farm });
export const resetPassword = (id) => call('resetPassword', { id });
export const saveOrg = (fields) => call('saveOrg', fields);
export const deleteOrg = (id) => call('deleteOrg', { id });
export const importData = (data) => call('importData', data);
