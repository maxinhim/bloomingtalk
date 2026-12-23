# 사랑이톡 (사톡, SAtalk)

사랑이 꽃피는교회 교인용 웹 앱입니다. 아침묵상, 감사일기, 물건나눔을 올리고 좋아요와 댓글로 소통합니다.
React(Vite)로 만들었고, 데이터와 로그인은 Supabase, 배포는 Vercel을 씁니다.

## 배포 순서

### 1. Supabase

1. 새 프로젝트를 만듭니다. 지역은 서울(Northeast Asia)을 권합니다.
2. **SQL Editor**에 [`supabase/schema.sql`](supabase/schema.sql) 전체를 붙여넣고 한 번 실행합니다.
3. **Authentication**의 Email 설정에서 **Confirm Email**을 끕니다.
   Supabase 기본 메일은 프로젝트 팀원에게만 발송되어, 켜 두면 교인이 가입을 마칠 수 없습니다. 대신 관리자가 앱에서 직접 승인합니다.
4. **Connect** 창에서 Project URL과 Publishable key(`sb_publishable_...`)를 확인합니다.

### 2. Vercel

1. 이 저장소를 Import합니다. Framework는 Vite로 자동 인식됩니다.
2. 환경 변수 두 개를 넣고 배포합니다.
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`

비밀 키(`sb_secret_...`)는 이 앱에 필요 없습니다. Vercel에도 넣지 마세요.

### 3. 첫 관리자

1. 배포된 주소에서 본인 계정으로 가입합니다.
2. [`supabase/make-admin.sql`](supabase/make-admin.sql)의 이메일을 바꿔 SQL Editor에서 실행합니다.
3. 앱의 **내 정보 > 교인 관리**에서 교인을 승인합니다.

## 매주 할 일

관리자로 로그인해 **아침묵상 > 새 주차 게시판 만들기**에서 날짜, 제목, 성경 구절과 설교 요약·성경 본문을 붙여넣습니다.
요약은 아래 형식으로 적으면 대지별로 나뉘어 보입니다.

```
여는 문단

1. 첫째 대지 제목 (1-6절)
답: 한 줄 답
- 내용
적용: 적용할 점
```

설교 내용은 이 저장소에 올리지 않습니다. 저장소가 공개되어 있으면 누구나 볼 수 있습니다.

## 권한

접근 권한은 화면이 아니라 데이터베이스(RLS)에서 막습니다.

- 승인된 교인만 글, 댓글, 사진을 볼 수 있습니다.
- "나만 보기" 글은 쓴 사람만 앱에서 볼 수 있습니다. Supabase 대시보드 접근 권한이 있는 사람은 데이터베이스에서 볼 수 있습니다.
- 관리자는 주차별 게시판을 만들고, 교인을 승인·차단하고, 공개된 글과 댓글을 삭제할 수 있습니다.

## 아직 없는 것

- 비밀번호 재설정: 교인에게 메일을 보내려면 Supabase에 별도 메일 발송 서비스(SMTP)를 연결해야 합니다.

## 로컬 실행

`.env.example`을 `.env.local`로 복사해 값을 채운 뒤 실행합니다.

```
npm install
npm run dev
```
