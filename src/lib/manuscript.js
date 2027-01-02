// 설교문(한글 파일이나 PDF)에서 날짜, 제목, 부제, 성경 구절과 본문을 읽고 요약을 만든다.
// 파일은 이 기기 안에서만 열고, 설교문 전체는 어디로도 보내지 않는다
import { findWeek, readLines } from './bulletin.js';
import { INTRO, isPart, joiner, MAIN, summarizeSermon } from './summary.js';

// PDF에서 벌어진 '2026 년', '2 편'을 붙인다
const tighten = (line) => line.replace(/(\d)\s+(?=[년월일장편절])/g, '$1').replace(/\s+([?!.,])/g, '$1').trim();
const isPageNumber = (line) => /^[-–]\s*\d+\s*[-–]$/.test(line);

// '제목 : …'처럼 이름표가 붙은 줄
function labelled(lines, names) {
  const label = new RegExp(`^(?:${names})\\s*[:：]\\s*(.+)$`);
  for (const line of lines) {
    const m = line.match(label);
    if (m) return m[1].trim();
  }
  return '';
}

// 절 번호는 '3 …', '[3] …', '(3) …', '3절 …' 어느 것이든 읽는다
const VERSE = /^(?:(\d{1,3})\s+|[[(〔［]\s*(\d{1,3})\s*[\])〕］]\s*|(\d{1,3})절\s*)(?=[가-힣“"‘'])(.+)$/;
const readVerse = (line) => {
  const m = line.match(VERSE);
  return m && { number: Number(m[1] ?? m[2] ?? m[3]), text: m[4] };
};

// 서론 앞에 한 절씩 적힌 성경 본문. 절 번호가 이어지지 않는 줄은 앞 절에서 넘어온 글이다
function findScripture(lines, passage, join) {
  const end = lines.findIndex((l) => INTRO.test(l) || MAIN.test(l));
  const head = lines.slice(0, end < 0 ? undefined : end);
  const start = Number(passage.match(/\d\s*[장편:]\s*(\d{1,3})/)?.[1]); // '1장 3-4절'이면 3절부터다
  const exact = head.findIndex((l) => readVerse(l)?.number === start);
  const first = exact >= 0 ? exact : head.findIndex(readVerse);
  if (first < 0) return '';
  const verses = [];
  for (const line of head.slice(first)) {
    const verse = readVerse(line);
    if (verse && (!verses.length || verse.number === verses.at(-1).number + 1)) verses.push(verse);
    else if (end < 0) break; // 본문이 어디서 끝나는지 모르면 넘어온 글인지 설교인지 알 수 없다
    else verses.at(-1).text = join(verses.at(-1).text, line);
  }
  return verses.map((v) => `${v.number} ${v.text}`).join('\n');
}

// 가장 많은 글자에 쓰인 크기가 본문 크기다. 그보다 뚜렷이 크면 제목으로 본다
function markBig(rows) {
  const count = {};
  for (const { text, size } of rows) count[Math.round(size * 2) / 2] = (count[Math.round(size * 2) / 2] ?? 0) + text.length;
  const body = Number(Object.keys(count).sort((a, b) => count[b] - count[a])[0]);
  return rows.map((r) => ({ ...r, big: body > 0 && r.size >= body * 1.1 }));
}

// PDF는 긴 제목과 성경 구절도 여러 줄로 끊긴다. 글자 크기와 빈 줄을 보고 다시 잇는다
function mend(rows, join) {
  const out = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = { ...rows[i] };
    if (row.big && /^\d{1,2}\s*[.)]/.test(row.text)) {
      while (rows[i + 1]?.big && !/[.!?]$|절\s*\)$/.test(row.text) && !/^\d{1,2}\s*[.)]/.test(rows[i + 1].text) && !isPart(rows[i + 1].text)) {
        i += 1;
        row.text = join(row.text, rows[i].text);
      }
    } else if (!row.big && readVerse(row.text)) {
      let to = i + 1;
      while (to < rows.length && !rows[to].gap && !rows[to].big && !readVerse(rows[to].text)) to += 1;
      const more = rows.slice(i + 1, to);
      // 구절 뒤에 빈 줄 없이 설교가 이어지면 어디까지가 구절인지 알 수 없어 그대로 둔다
      if (more.length <= 6 && !more.some((r) => /[.!?]["”'’)]*$/.test(r.text))) {
        more.forEach((r) => { row.text = join(row.text, r.text); });
        i = to - 1;
      }
    }
    out.push(row);
  }
  return out;
}

// raw: { text, size, gap } 줄. 찾지 못한 칸은 빼고 돌려준다
export function parseManuscript(name, raw) {
  const pdf = /\.pdf$/i.test(name);
  const read = markBig(raw.filter((l) => !isPageNumber(l.text)).map((l) => ({ ...l, text: tighten(l.text.replace(/^• /, '')) })));
  // 한글 파일의 줄은 문단이라 낱말이 잘리지 않는다
  const join = pdf ? joiner(read.map((l) => l.text)) : (a, b) => `${a} ${b}`;
  const rows = pdf ? mend(read, join) : read;
  const lines = rows.map((l) => l.text);
  const head = lines.slice(0, 15);
  const title = labelled(head, '설교\\s*제목|제\\s*목').slice(0, 100);
  // 이름표가 없으면 '고린도후서 1장 3-4절'처럼 장절만 적힌 줄을 본다
  const passage = (labelled(head, '성경\\s*(?:구절|본문|말씀)?|본\\s*문(?:\\s*말씀)?|말씀')
    || (title && head.find((l) => /^[가-힣]{1,7}\s*\d{1,3}\s*(?:[장편]|:)\s*\d[\d\s–~,-]*절?$/.test(l))) || '').slice(0, 60);
  const scripture = findScripture(lines, passage, join);
  const found = {
    preached_on: findWeek(name, head.map((l) => l.replace(/(월\s*\d{1,2})\s*\([^)]*\)\s*일?/, '$1일'))),
    title,
    subtitle: labelled(head, '부제').slice(0, 100),
    passage,
    scripture,
    summary: title || passage ? summarizeSermon(rows, title, { join, scripture: scripture.replace(/\s/g, '') }) : '',
  };
  return Object.fromEntries(Object.entries(found).filter(([, v]) => v));
}

export const readManuscript = async (file) => parseManuscript(file.name, await readLines(file, true));
