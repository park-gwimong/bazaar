# Charity Bazaar — 자선 바자회 실시간 경매

사내·동호회 자선 바자회를 위한 **모바일 친화 실시간 경매 앱**입니다.
참가자는 휴대폰으로 접속해 입찰하고, 운영자는 관리자 화면에서 물품을 한 개씩 경매에 올립니다.
Docker 컨테이너 하나로 실행되며, 별도 데이터베이스 서버가 필요 없습니다.

## 주요 기능

**참가자**
- 이름 + 4자리 PIN으로 입장 (다른 기기에서도 같은 이름·PIN으로 다시 들어올 수 있음)
- 실시간 입찰, 남은 시간 카운트다운, 입찰 순위
- 내 낙찰 내역, 입금할 금액, 입금 계좌 확인 (바자회 종료 후에도 가능)
- 명예의 전당: 쇼핑왕(낙찰 금액) · 기부왕(기부 물품 낙찰액)

**운영자** (`/admin`)
- 물품 등록·수정·삭제, 사진 첨부, CSV 일괄 등록
- 경매 진행: 다음 순서 지정 → 시작 → 자동 마감 (+30초 연장, 즉시 종료, 재경매)
- 정산: 참가자별 낙찰 합계, 입금 확인 체크, 미입금자 필터, 정산표 CSV 내려받기
- 행사명·기부처·시작 시간·경매 시간·최소 인상폭·입금 계좌 설정
- 참가자 PIN 초기화

## 빠른 시작

Docker만 있으면 됩니다.

```bash
cp .env.example .env
# .env 파일을 열어 ADMIN_PASSWORD 를 설정하세요 (필수)

docker compose up --build -d
```

- 참가자 화면: <http://localhost:3000>
- 관리자 화면: <http://localhost:3000/admin>

> `ADMIN_PASSWORD`가 비어 있거나 `admin1234` 같은 알려진 기본값이면 서버가 시작을 거부합니다.

### 환경 변수

| 변수 | 필수 | 설명 |
| --- | --- | --- |
| `ADMIN_PASSWORD` | ✅ | 관리자 화면 비밀번호 |
| `SESSION_SECRET` | | 세션 쿠키 서명 키. 비워두면 최초 실행 시 임의로 생성해 DB에 보관합니다 |
| `EVENT_TITLE` | | 행사명 초깃값 (관리자 화면에서 변경 가능) |
| `BENEFICIARY` | | 기부처 초깃값 (관리자 화면에서 변경 가능) |
| `PORT` | | docker compose가 여는 호스트 포트 (기본 3000) |

데이터(SQLite DB, 물품 사진)는 `bazaar_data` 볼륨의 `/data`에 저장됩니다.

## 행사 당일 운영 순서

1. **운영 설정**에서 행사명, 기부처, 입금 계좌, 경매 시간, 최소 인상폭을 저장합니다.
2. **물품 · 경매**에서 물품을 등록합니다. CSV로 한 번에 올릴 수도 있습니다.
3. **운영 설정 → 바자회 시작**을 누르면 참가자가 입장할 수 있습니다.
4. 물품마다 **다음 순서로** → **경매 시작**. 시간이 끝나면 자동으로 낙찰됩니다.
5. 모두 끝나면 **바자회 종료**. 참가자 화면이 종료 안내로 바뀌고, 낙찰자는 내역과 계좌를 계속 볼 수 있습니다.
6. **참가자 · 정산**에서 입금을 확인하며 체크하고, 정산표를 내려받습니다.

### CSV 형식

관리자 화면의 **CSV 양식** 링크에서 예시 파일을 받을 수 있습니다.

```csv
name,category,donator,start_price,description
텀블러,생활,홍길동,5000,새 상품입니다
```

`description`은 생략할 수 있습니다. 한 행이라도 잘못되면 전체가 등록되지 않으며, 몇 번째 행이 문제인지 알려줍니다.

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
│   │   ├── models/           # 데이터 접근·업무 규칙 (settings, users, items, auctions, settlement)
│   │   ├── routes/           # REST API (public, user, admin)
│   │   ├── middleware/       # 인증, 오류 처리, 로그인 시도 제한
│   │   ├── realtime/         # 상태 스냅샷, WebSocket 브로드캐스트
│   │   ├── jobs/             # 경매 자동 마감
│   │   ├── storage/          # 물품 사진 저장
│   │   └── utils/            # 오류 타입, CSV, 해시
│   └── test/                 # node:test 기반 테스트
├── frontend/                 # React + Vite + Tailwind CSS
│   └── src/
│       ├── api/              # REST 클라이언트
│       ├── hooks/            # useBazaarState(서버 상태 동기화), useCountdown 등
│       ├── lib/              # 소켓, 포맷, CSV, 이미지 축소
│       ├── pages/            # Landing, Auction, Admin, AdminLogin (조립만 담당)
│       └── components/
│           ├── common/       # Modal, Toast
│           ├── landing/      # 입장 폼, 물품 카드, 배경
│           ├── auction/      # 실시간 입찰, 결과, 프로필, 랭킹
│           └── admin/        # 물품·경매, 참가자·정산, 운영 설정
├── .github/workflows/ci.yml  # 테스트·빌드 CI
├── Dockerfile                # 멀티 스테이지 빌드 (프론트 빌드 → 단일 런타임 이미지)
├── docker-compose.yml
├── CONTRIBUTING.md
└── LICENSE
```

### 동작 방식

- **상태는 서버가 기준입니다.** 변경이 생길 때마다 서버가 전체 스냅샷을 WebSocket으로 내려보내고, 클라이언트는 그대로 화면에 반영합니다.
  접속이 끊겼다 돌아오거나 화면을 다시 켜면 최신 상태를 다시 받아옵니다.
- **WebSocket은 수신 전용입니다.** 입찰을 포함한 모든 동작은 세션 쿠키로 인증되는 REST API를 거치므로, 다른 사람 이름으로 입찰할 수 없습니다.
- **타이머는 서버 시계 기준입니다.** 응답에 포함된 서버 시각으로 기기 시계 오차를 보정합니다.
- **스키마 변경은 마이그레이션으로** 관리합니다 (`backend/src/db/migrations.js`). 기존 DB는 서버 시작 시 자동으로 올라갑니다.

### API 요약

| 구분 | 엔드포인트 |
| --- | --- |
| 공개 | `GET /api/public/state` · `GET /api/public/items` · `GET /api/public/ranking` · `POST /api/public/enter` · `POST /api/public/logout` |
| 참가자 | `POST /api/user/bids` · `GET /api/user/history` · `PUT /api/user/name` |
| 관리자 | `POST /api/admin/login` · `PUT /api/admin/bazaar/status` · `PUT /api/admin/settings` · `/api/admin/items…` · `/api/admin/auction/{standby,start,close,extend}` · `/api/admin/users…` · `GET /api/admin/export/settlement.csv` |

WebSocket 이벤트(서버 → 클라이언트): `auction:snapshot`, `settings:update`

## 개발

Node.js 22 이상이 필요합니다.

```bash
# 백엔드 (http://localhost:3000) — 개발 모드의 관리자 비밀번호 기본값은 admin1234
cd backend
npm install
npm run dev

# 프론트엔드 (http://localhost:5173, /api 요청은 백엔드로 프록시)
cd frontend
npm install
npm run dev
```

테스트:

```bash
cd backend && npm test
```

Node.js를 설치하지 않고 Docker로 테스트하려면:

```bash
docker run --rm -v "$PWD/backend:/app" -w /app node:22-alpine sh -c "npm ci && npm test"
```

## 이전 버전에서 올리기

- 기존 `bazaar_data` 볼륨은 그대로 사용할 수 있습니다. 서버가 시작하면서 스키마를 자동으로 올립니다.
- 소스 위치가 `src/backend`, `src/frontend`에서 `backend`, `frontend`로 바뀌었습니다.
- 이제 `.env`에 `ADMIN_PASSWORD`가 반드시 있어야 합니다.
- 참가자는 PIN을 새로 정해야 합니다. 예전에 만든 이름은 **그 이름으로 처음 입장하는 사람이 정한 PIN**이 등록됩니다.
- 행사명과 기부처가 코드에서 빠졌습니다. 관리자 화면의 **운영 설정**에서 입력하세요.
- 기존 세션 쿠키는 무효가 되므로 모두 다시 입장해야 합니다.

데이터를 완전히 초기화하려면:

```bash
docker compose down -v
```

## 문제 해결

- **서버가 바로 종료됩니다** → `docker compose logs app`을 확인하세요. 대부분 `ADMIN_PASSWORD` 미설정입니다.
- **참가자가 PIN을 잊었습니다** → 관리자 화면 **참가자 · 정산 → PIN 초기화** 후 본인이 바로 다시 입장하게 하세요.
- **PIN을 5번 틀려 잠겼습니다** → 5분 뒤 풀립니다.

## 기여

[CONTRIBUTING.md](CONTRIBUTING.md)를 참고하세요.

## 라이선스

[MIT](LICENSE)
