# Bazaar — 자선 바자회 실시간 경매

[![CI](https://github.com/park-gwimong/bazaar/actions/workflows/ci.yml/badge.svg)](https://github.com/park-gwimong/bazaar/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**한국어** · [English](README.en.md)

**Bazaar**는 사내·동호회 자선 바자회를 위한 **모바일 친화 실시간 경매 앱**입니다.
참가자는 휴대폰으로 접속해 입찰하고, 운영자는 관리자 화면에서 물품을 한 개씩 경매에 올립니다.
React 프론트엔드와 Node.js 서버를 하나의 앱 이미지로 실행하며, SQLite를 사용해 별도 데이터베이스 서버가 필요 없습니다.
운영 환경에서는 Caddy를 함께 실행해 HTTPS와 인증서 자동 갱신을 제공합니다.

서비스 이름은 **Bazaar**, 패키지·도메인·API 등 기술 식별자는 `bazaar`로 표기합니다. ‘바자회’는 행사 자체를 설명할 때 사용합니다.

## 화면

| 홈 (행사 시작 전) | 운영 화면 (경매 진행) |
| --- | --- |
| ![행사 시작 전 홈 화면: 시작까지 남은 시간과 참여자·기부자 등록 버튼](docs/screenshots/home.png) | ![운영 화면: 경매 중인 물품의 현재 최고가와 남은 시간, 대기 중인 물품 목록](docs/screenshots/admin.png) |

| 기부 물품과 좋아요 | 실시간 경매 |
| --- | --- |
| <img src="docs/screenshots/items-mobile.png" width="300" alt="모바일 기부 물품 화면: 물품 카드와 좋아요한 사람 표시"> | <img src="docs/screenshots/auction-mobile.png" width="300" alt="모바일 경매 화면: 현재 최고가, 남은 시간, 입찰 금액 입력"> |

화면의 행사명·이름·물품은 모두 가상의 예시입니다.

## 한눈에 보기

- **설치가 간단합니다.** Docker 이미지 하나와 SQLite 파일 하나로 실행합니다.
- **참가자는 앱 설치 없이** 휴대폰 브라우저에서 이름과 4자리 PIN으로 참여합니다.
- **실시간입니다.** 입찰, 순위, 타이머, 누적 기부금이 모든 화면에 바로 반영됩니다.
- **행사 전 과정을 다룹니다.** 기부자·물품 등록 → 경매 진행 → 낙찰 내역과 입금 확인·정산표까지 이어집니다.
- **로그인 없이 써 볼 수 있습니다.** 실행 후 `/demo/`에서 가상 데이터로 등록·입찰·정산 흐름을 체험합니다.

## 주요 기능

**기부자·참가자**

- 행사 시작 전부터 본인이 직접 등록: 참여자 또는 기부자를 선택하고 이름 + 4자리 PIN 설정
- 기부자 등록 시 자체 기부 / 바자회 지정 기부처 기부 선택. 자체 기부만 본인 입금 계좌 입력
- 같은 이름·PIN으로 다른 기기에서 로그인, 내 정보에서 본인 기부 방식·계좌 수정
- 기부자도 같은 계정으로 경매 참여, 참여자는 내 정보에서 기부자 등록 추가 가능
- **홈 · 기부 물품 · 낙찰 내역 · 경매**를 메인 메뉴로 제공하며, 행사 시작 시 로그인한 참가자의 홈은 경매 화면으로 자동 전환 (물품·낙찰 내역 화면은 유지)
- 기부자로 등록한 계정은 **기부 물품 → 내 기부 물품 → 물품 등록**에서 물품명·시작가·분류·설명·사진(최대 5장)을 직접 등록하고 경매 상태 확인. 경매 순서에 오르기 전(등록 완료 상태)까지는 본인 물품을 직접 수정·삭제
- 로그인한 참가자는 기부 물품 카드의 하트(🤍/❤️)로 좋아요를 누르고, **기부 물품 → 좋아요한 물품**에서 좋아요한 물품만 모아보기. 카드에는 SNS처럼 겹친 프로필과 "회원님, ○○님 외 N명이 좋아합니다"가 표시되고, 누르면 좋아요한 사람 전체 목록을 볼 수 있음(로그인 없이도 공개)
- 분류 드롭다운, 천 단위 쉼표가 있는 금액 입력, 사진 여러 장 선택·미리 보기·삭제·대표 사진 지정, 작성 중 이탈 확인
- 물품 상세 화면(`/items/번호`): 사진 갤러리, 설명 전문, 좋아요, 경매 상태
- 실시간 입찰과 순위, 시작까지 남은 **총 시간·분** 및 실제 시작 예정 일시 표시 (예: 총 72시간 30분). 1시간 미만과 경매 타이머는 분·초 표시
- 내 낙찰 내역, 입금처별 금액과 계좌 확인 (자체 기부는 기부자별, 기부처 기부는 공통 계좌로 합산)
- 명예의 전당: 쇼핑왕(낙찰 금액) · 기부왕(기부 물품 낙찰액)
- 모바일 하단 메뉴, 안전 영역 여백, 화면 키보드에 맞춘 팝업, 터치 입력·시스템 폰트 지원
- 실제 화면과 같은 컴포넌트로 구성한 공개 사용자 가이드와 샘플 체험

**운영자** (`/admin`)

- 기부자 등록·수정·검색: 이름 → 자체 기부 / 기부처 기부 선택. 자체 기부만 은행·계좌번호·예금주 입력
- 기존 기부자의 본인 계정 연결·해제 (동일한 이름만으로 자동 연결하지 않음)
- 바자회 지정 기부처와 공통 계좌를 **운영 설정**에서 한 번 등록. 기부처 기부자는 추가 입력 없이 공통 설정 사용
- 물품 등록 시 기부자 선택 (기존 물품·CSV 기부자 자동 연결)
- 물품 등록·수정·삭제, 사진 첨부, CSV 일괄 등록
- 경매 진행: 다음 순서 지정 → 시작 → 자동 마감 (+30초 연장, 즉시 종료, 재경매)
- 정산: 참가자별·물품별 수동 입금 확인과 취소, 일부 입금·확인 시각, 미입금자 필터, 정산표 CSV 내려받기
- 행사명·시작 시간·경매 시간·최소 인상폭 설정
- 참가자 PIN 초기화

## 빠른 시작

Docker와 Docker Compose가 필요합니다. 저장소 루트에서 실행하세요.

```bash
cp .env.example .env
# .env 파일을 열어 ADMIN_PASSWORD 를 설정하세요 (필수)

docker compose up --build -d
```

- 참가자 화면: <http://localhost:3000>
- 관리자 화면: <http://localhost:3000/admin>
- 사용자 가이드: <http://localhost:3000/guide>
- 샘플 체험: <http://localhost:3000/demo/>

PowerShell에서도 같은 명령을 사용할 수 있으며, `.env` 복사는 `Copy-Item .env.example .env`로 실행할 수 있습니다.

> `ADMIN_PASSWORD`가 비어 있거나 `admin1234` 같은 알려진 기본값이면 서버가 시작을 거부합니다.

릴리스된 이미지를 바로 실행할 수도 있습니다. 태그 목록은 [Releases](https://github.com/park-gwimong/bazaar/releases)에서 확인합니다.

```bash
docker run -d --name bazaar -p 3000:3000 -v bazaar_data:/data \
  -e ADMIN_PASSWORD='추측하기-어려운-비밀번호' ghcr.io/park-gwimong/bazaar:latest
```

### 환경 변수

| 변수 | 필수 | 설명 |
| --- | --- | --- |
| `ADMIN_PASSWORD` | ✅ | 관리자 화면 비밀번호 |
| `SESSION_SECRET` | | 세션 쿠키 서명 키. 비워두면 최초 실행 시 임의로 생성해 DB에 보관합니다 |
| `EVENT_TITLE` | | 행사명 초깃값 (관리자 화면에서 변경 가능) |
| `PORT` | | docker compose가 여는 호스트 포트 (기본 3000) |
| `TRUST_PROXY` | | 서버를 단일 프록시 뒤에서만 실행할 때 `1`. `deploy/compose.yml`이 설정하며, 기본 로컬 Compose에서는 사용하지 않음 |

데이터(SQLite DB, 물품 사진)는 `bazaar_data` 볼륨의 `/data`에 저장됩니다.

HTTPS를 붙여 서버에 배포하는 방법과 운영 명령은 [deploy/README.md](deploy/README.md)를 참고하세요.

## 사용자 가이드와 샘플 체험

- **사용자 가이드** (`/guide`): 등록·로그인, 기부자별 기부 방식, 물품 등록, 입찰, 낙찰·입금 확인과 FAQ. 로그인 없이 공유할 수 있습니다.
- **샘플 체험** (`/demo/`): 가상 기부 방식 선택, 물품·사진 등록, 2분 경매 입찰, 마감 결과, 입금 확인 전후를 연습합니다.

| 체험 단계 | 경로 |
| --- | --- |
| 기부 방식 선택 | `/demo/#donor` |
| 샘플 물품·등록 | `/demo/#items` |
| 입찰과 마감 결과 | `/demo/#auction` |
| 낙찰 내역·입금 확인 전후 | `/demo/#history` |

샘플은 실제 API·실시간 연결·DB를 사용하지 않고 브라우저 메모리 안에서만 작동합니다. 실제 계정 등록이나 입찰·송금이 발생하지 않으며, 페이지를 떠나거나 새로고침하면 초기화됩니다. 물품 카드·등록 필드·입찰 폼·낙찰 내역은 실제 화면의 공유 컴포넌트를 사용합니다.
체험 단계 사이에서는 입력과 결과를 유지하며, **체험 처음부터**로 초기화할 수 있습니다. 샘플 계좌는 송금할 수 없는 예시이고 복사 버튼을 제공하지 않습니다.

## 행사 준비·진행·정산 순서

1. **운영 설정**에서 행사 정보, 바자회 지정 기부처와 공통 입금 계좌, 경매 시간·최소 인상폭을 저장합니다.
2. 홈 주소를 공유하면 기부자·참여자가 직접 등록할 수 있습니다. 기부자는 자체 기부만 개인 계좌를 입력하고, 지정 기부처 기부는 선택만으로 등록합니다. 이후 **기부 물품 → 내 기부 물품 → 물품 등록**에서 본인의 물품과 사진을 등록합니다. 기부자는 자동 연결되며 등록한 물품은 공개·운영자 목록에 바로 반영됩니다. 운영자는 **물품 · 경매**에서 대신 등록하거나 CSV로 가져올 수도 있습니다.
3. 기존 등록 기부자가 직접 관리하려면 본인이 먼저 **참여자로 등록**한 뒤, 운영자가 **기부자 → 계정 연결**에서 본인 계정을 연결합니다. 연결 후에는 기존 기부 물품 조회·새 물품 등록과 기부 방식·계좌 수정을 할 수 있습니다. **운영 설정 → 바자회 시작**을 누르면 로그인한 참가자의 홈이 즉시 경매 화면으로 바뀝니다. 물품·낙찰 내역을 보고 있다면 해당 화면을 유지하고, **홈** 또는 **경매**로 이동하면 경매에 참여할 수 있습니다. 행사 중에도 **내 기부 물품**에서 물품을 등록할 수 있습니다.
4. 물품마다 **다음 순서로** → **경매 시작**. 시간이 끝나면 자동으로 낙찰됩니다.
5. 모두 끝나면 **바자회 종료**. 참가자 화면이 종료 안내로 바뀌고, 낙찰자는 내역과 계좌를 계속 볼 수 있습니다.
6. **참가자 · 정산**에서 입금처별 계좌와 실제 입금 내역을 대조한 뒤 물품별 **입금 확인** 또는 **전체 입금 확인**을 누릅니다. 전체 확인 시 각 계좌의 금액을 다시 확인합니다. **확인 취소**로 되돌릴 수 있으며, 기부 방식·계좌·확인 시각·미입금액은 정산표에도 반영됩니다. 은행 거래를 자동 조회하거나 송금하는 기능은 아닙니다.

참가자의 **낙찰 내역** 화면에는 자체 기부 물품은 기부자별로, 기부처 기부 물품은 바자회 지정 기부처로 합산해 계좌와 남은 입금액을 안내합니다. 각 물품의 기부자 이름은 그대로 표시합니다. 계좌는 공개 물품 목록과 공개 상태에 포함되지 않습니다. **내 정보** 팝업은 기부자 정보와 로그인 이름만 관리합니다. 로그인 이름을 변경해도 연결된 본인 기부자 정보는 유지되며, 다음 로그인부터 새 이름과 기존 PIN을 사용합니다.

### 화면 경로

| 경로 | 화면 | 접근 |
| --- | --- | --- |
| `/` | 홈, 행사 시작 후 로그인한 참가자에게 경매 표시 | 공개 |
| `/items` | 전체 기부 물품 | 공개 |
| `/items/mine` | 본인 기부 물품·등록 | 로그인 필요, 등록은 연결된 기부자만 |
| `/history` | 본인 낙찰 내역·입금 안내 | 로그인 필요 |
| `/auction` | 경매 대기·진행·결과 | 로그인 필요 |
| `/guide` | 사용자 가이드·FAQ | 공개 |
| `/demo/` | 독립 샘플 체험 | 공개 |
| `/admin` | 운영자 로그인·관리 | 관리자 인증 필요 |

개인 화면에 직접 접속해 로그인하면 해당 화면에서 이어서 확인할 수 있습니다. 샘플·가이드는 실제 행사 상태나 로그인 여부와 무관하게 사용할 수 있습니다.

### CSV 형식

관리자 화면의 **CSV 양식** 링크에서 예시 파일을 받을 수 있습니다.

```csv
name,category,donator,start_price,description
텀블러,생활,홍길동,5000,새 상품입니다
```

`description`은 생략할 수 있습니다. 한 행이라도 잘못되면 전체가 등록되지 않으며, 몇 번째 행이 문제인지 알려줍니다. 기존 기부자의 방식·계좌는 유지되며, 새 이름은 ‘기부 정보 미설정’으로 등록됩니다.

## 경매 규칙

- 한 번에 한 물품만 경매합니다.
- 첫 입찰은 시작가 이상, 이후 입찰은 **현재 최고가 + 최소 인상폭** 이상이어야 합니다.
- 마감 5초 이내에 입찰이 들어오면 마감이 5초 연장됩니다.
- 재경매: 새 낙찰자가 나오면 이전 낙찰은 무효가 됩니다. 재경매가 유찰되면 이전 낙찰이 유지됩니다.
- 누적 기부금, 순위, 정산은 물품별 **유효한 마지막 낙찰**만 집계합니다.
- 모든 입찰 기록은 DB(`bids` 테이블)에 남습니다.

## 프로젝트 구조

```
├── backend/                  # Node.js + Express + Socket.IO + SQLite
│   ├── src/
│   │   ├── server.js         # 진입점 (포트 리슨)
│   │   ├── app.js            # 앱 조립 (테스트에서도 사용)
│   │   ├── config.js         # 환경 변수 로드·검증
│   │   ├── constants.js      # 상태값, 경매 규칙 상수
│   │   ├── db/               # DB 연결, 스키마 마이그레이션
│   │   ├── models/           # 데이터 접근·업무 규칙 (settings, users, donors, items, auctions, settlement)
│   │   ├── routes/           # REST API (public, user, admin)
│   │   ├── middleware/       # 인증, 오류 처리, 로그인 시도 제한
│   │   ├── realtime/         # 상태 스냅샷, WebSocket 브로드캐스트
│   │   ├── jobs/             # 경매 자동 마감
│   │   ├── storage/          # 물품 사진 저장
│   │   └── utils/            # 오류 타입, CSV, 해시
│   └── test/                 # node:test 기반 테스트
├── frontend/                 # React + Vite + Tailwind CSS
│   ├── public/               # 로컬 폰트와 체험용 SVG 이미지
│   └── src/
│       ├── App.jsx           # 실제 앱·가이드·샘플의 독립 진입 및 지연 로딩
│       ├── LiveApp.jsx       # 실제 행사 상태·로그인·참가자/관리자 화면
│       ├── api/              # REST 클라이언트
│       ├── hooks/            # 서버 동기화, 카운트다운, 모바일 Visual Viewport
│       ├── lib/              # 소켓, 포맷, 정산 그룹, 이미지 축소, 독립 샘플 데이터
│       ├── pages/            # 홈, 물품, 낙찰 내역, 경매, 관리자, 가이드, 샘플
│       └── components/
│           ├── common/       # Form, Dropdown, WonInput, 사진 입력, Modal, Toast
│           ├── landing/      # 등록·로그인 폼, 물품 카드, 선물 일러스트
│           ├── auction/      # 입찰, 낙찰/입금 안내, 본인 물품, 프로필, 랭킹
│           ├── learning/     # 사용자 가이드·샘플 체험 공통 화면
│           └── admin/        # 기부자, 물품·경매, 참가자·정산, 운영 설정
├── docs/screenshots/         # README용 화면 캡처
├── deploy/                   # 운영 Compose, Caddyfile, 환경 예시, 배포·백업 안내
├── .github/                  # CI·배포·릴리스 워크플로, 이슈·PR 양식, Dependabot
├── Dockerfile                # 멀티 스테이지 빌드 (프론트 빌드 → 단일 런타임 이미지)
├── docker-compose.yml
├── DESIGN.md                 # 시각 기준과 공통 컴포넌트
├── UX-CONTRACT.md            # 권한, 화면 흐름, 입력·오류·복구 동작
├── premium-ui.json           # UI 점검 도구 설정 (UX-CONTRACT.md와 검사 명령 연결)
├── README.en.md              # 영문 소개
├── CONTRIBUTING.md           # 기여 안내
├── CODE_OF_CONDUCT.md        # 행동 강령
├── SECURITY.md               # 취약점 제보 방법
├── CHANGELOG.md              # 변경 이력
└── LICENSE
```

### 동작 방식

- **상태는 서버가 기준입니다.** 변경이 생길 때마다 서버가 전체 스냅샷을 WebSocket으로 내려보내고, 클라이언트는 그대로 화면에 반영합니다.
  접속이 끊겼다 돌아오거나 화면을 다시 켜면 최신 상태를 다시 받아옵니다.
- **WebSocket은 수신 전용입니다.** 입찰을 포함한 모든 동작은 세션 쿠키로 인증되는 REST API를 거치므로, 다른 사람 이름으로 입찰할 수 없습니다.
- **타이머는 서버 시계 기준입니다.** 응답에 포함된 서버 시각으로 기기 시계 오차를 보정합니다.
- **예정 시간과 행사 상태는 별개입니다.** 카운트다운이 0이 되면 운영진의 시작을 기다립니다. 실제 홈의 경매 전환은 서버의 행사 상태를 따릅니다.
- **샘플과 가이드는 독립적입니다.** 실제 앱을 지연 로딩으로 분리해 두 경로에서 운영 API와 Socket.IO를 실행하지 않습니다. 샘플의 시간·입찰·낙찰 상태는 브라우저 안의 연습용 데이터입니다.
- **스키마 변경은 마이그레이션으로** 관리합니다 (`backend/src/db/migrations.js`). 기존 DB는 서버 시작 시 자동으로 올라갑니다.

### API 요약

| 구분 | 엔드포인트 |
| --- | --- |
| 공개 | `GET /api/public/state` · `GET /api/public/items` · `GET /api/public/items/:id/likers` · `GET /api/public/ranking` · `POST /api/public/register` · `POST /api/public/login` · `POST /api/public/enter` (기존 클라이언트 호환) · `POST /api/public/logout` |
| 본인 계정 | `GET/POST/PUT /api/user/donor` · `GET/POST /api/user/items` · `PUT/DELETE /api/user/items/:id` (연결된 기부자만) · `GET /api/user/items/liked` · `PUT/DELETE /api/user/items/:id/like` · `POST /api/user/bids` · `GET /api/user/history` · `PUT /api/user/name` |
| 관리자 | `POST /api/admin/login` · `PUT /api/admin/bazaar/status` · `PUT /api/admin/settings` · `/api/admin/donors…` · `/api/admin/items…` · `/api/admin/auction/{standby,start,close,extend}` · `/api/admin/users…` · `PUT /api/admin/settlement/:auctionId/paid` · `GET /api/admin/export/settlement.csv` |

WebSocket 이벤트(서버 → 클라이언트): `auction:snapshot`, `settings:update`, `settlement:update` (개인정보 없이 정산 내역 재조회 안내), `items:update` (공개·본인·관리자 물품 목록 재조회 안내)

## 개발

Node.js 22 이상이 필요합니다. 저장소 루트에서 의존성을 설치합니다.

```bash
npm --prefix backend ci
npm --prefix frontend ci
```

터미널 두 개에서 각각 실행합니다. 루트 `.env`가 있으면 개발 모드에서도 해당 설정을 읽습니다.

```bash
# 백엔드 (http://localhost:3000) — 개발 모드의 관리자 비밀번호 기본값은 admin1234
npm --prefix backend run dev

# 프론트엔드 (http://localhost:5173, /api·/uploads·/socket.io는 백엔드로 프록시)
npm --prefix frontend run dev
```

로컬 Docker 앱이 이미 3000 포트를 사용 중이라면 개발용 백엔드를 같은 포트에서 중복 실행하지 마세요.
Windows PowerShell 실행 정책으로 `npm`이 차단되면 `npm.cmd`를 사용합니다.

검증:

```bash
npm --prefix backend run lint
npm --prefix backend test
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
docker build -t bazaar:check .
```

Node.js를 설치하지 않고 Docker로 테스트하려면:

```bash
docker run --rm -v "${PWD}/backend:/app" -v /app/node_modules -w /app node:22-alpine sh -c "npm ci && npm test"
```

`node_modules`를 별도 컨테이너 볼륨으로 분리해 Windows와 Linux의 SQLite 네이티브 모듈이 섞이지 않게 합니다.
GitHub Actions도 같은 검사(린트, 백엔드·프론트엔드 테스트, 프론트엔드 빌드, Docker 이미지 빌드)를 실행합니다.

## 이전 버전에서 올리기

- 먼저 DB와 물품 사진을 백업합니다. 방법은 [배포·백업 안내](deploy/README.md#데이터-백업)를 참고하세요.
- 기존 `bazaar_data` 볼륨은 그대로 사용할 수 있습니다. 서버가 시작하면서 스키마를 자동으로 올립니다. 스키마 버전은 `backend/src/db/migrations.js`의 마이그레이션 개수와 같습니다.
- 기존 물품의 기부자 이름과 낙찰·입금 확인 기록을 보존합니다. 이름만 있는 기부자는 **기부자 → 수정**에서 방식을 선택하세요. 기부처 기부의 입금 정보는 **운영 설정 → 바자회 지정 기부처**를 사용하며 이전 개별 기부처 입력값은 사용하지 않습니다. 자체 기부자의 계좌는 유지됩니다.
- 소스 위치가 `src/backend`, `src/frontend`에서 `backend`, `frontend`로 바뀌었습니다.
- 이제 `.env`에 `ADMIN_PASSWORD`가 반드시 있어야 합니다.
- 기존 PIN이 있는 계정은 그대로 로그인합니다. PIN 도입 전 데이터나 운영진이 PIN을 초기화한 계정만 다음 로그인에서 새 PIN을 설정합니다.
- 행사명과 바자회 지정 기부처·공통 계좌는 **운영 설정**, 기부 방식·자체 기부 계좌는 **기부자**에서 입력하세요. `BENEFICIARY`와 `BANK_*` 환경 변수는 사용하지 않습니다.
- 세션 서명 키와 DB를 유지하면 일반 업데이트에서 세션을 유지할 수 있습니다. 서명 키나 접속 도메인이 달라졌다면 다시 로그인합니다.

개발용 데이터를 완전히 초기화할 때만 다음 명령을 사용합니다. 볼륨의 DB와 사진이 삭제되므로 운영 서버 업데이트에는 사용하지 않습니다.

```bash
docker compose down -v
```

## 문제 해결

- **서버가 바로 종료됩니다** → `docker compose logs app`을 확인하세요. 대부분 `ADMIN_PASSWORD` 미설정입니다.
- **참가자가 PIN을 잊었습니다** → 관리자 화면 **참가자 · 정산 → PIN 초기화** 후 본인이 바로 다시 입장하게 하세요.
- **PIN을 5번 틀려 잠겼습니다** → 5분 뒤 풀립니다.
- **기부자인데 내 물품이 보이지 않습니다** → 운영진이 기존 기부자에 본인 계정을 연결했는지 확인하세요. 동일한 이름만으로는 자동 연결되지 않습니다.
- **입금했는데 ‘입금 전’으로 표시됩니다** → 운영진의 수동 입금 확인이 필요합니다.
- **샘플에서 등록한 물품이 실제 목록에 없습니다** → 샘플은 독립 연습용이며 새로고침·페이지 이탈 시 초기화됩니다. 실제 물품은 기부자로 로그인한 뒤 등록하세요.
- **시작 예정 시간이 지났는데 경매가 열리지 않습니다** → 운영진이 바자회를 시작하고 물품 경매를 진행해야 합니다.

## 기여

버그 제보, 기능 제안, Pull Request를 환영합니다. [CONTRIBUTING.md](CONTRIBUTING.md)와 [행동 강령](CODE_OF_CONDUCT.md)을 참고하세요. 보안 문제는 [SECURITY.md](SECURITY.md)의 방법으로 제보해 주세요. 버전별 변경은 [CHANGELOG.md](CHANGELOG.md)에 있습니다.

## 라이선스

[MIT](LICENSE)
