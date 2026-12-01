# Planner

날마다 할 일과 루틴을 카테고리별로 체크하는 웹사이트예요. 구글 캘린더 일정도 같은 화면에서 볼 수 있어요.

- 주간·월간 달력: 날짜마다 진행 링이 있고, 다 끝내면 체크 표시로 바뀌어요
- 할 일 옆 ×로 하나씩 삭제 (반복 루틴은 그날만 지워져요), 완료한 항목은 카테고리 안에서 맨 위로 올라가요
- 카테고리는 직접 만들어요: 이름을 입력하고 색은 팔레트나 색상 선택기로 골라요. 이름을 누르면 수정, 휴지통 아이콘으로 삭제(되돌리기 가능)
- 다 끝낸 날은 끝낸 할 일의 카테고리 색 비율대로 달력 동그라미가 채워져요
- 할 일: 날짜, 시간(선택), 내일로 미루기, 삭제 후 되돌리기
- 루틴: 반복 요일을 고르면 그 요일마다 자동으로 나타나고, 체크는 날짜별로 따로 저장돼요
- 구글 캘린더(선택): 일정 보기, 할 일·루틴을 캘린더에 추가. 사이트에서 수정하거나 삭제해도 캘린더에 반영돼요
- 데이터는 지금 쓰는 브라우저에 저장돼요

---

## 1. GitHub Pages에 올리기 (웹 브라우저만으로 가능)

1. GitHub에 로그인 → 오른쪽 위 **+** → **New repository**
2. Repository name에 `planner` 입력 → **Public** 선택 → **Create repository**
3. 새 저장소 화면에서 **uploading an existing file** 클릭
4. 압축을 푼 `planner` 폴더 **안의 내용 전부**(파일 + `fonts` 폴더)를 선택해서 끌어다 놓기
   `fonts/` `index.html` `style.css` `app.js` `config.js` `manifest.webmanifest` `icon.svg` `icon-192.png` `icon-512.png` `README.md`
   - `fonts` 폴더는 **폴더째** 끌어다 놓아야 글꼴이 적용돼요 (파일만 따로 올리면 안 돼요)
5. 아래 **Commit changes** 클릭
6. 저장소의 **Settings** → 왼쪽 **Pages**
   - Source: **Deploy from a branch**
   - Branch: **main**, 폴더 **/ (root)** → **Save**
7. 1~2분 뒤 사이트 주소가 생겨요:
   **https://kimnh-cloud.github.io/planner/**
   (저장소 이름을 다르게 지었다면 `/planner/` 부분이 그 이름이 돼요)

> 휴대폰에서 이 주소를 열고 **공유 → 홈 화면에 추가**를 누르면 앱처럼 쓸 수 있어요.

---

## 2. 구글 캘린더 연결하기 (선택, 약 10분)

구글 캘린더 없이도 사이트는 동작해요. 연결하려면 내 구글 계정으로 "로그인 키(OAuth Client ID)"를 한 번 만들어야 해요.

1. https://console.cloud.google.com 접속 → 위쪽 프로젝트 선택 → **새 프로젝트** (이름 예: planner)
2. 왼쪽 메뉴 **API 및 서비스 → 라이브러리** → `Google Calendar API` 검색 → **사용**
3. **API 및 서비스 → OAuth 동의 화면** (또는 Google Auth Platform → 시작하기)
   - 앱 이름: Planner, 지원 이메일: 내 Gmail
   - 대상(User type): **외부**
   - **테스트 사용자**에 내 Gmail(`kimnh565656@gmail.com`) 추가
4. **사용자 인증 정보(클라이언트) → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID**
   - 애플리케이션 유형: **웹 애플리케이션**
   - **승인된 JavaScript 원본**에 아래 주소 추가 (끝에 `/` 없이)
     - `https://kimnh-cloud.github.io`
     - (내 컴퓨터에서 테스트할 때) `http://localhost:8000`
   - **만들기** → 나오는 **클라이언트 ID** 복사 (`....apps.googleusercontent.com`으로 끝나요)
5. GitHub 저장소에서 `config.js` 열기 → 연필(✏️) 아이콘 → 따옴표 안에 붙여넣기 → **Commit changes**

```js
window.PLANNER_CONFIG = {
  googleClientId: '1234567890-xxxx.apps.googleusercontent.com'
};
```

6. 1~2분 뒤 사이트를 새로고침 → 오른쪽 목록 위 **구글 캘린더 → 연결하기**
   - "Google에서 확인하지 않은 앱" 화면이 나오면 **고급 → Planner(으)로 이동** (내가 만든 앱이라 안전해요)
   - 권한 화면에서 **캘린더 항목을 모두 체크**

**알아 두기**
- 클라이언트 ID는 비밀번호가 아니라서 공개 저장소에 올려도 괜찮아요. 승인된 주소(내 GitHub Pages)에서만 동작해요.
- 서버가 없는 사이트라 연결은 브라우저 탭을 열어 둔 동안 약 1시간 유지돼요. 시간이 지나면 **다시 연결**을 한 번 눌러 주세요. 처음 이후에는 권한 화면 없이 바로 연결돼요.
- 앱이 "테스트" 상태여도 테스트 사용자로 등록한 본인 계정은 계속 쓸 수 있어요.

---

## 3. 데이터 저장 방식

- 카테고리·할 일·루틴·체크 기록은 **지금 쓰는 브라우저**(localStorage)에 저장돼요. 같은 노트북, 같은 브라우저로 열면 그대로 남아 있어요.
- 다른 브라우저나 기기에서는 따로 저장돼요.
- 브라우저의 "사이트 데이터 삭제"를 하면 지워져요.
- 구글 캘린더에 추가한 할 일은 캘린더에도 남아 있어요.

---

## 4. 내 컴퓨터에서 미리 보기

```bash
cd planner
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

## 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 화면 구조 |
| `style.css` | 디자인 (나눔휴먼, 라이트·다크 모드 자동) |
| `fonts/` | 나눔휴먼 글꼴 파일 (woff) |
| `app.js` | 기능: 달력, 할 일, 루틴, 카테고리, 구글 캘린더 |
| `config.js` | 구글 OAuth 클라이언트 ID 설정 |
| `manifest.webmanifest`, `icon*` | 홈 화면에 추가할 때 쓰는 앱 이름과 아이콘 |
