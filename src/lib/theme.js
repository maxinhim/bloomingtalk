// 다크모드는 이 기기에만 저장한다. 처음에는 꺼져 있고, 휴대폰 설정은 따르지 않는다.
// 앱을 열 때는 index.html이 먼저 적용하므로 색을 바꾸면 그곳도 함께 고친다
export const isDark = () => localStorage.getItem('theme') === 'dark';

export function setDark(on) {
  localStorage.setItem('theme', on ? 'dark' : 'light');
  if (on) document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  document.querySelector('[name=theme-color]').content = on ? '#000000' : '#ffffff';
  document.querySelector('[name=color-scheme]').content = on ? 'dark' : 'only light';
}
