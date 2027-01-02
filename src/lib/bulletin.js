// 주보(한글 파일이나 PDF)에서 '교회 광고' 칸만 읽는다. 파일은 이 기기 안에서만 열고 어디로도 보내지 않는다
import { findDates, splitByDate } from './schedule.js';

// 한 쪽의 글자 조각을 읽는 순서의 줄로 묶는다. 두 쪽을 펼친 주보는 왼쪽과 오른쪽을 따로 읽는다
export function toLines(pieces, width, height) {
  const sides = width > height ? [0, 1] : [0];
  return sides.flatMap((side) => {
    const rows = [];
    const mine = pieces.filter((p) => p.str.trim() && (sides.length === 1 || Number(p.x >= width / 2) === side));
    for (const p of mine.sort((a, b) => b.y - a.y || a.x - b.x)) {
      const row = rows.at(-1);
      if (row && Math.abs(row.y - p.y) < p.size / 2) row.pieces.push(p);
      else rows.push({ y: p.y, pieces: [p] });
    }
    return rows.map((row) => {
      let line = '';
      let end = null;
      for (const p of row.pieces.sort((a, b) => a.x - b.x)) {
        line += (end !== null && p.x - end > p.size * 0.15 ? ' ' : '') + p.str;
        end = p.x + p.width;
      }
      return line.replace(/\s+/g, ' ').trim();
    });
  });
}

// '제목/ 내용'을 나눈다. '1/8' 같은 날짜의 빗금은 제목이 끝나는 자리가 아니다
function toItem(text) {
  const slash = text.search(/(?<!\d)\/|\/(?!\d)/);
  if (slash >= 0) {
    const title = text.slice(0, slash).trim();
    const body = text.slice(slash + 1).trim();
    // '기도회/수료식/ 1월 8일 …'처럼 날짜 앞에 빗금이 또 있으면 거기까지가 제목이다
    const more = body.match(/^([^/.]{1,30})\/\s*(?=\S)/);
    if (more && findDates(body.slice(more[0].length))[0]?.at === 0) return { title: `${title}/${more[1].trim()}`, body: body.slice(more[0].length) };
    return { title, body };
  }
  // 빗금이 없으면 날짜나 첫 문장 앞까지를 제목으로 본다
  const date = findDates(text)[0];
  if (date?.at > 1) return { title: text.slice(0, date.at).replace(/[\s:：,\-–]+$/, ''), body: text.slice(date.at) };
  if (text.length <= 60) return { title: text, body: '' };
  const end = text.search(/[.:：]\s/);
  const at = end > 0 && end < 60 ? end + 1 : text.lastIndexOf(' ', 60) + 1 || 60;
  return { title: text.slice(0, at).replace(/[\s.:：]+$/, ''), body: text.slice(at).trim() };
}

// 제목은 60자까지 올릴 수 있다. 넘치는 글은 내용으로 보낸다
const fit = ({ title, body }) => (title.length <= 60 ? { title, body } : { title: title.slice(0, 60).trim(), body: `${title.slice(60).trim()} ${body}`.trim() });

// '1. 제목/ 내용' 줄들을 광고 하나씩으로 나누고, 날짜가 여럿인 광고는 날짜마다 나눈다.
// 주보에는 번호를 거듭 쓰거나 건너뛴 곳이 있어 조금 어긋난 번호도 새 광고로 본다. 앞으로 돌아간 번호는 광고 안의 목록이다
export function findNotices(lines) {
  const start = lines.findIndex((l) => /^\W*교회\s*광고\W*$/u.test(l.replace(/[^\p{L}\s]/gu, '')));
  if (start < 0) return [];
  const texts = [];
  let last = 0;
  for (const line of lines.slice(start + 1)) {
    if (/^[▣■□●○◆◈❚※『]/u.test(line) || /^\W*교우\s*소식/u.test(line)) break;
    const next = line.match(/^(\d{1,2})\s*\.(?!\s*\d{1,2}\s*[.(])\s*(.+)$/);
    const step = next ? Number(next[1]) - last : -1;
    if (next && step <= 3 && (step > 0 || (step === 0 && /^[^/]{1,40}\/(?!\d)|^[^/]{0,39}[^/\d]\//.test(next[2])))) {
      texts.push(next[2]);
      last = Number(next[1]);
    } else if (texts.length) texts[texts.length - 1] += ` ${line}`;
  }
  const items = texts.map((text) => fit(toItem(text)));
  const split = items.flatMap(splitByDate);
  return split.length <= 40 ? split : items; // 한 주보에 40개까지 올릴 수 있다
}

// 파일 이름의 20261220이나 본문의 '2026년 12월 20일'
export function findWeek(name, lines) {
  const m = name.match(/(20\d\d)[-._]?(\d\d)[-._]?(\d\d)/) ?? lines.join('\n').match(/(20\d\d)년\s*(\d{1,2})월\s*(\d{1,2})일/);
  const date = m && [m[1], m[2].padStart(2, '0'), m[3].padStart(2, '0')].join('-');
  return date && !Number.isNaN(Date.parse(date)) ? date : null;
}

async function readPdf(data) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data, isEvalSupported: false });
  try {
    const pdf = await task.promise;
    const lines = [];
    for (let n = 1; n <= Math.min(pdf.numPages, 20); n += 1) {
      const page = await pdf.getPage(n);
      const { width, height } = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      const pieces = items.filter((i) => i.str).map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width, size: Math.hypot(i.transform[2], i.transform[3]) }));
      lines.push(...toLines(pieces, width, height));
    }
    return lines;
  } finally {
    await task.destroy();
  }
}

// 한글 파일이나 PDF의 글을 줄 단위로 읽는다
export async function readLines(file) {
  const data = await file.arrayBuffer();
  const isHwp = new Uint8Array(data, 0, 4).join() === '208,207,17,224';
  return isHwp ? (await import('./hwp.js')).readHwp(data) : readPdf(data);
}

export async function readBulletin(file) {
  const lines = await readLines(file);
  return { items: findNotices(lines), week: findWeek(file.name, lines) };
}
