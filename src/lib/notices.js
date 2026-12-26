// 광고 본문은 글 한 덩어리로 저장되어 있어, 보여줄 때 문의처와 시간·장소를 갈라낸다

const ASK = '문의\\s*(?:[/·,]|및)\\s*(?:신청|접수)|(?:신청|접수)\\s*(?:[/·,]|및)\\s*문의|문의처?';
const CONTACT = new RegExp(`(^|[\\s(])(${ASK})\\s*[:：\\-–]\\s*([^\\n]+?)(?=\\.?\\)|\\.(?:\\s|$)|\\n|$)\\.?\\)?`);

// '… 드립니다. 문의/신청- 홍길동 전도사' -> 문의처와 나머지 본문
export function splitContact(text) {
  const m = text.match(CONTACT);
  if (!m) return { contact: null, text };
  const before = text.slice(0, m.index).trimEnd();
  const after = text.slice(m.index + m[0].length);
  return {
    contact: { label: m[2].replace(/\s*([/·,])\s*/, '$1'), who: m[3].trim() },
    text: (before + (before ? after : after.trimStart())).trimEnd(),
  };
}

const CLOCK = '(?:(?:오전|오후|새벽|아침|낮|저녁|밤)\\s*)?(?:\\d{1,2}시(?:\\s*(?:\\d{1,2}분|반))?|\\d{1,2}:\\d{2})|정오|자정';
const WHEN = new RegExp(`^((?:${CLOCK})(?:\\s*[~\\-–]\\s*(?:${CLOCK})|\\s*(?:부터|까지))?|.{1,14}?\\s(?:후|전|직후))(?=[\\s·,]|$)[\\s·,]*`);

// '저녁 8시 본교회당' -> 시간과 장소. 장소인지 알 수 없는 글은 rest로 남긴다
export function splitLead(lead) {
  const time = lead.match(WHEN);
  const rest = time ? lead.slice(time[0].length) : lead;
  const isPlace = rest.length <= 20 && !/[:.,]|(?:다|요|오|에서|으로)$/.test(rest) && (time || /(?:당|실|관|층|홀|교회|로비|마당|식당|카페|센터)$/.test(rest));
  return { time: time?.[1] ?? '', place: isPlace ? rest : '', rest: isPlace ? '' : rest };
}
