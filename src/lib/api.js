// 서버(api/rpc.js)를 부른다. 같은 순간에 부른 것들은 요청 하나로 묶어 무료 사용량을 아낀다.
import { carry } from './badges.js';

let queue = null;
let signedOut = () => {};
export const onSignedOut = (fn) => { signedOut = fn; };

const failure = (code) => Object.assign(new Error(code), { code });

async function flush(calls) {
  try {
    const res = await fetch('/api/rpc', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(calls.map((c) => [c.name, c.args])),
      keepalive: calls.some((c) => c.name === 'saveForest' || c.name === 'forestHere'), // 화면을 떠나며 보내도 끝까지 보낸다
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
      queueMicrotask(() => { if (queue === batch) queue = null; flush(carry(batch)); });
    }
    queue.push({ name, args, resolve, reject });
  });
}

// 계정 -------------------------------------------------------------------

export const getMe = () => call('me');
export const listOrg = () => call('org');
export const joinInfo = () => call('joinInfo');
export const signup = ({ avatar, ...fields }) => call('signup', { ...fields, avatar: base64(avatar) });
export const login = (fields) => call('login', fields);
export const logout = () => call('logout');
export const saveMe = (name, farm) => call('saveMe', { name, farm });
export const chooseFarm = (farm) => call('chooseFarm', { farm });
export const changePassword = (current, next) => call('changePassword', { current, next });
export const badges = () => call('badges');

// 사진 -------------------------------------------------------------------

// 사진을 JPEG로 다시 그린다. 위치 정보 같은 메타데이터도 함께 지워진다.
async function redraw(file, frame) {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const { width, height, scale } = frame(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width, height });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
    return canvas;
  } finally {
    URL.revokeObjectURL(src);
  }
}

// 긴 변 1200px
export async function shrink(file) {
  const canvas = await redraw(file, (w, h) => {
    const scale = Math.min(1, 1200 / Math.max(w, h));
    return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), scale };
  });
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.8));
  if (!blob) throw new Error('image');
  return blob;
}

// 사진을 글자로 바꿔 휴대폰에 적어 두고, 다시 사진으로 되돌린다
export const toDataUrl = (blob) => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result);
  reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(blob);
});
export const fromDataUrl = (url) => new Blob([Uint8Array.from(atob(base64(url)), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });

// 프로필 사진. 가운데를 256px 정사각형으로 잘라 data: 주소로 돌려준다
export async function face(file) {
  const canvas = await redraw(file, (w, h) => ({ width: 256, height: 256, scale: 256 / Math.min(w, h) }));
  return canvas.toDataURL('image/jpeg', 0.85);
}
const base64 = (dataUrl) => dataUrl?.split(',')[1];
export const setAvatar = (image) => call('setAvatar', { image: base64(image) });

async function upload(blob) {
  const res = await fetch('/api/photo', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob });
  const body = await res.json();
  if (!res.ok) throw failure(body.error);
  return body.id;
}

// 글 --------------------------------------------------------------------

// photos는 글에 붙은 사진들 { id, url }
const withPhotos = (p) => p && { ...p, photos: p.photo_ids.map((id) => ({ id, url: `/api/photo?id=${id}` })) };

export async function listPosts(query) {
  const { posts, more } = await call('posts', query);
  return { posts: posts.map(withPhotos), more };
}
export const getPost = async (id) => withPhotos(await call('post', { id }));

// photos는 이미 올라간 사진 { id }와 새로 고른 사진 { blob }이 보일 순서대로 섞인 것
export async function savePost({ photos, ...fields }) {
  // 올린 번호를 적어 두어, 도중에 끊겨 다시 누르면 남은 사진만 올린다
  const photo_ids = await Promise.all(photos.map(async (p) => { p.id ??= await upload(p.blob); return p.id; }));
  return call('savePost', { ...fields, photo_ids });
}
export const deletePost = (id) => call('deletePost', { id });
export const setShareStatus = (id, status) => call('setShareStatus', { id, status });
export const setLike = (id, on) => call('setLike', { id, on });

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

// 알림, 달란트 ---------------------------------------------------------

export const listAlerts = () => call('alerts');
export const getTalent = () => call('talent');
export const getTalentLog = (filter, before) => call('talentLog', { filter, before });
export const openTalentBox = () => call('talentBox');
export const takeGift = () => call('takeGift');
export const getStreak = () => call('streak');

// 메인 화면의 교회 광고
export const getNotice = () => call('notice');
export const saveNotice = (fields) => call('saveNotice', fields);

// 차량 운행
export const listRides = () => call('rides');
export const getRide = (id) => call('ride', { id });
export const askRide = (id, fields) => call('askRide', { id, ...fields });
export const dropRideAsk = (id) => call('dropRideAsk', { id });
export const drive = (id, car, phone) => call('drive', { id, car, phone });
export const dropDrive = (id, car) => call('dropDrive', { id, car });
export const saveRide = (fields) => call('saveRide', fields);
export const setRideOpen = (id, on) => call('setRideOpen', { id, on });
export const deleteRide = (id) => call('deleteRide', { id });
export const savePlan = (fields) => call('savePlan', fields);
export const seatAsk = (fields) => call('seatAsk', fields);
export const oldPlans = (id) => call('oldPlans', { id });
export const rideBook = () => call('rideBook');
export const dropRideBook = (kind, id) => call('dropRideBook', { kind, id });

// 투표
export const listPolls = () => call('polls');
export const getPoll = (id) => call('poll', { id });
export const pollMissing = (id) => call('pollMissing', { id });
export const vote = (id, options) => call('vote', { id, options });
export const addPollOption = (id, label) => call('addPollOption', { id, label });
export const closePoll = (id) => call('closePoll', { id });
export const deletePoll = (id) => call('deletePoll', { id });
// 항목의 photo는 새로 고른 사진의 data: 주소, null이면 사진을 뺀다. 적지 않으면 그대로 둔다
export const savePoll = ({ options, ...fields }) => call('savePoll', { ...fields, options: options.map(({ photo, ...o }) => ({ ...o, image: photo && base64(photo) })) });
export const pollPhotoUrl = (id) => `/api/photo?poll=${id}`;

// 투표 항목의 사진. 긴 변 640px로 줄이고, 여러 장을 한 번에 보낼 수 있게 크기를 맞춘다
export async function pollPhoto(file) {
  const canvas = await redraw(file, (w, h) => {
    const scale = Math.min(1, 640 / Math.max(w, h));
    return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), scale };
  });
  return [0.8, 0.6, 0.4, 0.2].map((quality) => canvas.toDataURL('image/jpeg', quality)).find((url) => url.length < 200000);
}

// 말씀의숲
export const forestDoor = () => call('forestDoor');
export const getForest = () => call('forest');
export const saveForest = (fields) => call('saveForest', fields);
export const visitForest = (id) => call('visitForest', { id });
export const forestPeople = () => call('forestPeople');
export const forestOnline = () => call('forestOnline');
export const waterForest = (fields) => call('waterForest', fields);
export const addForestNote = (fields) => call('addForestNote', fields);
export const readForestNotes = (last) => call('readForestNotes', { last });
export const thankForestNote = (id) => call('thankForestNote', { id });
export const deleteForestNote = (id) => call('deleteForestNote', { id });
export const forestHere = (room) => call('forestHere', { room });
export const forestGifts = (after) => call('forestGifts', { after });
export const feedForestFire = (id) => call('feedForestFire', { id });
export const giveForestItem = (fields) => call('giveForestItem', fields);
export const buyForestBait = (fields) => call('buyForestBait', fields);
export const catchFish = (fields) => call('catchFish', fields);
export const fishKing = () => call('fishKing');
export const openForest = (on) => call('openForest', { on });

// 1:1 채팅과 휴대폰 알림
export async function getInbox() {
  const { deals, ...rest } = await call('inbox');
  return { ...rest, deals: deals.map(withPhoto) };
}
export const getProfile = (id) => call('profile', { id });
export const getPerson = (id) => call('person', { id });
export const getDirect = (id, range) => call('direct', { id, ...range });
export const sayDirect = (id, body) => call('sayDirect', { id, body });

// 나눔 채팅
const withPhoto = (d) => d && { ...d, photo: d.photo_id && `/api/photo?id=${d.photo_id}` };
export const openDeal = (post) => call('openDeal', { post });
export const getDeal = async (id) => withPhoto(await call('deal', { id }));
export const getDealChat = (id, range) => call('dealChat', { id, ...range });
export const sayDeal = (id, body) => call('sayDeal', { id, body });

export const pushKey = () => call('pushKey');
export const savePush = (device) => call('savePush', device);
export const dropPush = (endpoint) => call('dropPush', { endpoint });

// 관리자 ------------------------------------------------------------------

export const listMembers = () => call('members');
export const setMemberStatus = (id, status) => call('setMemberStatus', { id, status });
export const setAdmin = (id, on) => call('setAdmin', { id, on });
export const setPastor = (id, title, dept) => call('setPastor', { id, title, dept });
export const moveMember = (id, farm) => call('moveMember', { id, farm });
export const deleteMember = (id) => call('deleteMember', { id });
export const resetPassword = (id) => call('resetPassword', { id });
export const getJoinCode = () => call('joinCode');
export const saveJoinCode = (code, on) => call('saveJoinCode', { code, on });
export const saveOrg = (fields) => call('saveOrg', fields);
export const deleteOrg = (id) => call('deleteOrg', { id });
export const importData = (data) => call('importData', data);
export const newFarms = (data, check) => call('newFarms', { ...data, check });
