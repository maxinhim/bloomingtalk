import { useState, useSyncExternalStore } from 'react';
import { device, getOffer, install, isInstalled, subscribe } from '../lib/install.js';
import mark from '../assets/mark.webp';

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-label="공유">
    <path d="M12 15V3.5M8.5 7 12 3.5 15.5 7M7 10.5H5.5v10h13v-10H17" />
  </svg>
);

const STEPS = {
  ios: [
    <>사파리 주소창의 <b>⋯</b>를 누르고 <b>공유</b> <ShareIcon />를 눌러주세요<small>⋯가 없으면 화면 아래 <ShareIcon />를 바로 눌러주세요</small></>,
    <>아래로 내려 <b>홈 화면에 추가</b>를 눌러주세요</>,
    <>오른쪽 위 <b>추가</b>를 눌러주세요</>,
  ],
  android: [
    <>브라우저 메뉴 <b>⋮</b> 또는 <b>≡</b>를 눌러주세요</>,
    <><b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 눌러주세요</>,
    <><b>설치</b>를 눌러주세요<small>5~10초 후에 어플이 자동으로 다운로드 됩니다</small></>,
  ],
  pc: [
    <>주소창 오른쪽 끝의 <b>설치</b> 아이콘을 눌러주세요</>,
    <><b>설치</b>를 눌러주세요</>,
  ],
  mac: [
    <>화면 맨 위 메뉴에서 <b>파일</b>을 눌러주세요</>,
    <><b>Dock에 추가</b>를 눌러주세요</>,
  ],
  firefox: [<><b>크롬</b>이나 <b>엣지</b>에서 이 주소를 열어주세요</>],
  kakao: [
    <>카카오톡 화면의 메뉴를 눌러주세요</>,
    <><b>다른 브라우저로 열기</b>를 눌러주세요</>,
  ],
  inapp: [
    <>아래 버튼으로 주소를 복사해주세요</>,
    <><b>크롬</b>이나 <b>사파리</b>를 열고 주소창에 붙여넣어주세요</>,
  ],
};

const Steps = ({ of }) => <ol className="steps">{STEPS[of].map((step, i) => <li key={i}><span>{step}</span></li>)}</ol>;

export default function Install() {
  const offer = useSyncExternalStore(subscribe, getOffer);
  const [copied, setCopied] = useState(false);
  const url = `${location.origin}/install`;
  const copy = () => navigator.clipboard.writeText(url).then(() => setCopied(true), () => prompt('주소를 복사해주세요', url));

  let title = '사톡 설치하기';
  let body;
  if (isInstalled()) {
    title = '이미 설치되어 있어요';
    body = <a className="btn go" href="/">사톡 열기</a>;
  } else if (offer === 'done') {
    title = '설치했어요';
    body = <p className="lead">{device === 'android' ? '홈 화면' : '바탕 화면이나 시작 메뉴'}에서 사톡을 열어주세요.</p>;
  } else if (offer === 'installing') {
    title = '어플을 설치하고 있어요';
    body = device === 'android' && (
      <p className="wait" role="status"><b>5~10초 후에 어플이 휴대폰에 자동으로 다운로드 됩니다.</b>잠시만 기다려주세요.</p>
    );
  } else if (offer) {
    body = <button className="btn" onClick={install}>어플 설치하기</button>;
  } else if (device === 'kakao') {
    body = (
      <>
        <a className="btn go" href={`kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`}>브라우저에서 어플 설치하기</a>
        <p className="lead">버튼이 안 되면 이렇게 해주세요.</p>
        <Steps of="kakao" />
      </>
    );
  } else if (device === 'inapp') {
    title = '브라우저에서 설치할 수 있어요';
    body = <><Steps of="inapp" /><button className="btn" onClick={copy}>{copied ? '복사했어요' : '주소 복사'}</button></>;
  } else {
    body = <Steps of={device} />;
  }

  return (
    <main className="login">
      <div className="auth install">
        <img className="mark" src={mark} alt="사톡" />
        <h1>{title}</h1>
        {body}
        {!isInstalled() && offer !== 'done' && offer !== 'installing' && <a className="link go" href="/">설치하지 않고 열기</a>}
      </div>
    </main>
  );
}
