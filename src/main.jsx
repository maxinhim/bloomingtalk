import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles.css';
import './lib/install.js';
import App from './App.jsx';
import Install from './screens/Install.jsx';

// 설치 안내는 로그인하지 않아도 볼 수 있다
createRoot(document.getElementById('root')).render(location.pathname === '/install' ? <div id="app"><Install /></div> : <App />);
