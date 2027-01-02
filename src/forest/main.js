// 말씀의숲. 사랑이톡 안의 iframe에서 도는 화면이고, 여기에서 시작한다
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@fontsource/gowun-batang/400.css';
import '@fontsource/gowun-batang/700.css';
import '@fontsource/gaegu/700.css';
import '@fontsource/poor-story/400.css';
import '@fontsource/nanum-pen-script/400.css';
import './style.css';
import { A } from './actions.js';
import { boardNews } from './board.js';
import { rainSoon } from './chapel.js';
import { ready } from './church.js';
import { $, app } from './dom.js';
import { hello, saleCard } from './dress.js';
import { drawAll } from './forest.js';
import { host } from './host.js';
import { leaveLive } from './live.js';
import { frame, stop } from './loop.js';
import { unwrap } from './play.js';
import { scene, setScene } from './scene.js';
import { sound } from './sound.js';
import { away, S, show } from './state.js';
import { load, net, onNews, push, visit } from './sync.js';
import { th } from './thumbs.js';
import { cv, settleUp } from './touch.js';
import { stopTour } from './tour.js';
import { ui } from './ui-state.js';
import { closeCard, closeSheet, draw, toast, view } from './ui.js';
import { drawMe } from './walk.js';
import * as W from './world.js';

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// 시작하지 못한 까닭과 나갈 길을 함께 보여 준다
function fail(text, again) {
  $('#load').innerHTML = `<div class="say"><p>${text}</p><div class="btns col">${
    again ? '<button class="btn" data-a="again">다시 시도</button>' : ''
  }<button class="btn lite" data-a="out">돌아가기</button></div></div>`;
}

// 시작 화면의 막대. 받을 것을 하나 받을 때마다 찬다
const INTRO = 1600; // 그림을 볼 수 있게 시작 화면을 적어도 이만큼 보여준다
const fill = (n) => $('#load>i')?.style.setProperty('--n', n);
const step = (job, n) => job.then((r) => (fill(n), r));

// 숲을 열었을 때와 다시 돌아왔을 때 전할 소식
function news() {
  if (away) return;
  rainSoon();
  const names = [...new Set(net.helps.map((h) => h.name))];
  if (names.length) toast(`<b>${names[0]}님</b>${names.length > 1 ? ` 외 ${names.length - 1}명` : ''}이 비료를 주어 작물이 빨리 자라요`, th.sack());
  unwrap(net.gifts.splice(0));
  boardNews();
}

async function start() {
  // 주소로 바로 들어왔으면 사랑이톡의 말씀의숲으로 보낸다
  if (!host) return location.replace('/#forest');
  let guest;
  fill(.2);
  try {
    [, guest] = await Promise.all([step(load(true), .6), host.visit && visit(host.visit), Promise.race([ready, wait(2500)])]);
    fill(.8);
  } catch (e) {
    return fail(host.errorText(e), true);
  }
  try {
    setScene(W.init(cv));
    // 말을 치는 동안 자판이 오르내릴 때마다 그림판의 크기를 바꾸면 느려진다. 그동안은 크기를 그대로 두고 아래쪽만 가려지게 한다
    let w = 0, h = 0, t;
    const fit = () => {
      if (app.clientWidth === w && (ui.typing || app.clientHeight === h)) return;
      W.resize(w = app.clientWidth, h = app.clientHeight);
      cv.style.height = h + 'px';
    };
    fit();
    const later = () => {
      clearTimeout(t);
      app.clientWidth === w ? t = setTimeout(fit, 150) : fit();
    };
    new ResizeObserver(later).observe(app);
    app.addEventListener('focusout', later);
    guest ? show(...guest) : show(S, null);
    drawAll();
    drawMe();
    if (host.view) ui.mode = 'view', app.classList.add('view');
    draw();
    requestAnimationFrame(frame);
  } catch (e) {
    console.error(e);
    return fail('이 기기에서는 입체 화면을 그릴 수 없어요');
  }
  fill(1);
  await wait(host.view ? 250 : Math.max(350, INTRO - performance.now()));
  $('#load').classList.add('gone');
  await wait(650);
  if (host.view) return;
  if (!away) (S.step || S.guide > 2) && host.open ? A[host.open]() : hello();
  if (!away) saleCard();
  news();
}

// 서버의 숲을 다시 받는다. 다른 기기에서 가꾼 것이면 화면도 새로 그린다
let seen = Date.now();
async function refresh(force) {
  if (await load(force)) {
    stopTour();
    if (ui.draft) scene.remove(ui.draft.o);
    ui.draft = ui.mode = ui.brush = null;
    closeCard();
    closeSheet();
    view();
    if (!away) {
      show(S, null);
      drawAll();
    }
    drawMe();
  }
  seen = Date.now();
  draw();
}

onNews((code) => {
  if (code === 'offline') { toast('인터넷이 끊겨 아직 저장하지 못했어요. 연결되면 저장할게요'); }
  else if (code === 'back') { toast('다시 연결되어 숲을 저장했어요'); }
  else if (code) {
    toast(host.errorText({ code }));
    return refresh(true).catch(() => {});
  }
  draw();
});

document.addEventListener('visibilitychange', async () => {
  if (host.view || document.hidden || Date.now() - seen < 60000) return;
  try {
    await push();
    await refresh();
    news();
  } catch {}
});

// 바깥(src/screens/Forest.jsx)이 부른다
window.forest = {
  back: A.back,
  leave() {
    settleUp();
    leaveLive();
    stop();
    sound.close();
    W.close();
  },
};

start();
