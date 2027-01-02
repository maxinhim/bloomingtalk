// 한글 파일(HWPX)에서 글자와 글자 크기를 문단 순서대로 읽는다. HWPX는 XML을 담은 ZIP이다
import { strFromU8, unzipSync } from 'fflate';
import { counter } from './hwp.js';

const CODES = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
const decode = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => (name ? CODES[name] ?? all : String.fromCodePoint(hex ? parseInt(hex, 16) : +dec)));
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const HEADS = { OUTLINE: 1, NUMBER: 2, BULLET: 3 };

// 표 안의 문단은 바깥 문단 안에 들어 있다. 문단이 시작된 차례대로 늘어놓는다
function readSection(xml, shapes, number, sizes) {
  const lines = [];
  const open = [];
  let inText = false;
  for (const [all, tag, name] of xml.matchAll(/<(\/?(?:[\w-]+:)?([\w-]+)[^>]*)>|[^<]+/g)) {
    const now = open.at(-1);
    if (!tag) {
      if (inText && now) {
        now.text += decode(all);
        now.count[now.size] = (now.count[now.size] ?? 0) + all.trim().length;
      }
    } else if (name === 'p') {
      if (tag[0] === '/') open.pop();
      else if (!tag.endsWith('/')) {
        open.push({ text: '', size: 0, count: {}, shape: shapes[attr(tag, 'paraPrIDRef')] });
        lines.push(open.at(-1));
      }
    } else if (name === 'run' && now && tag[0] !== '/') now.size = sizes[attr(tag, 'charPrIDRef')] ?? 0;
    else if (name === 't') inText = tag[0] !== '/' && !tag.endsWith('/');
    else if (inText && now && tag[0] !== '/') now.text += { lineBreak: '\n', tab: ' ', nbSpace: ' ', fwSpace: ' ', hyphen: '-' }[name] ?? '';
  }
  return lines.flatMap(({ text, shape, count }) => {
    const size = Number(Object.keys(count).sort((a, b) => count[b] - count[a])[0] ?? 0); // 가장 많은 글자에 쓰인 크기
    return ((shape?.type && text.trim() ? number(shape.type, shape.level, shape.list) : '') + text).split('\n').map((t) => ({ text: t, size }));
  });
}

// { text, size } 줄로 돌려준다
export function readHwpx(buffer, heads = false) {
  const files = unzipSync(new Uint8Array(buffer), { filter: (f) => /^(?:Contents\/(?:header|section\d+)|META-INF\/manifest)\.xml$/.test(f.name) });
  if (files['META-INF/manifest.xml'] && /encryption-data/.test(strFromU8(files['META-INF/manifest.xml']))) throw Object.assign(new Error('locked'), { code: 'locked' });
  const sections = Object.keys(files).filter((n) => n.startsWith('Contents/section')).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
  if (!sections.length) throw new Error('not hwpx');
  const shapes = {};
  const sizes = {};
  const header = files['Contents/header.xml'] ? strFromU8(files['Contents/header.xml']) : '';
  for (const [tag] of header.matchAll(/<(?:\w+:)?charPr\s[^>]*>/g)) sizes[attr(tag, 'id')] = Number(attr(tag, 'height') ?? 0) / 100;
  if (heads) for (const [all, id] of header.matchAll(/<(?:\w+:)?paraPr\s[^>]*?\bid="(\d+)"[\s\S]*?<\/(?:\w+:)?paraPr>/g)) {
    const heading = all.match(/<(?:\w+:)?heading\s[^>]*>/)?.[0] ?? '';
    shapes[id] = { type: HEADS[attr(heading, 'type')], level: Number(attr(heading, 'level') ?? 0), list: attr(heading, 'idRef') };
  }
  const number = counter();
  return sections.flatMap((n) => readSection(strFromU8(files[n]), shapes, number, sizes)).map((l) => ({ ...l, text: l.text.replace(/\s+/g, ' ').trim() })).filter((l) => l.text);
}
