// 낚시의 크기와 금주의 낚시 왕. 서버와 화면이 함께 쓴다

// 10초가 되는 순간 게이지가 있던 구간(0 초록, 1 노랑, 2 빨강)마다 나올 수 있는 크기(cm). 셋째 수가 클수록 그 안에서도 큰 것이 드물다
export const SIZES = [[1, 29.9, 1.5], [30, 59.9, 2], [60, 100, 3]];
export const sizeOf = (zone) => {
  const [lo, hi, rare] = SIZES[zone];
  return Math.round((lo + (hi - lo) * Math.random() ** rare) * 10) / 10;
};
export const KING = [100, 50, 30]; // 1, 2, 3등이 받는 달란트
