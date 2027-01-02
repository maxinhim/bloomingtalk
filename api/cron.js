import { crownFish } from '../server/fish.js';

// 토요일 밤 10시에 Vercel이 부른다(vercel.json의 crons). 마감할 것이 없으면 아무 일도 하지 않으므로 누가 불러도 괜찮다
export const GET = async () => {
  await crownFish();
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
