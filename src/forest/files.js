// 그림과 소리 파일의 주소
import holiday from '../assets/forest/bgm-holiday3.mp3';
import laidback from '../assets/forest/bgm-laidback.mp3';
import night from '../assets/forest/bgm-night.mp3';
import snow from '../assets/forest/bgm-snow.mp3';
import wish from '../assets/forest/bgm-wish5.mp3';
import coin from '../assets/forest/coin.webp';
import fx from '../assets/forest/fx.mp3';
import sign1 from '../assets/forest/sign1.webp';
import sign2 from '../assets/forest/sign2.webp';

export { coin, fx, holiday, laidback, night, sign1, sign2, snow, wish };

const dex = import.meta.glob('../assets/forest/dex/*.webp', { eager: true, query: '?url', import: 'default' });
const fish = import.meta.glob('../assets/forest/fish/*.webp', { eager: true, query: '?url', import: 'default' });
const emo = import.meta.glob('../assets/forest/emo/*.webp', { eager: true, query: '?url', import: 'default' });
export const emoPic = (k) => emo[`../assets/forest/emo/${k}.webp`];
export const fishPic = (k) => fish[`../assets/forest/fish/${k}.webp`]; // 낚았을 때 나오는 카드의 그림. 카드 틀은 card-green, card-yellow, card-red
export const critPic = (k) => dex[`../assets/forest/dex/${k}.webp`];
