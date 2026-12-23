// 한글 파일(HWP 5.0)에서 글자만 문단 순서대로 읽는다
import { inflateSync } from 'fflate';

const END = 0xfffffffa; // 이 값부터는 구역 번호가 아니라 끝 표시다
const PARA_TEXT = 67;

// HWP는 여러 파일을 담은 OLE 묶음이다. '경로 -> 내용을 읽는 함수'로 돌려준다
function openOle(buffer) {
  const view = new DataView(buffer);
  const u32 = (at) => view.getUint32(at, true);
  const size = 1 << view.getUint16(30, true);
  const miniSize = 1 << view.getUint16(32, true);
  const miniLimit = u32(56);
  const at = (sector) => (sector + 1) * size;

  const tables = Array.from({ length: 109 }, (_, i) => u32(76 + i * 4));
  for (let s = u32(68), n = u32(72); s < END && n > 0; s = u32(at(s) + size - 4), n -= 1) {
    for (let i = 0; i < size / 4 - 1; i += 1) tables.push(u32(at(s) + i * 4));
  }
  const fat = tables.filter((s) => s < END).flatMap((s) => Array.from({ length: size / 4 }, (_, i) => u32(at(s) + i * 4)));

  const join = (first, table, length, slice) => {
    const parts = [];
    for (let s = first; s < END && parts.length < table.length; s = table[s]) parts.push(slice(s));
    const out = new Uint8Array(parts.length * length);
    parts.forEach((p, i) => out.set(p, i * length));
    return out;
  };
  const read = (first) => join(first, fat, size, (s) => new Uint8Array(buffer, at(s), Math.min(size, buffer.byteLength - at(s))));

  const dir = read(u32(48));
  const d = new DataView(dir.buffer);
  const mini = read(d.getUint32(116, true));
  const miniFat = new Uint32Array(read(u32(60)).buffer);
  const files = {};
  const seen = new Set();
  const walk = (i, path) => {
    const o = i * 128;
    if (o >= dir.length || seen.has(i)) return;
    seen.add(i);
    const name = path + new TextDecoder('utf-16le').decode(dir.subarray(o, o + Math.max(0, d.getUint16(o + 64, true) - 2)));
    const first = d.getUint32(o + 116, true);
    const length = d.getUint32(o + 120, true);
    walk(d.getUint32(o + 68, true), path);
    walk(d.getUint32(o + 72, true), path);
    if (dir[o + 66] === 2) {
      files[name] = () => (length >= miniLimit ? read(first)
        : join(first, miniFat, miniSize, (s) => mini.subarray(s * miniSize, (s + 1) * miniSize))).subarray(0, length);
    } else walk(d.getUint32(o + 76, true), `${name}/`);
  };
  walk(d.getUint32(76, true), '');
  return files;
}

// 문단 글자. 32보다 작은 값은 표나 그림 같은 조판 부호이고, 그중 대부분은 8글자 자리를 차지한다
function paragraph(view, start, length) {
  let text = '';
  for (let i = start; i + 1 < start + length; i += 2) {
    const c = view.getUint16(i, true);
    if (c > 31) text += String.fromCharCode(c);
    else if (c === 10 || c === 13) text += '\n';
    else if (c === 24) text += '-';
    else if (c > 24) text += ' ';
    else if (c > 0) {
      text += c === 9 ? ' ' : '';
      i += 14;
    }
  }
  return text;
}

export function readHwp(buffer) {
  const files = openOle(buffer);
  const flags = files.FileHeader()[36];
  // 암호나 배포용 잠금이 걸린 파일은 본문이 암호화되어 있다
  if (flags & 6) throw Object.assign(new Error('locked'), { code: 'locked' });
  const sections = Object.keys(files).filter((n) => /^BodyText\/Section\d+$/.test(n)).sort((a, b) => a.slice(16) - b.slice(16));
  return sections.flatMap((name) => {
    const data = flags & 1 ? inflateSync(files[name]()) : files[name]();
    const view = new DataView(data.buffer, data.byteOffset, data.length);
    const lines = [];
    for (let at = 0; at + 4 <= data.length;) {
      const head = view.getUint32(at, true);
      let length = head >>> 20;
      at += 4;
      if (length === 4095) {
        length = view.getUint32(at, true);
        at += 4;
      }
      if ((head & 1023) === PARA_TEXT) lines.push(...paragraph(view, at, length).split('\n'));
      at += length;
    }
    return lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  });
}
