import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 링크 미리보기 이미지는 전체 주소가 필요하다. Vercel이 빌드할 때 배포 주소를 알려준다.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = { name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', host ? `https://${host}` : '') };

export default defineConfig({ plugins: [react(), siteUrl] });
