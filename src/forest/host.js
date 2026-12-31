// 이 화면은 사랑이톡 안의 iframe에서 돈다. 서버를 부르고 다른 화면으로 옮기는 일은 바깥(src/screens/Forest.jsx)이 해 준다
export const host = window.parent === window ? null : window.parent.forestHost;
