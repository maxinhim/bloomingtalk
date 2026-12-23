// 화면에 안내할 수 있는 실패. code에 맞는 문구는 src/lib/format.js에 있다
export class Fail extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}
export const need = (ok, code = 'invalid', status = 400) => {
  if (!ok) throw new Fail(code, status);
};
