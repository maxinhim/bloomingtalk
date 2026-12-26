// 주보(한글 파일이나 PDF)에서 '교회 광고' 칸만 읽는다. 파일은 이 기기 안에서만 열고 어디로도 보내지 않는다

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

// '1. 제목/ 내용' 줄들을 광고 하나씩으로 나눈다. 번호가 이어지지 않는 줄은 앞 광고의 내용이다
export function findNotices(lines) {
  const start = lines.findIndex((l) => /^\W*교회\s*광고\W*$/u.test(l.replace(/[^\p{L}\s]/gu, '')));
  if (start < 0) return [];
  const items = [];
  for (const line of lines.slice(start + 1)) {
    if (/^[▣■□●○◆◈❚※『]/u.test(line) || /^\W*교우\s*소식/u.test(line)) break;
    const next = line.match(/^(\d{1,2})\s*\.\s*(.+)$/);
    if (next && Number(next[1]) === items.length + 1) items.push(next[2]);
    else if (items.length) items[items.length - 1] += ` ${line}`;
  }
  return items.map((item) => {
    const [title, ...body] = item.split('/');
    return { title: title.trim(), body: body.join('/').trim() };
  });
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
