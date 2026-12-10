# 기여 안내

버그 제보와 개선 제안, Pull Request 모두 환영합니다. 참여할 때는 [행동 강령](CODE_OF_CONDUCT.md)을 지켜 주세요.

- 버그와 기능 제안은 [이슈](https://github.com/park-gwimong/bazaar/issues/new/choose)로 남겨 주세요.
- 보안 문제는 공개 이슈 대신 [보안 정책](SECURITY.md)의 방법으로 제보해 주세요.
- 큰 변경은 먼저 이슈에서 방향을 이야기하면 서로 시간을 아낄 수 있습니다.

## 개발 환경

Node.js 22 이상이 필요합니다. 실행 방법은 [README의 개발 항목](README.md#개발)을 참고하세요.

## 변경을 보내기 전에

```bash
npm --prefix backend run lint     # 백엔드 린트
npm --prefix backend test         # 백엔드 테스트
npm --prefix frontend run lint    # 프론트엔드 린트
npm --prefix frontend test        # 프론트엔드 테스트
npm --prefix frontend run build   # 프론트엔드 빌드
docker build -t bazaar .          # 이미지 빌드
```

Pull Request를 열면 같은 검사가 CI에서 실행됩니다. 처음 기여하는 분의 Pull Request는 관리자가 승인한 뒤에 CI가 시작됩니다.

`master`에는 Pull Request로만 반영하며 CI가 통과해야 합니다. 커밋 메시지는 `feat:`, `fix:`, `docs:`, `test:`, `ci:`, `refactor:`, `chore:` 접두어 뒤에 한국어로 한 줄 요약을 씁니다.

## 코드를 어디에 둘지

**백엔드 (`backend/src`)**

| 폴더 | 들어가는 것 |
| --- | --- |
| `models/` | 데이터 접근과 업무 규칙 (입찰 조건, 낙찰 판정, 정산 집계) |
| `routes/` | HTTP 요청 해석과 응답. 규칙은 넣지 않고 `models/`를 호출합니다 |
| `middleware/` | 인증, 오류 처리, 로그인 시도 제한 |
| `realtime/` | 클라이언트에 보내는 상태 스냅샷과 WebSocket 전송 |
| `jobs/` | 주기적으로 도는 작업 (경매 자동 마감) |
| `storage/` | 파일 저장 (물품 사진) |
| `db/` | DB 연결과 스키마 마이그레이션 |
| `utils/` | 어디에도 속하지 않는 순수 함수 |

**프론트엔드 (`frontend/src`)**

| 폴더 | 들어가는 것 |
| --- | --- |
| `pages/` | 화면 단위. 컴포넌트를 조립만 합니다 |
| `components/<화면>/` | 해당 화면에서만 쓰는 컴포넌트 (`landing`, `auction`, `admin`) |
| `components/common/` | 여러 화면에서 쓰는 UI (`Modal`, `Toast`) |
| `hooks/` | 상태·타이머 등 재사용 로직 |
| `api/` | 서버 호출. 컴포넌트에서 axios를 직접 부르지 않습니다 |
| `lib/` | React와 무관한 유틸리티 |

## 지켜야 할 것

- **스키마 변경**은 `backend/src/db/migrations.js` 끝에 새 마이그레이션을 추가합니다. 이미 배포된 마이그레이션은 수정하지 않습니다.
- **업무 규칙을 바꾸면** `backend/test`에 테스트를 추가하거나 고칩니다.
- **참가자 식별은 세션에서만** 가져옵니다. 클라이언트가 보낸 사용자 ID를 믿지 않습니다.
- **상태 변경 후에는** `broadcaster`로 스냅샷을 내보내 모든 화면이 갱신되게 합니다.
- **프론트엔드 테스트**는 대상 파일 옆에 `*.test.js(x)`로 둡니다.
- **화면 동작을 바꾸면** [UX-CONTRACT.md](UX-CONTRACT.md)(권한·화면 흐름·입력과 오류 동작의 기준)와 [DESIGN.md](DESIGN.md)(시각 기준)를 함께 고칩니다. `premium-ui.json`은 이 두 문서와 검사 명령을 UI 점검 도구에 알려 주는 설정 파일입니다.
- 사용자에게 보이는 변경은 [CHANGELOG.md](CHANGELOG.md)의 다음 버전 항목에 적습니다.
- 사용자에게 보이는 문구는 한국어로 씁니다.

## 릴리스 (관리자)

1. `backend/package.json`과 `frontend/package.json`의 `version`을 같은 값으로 올리고 `CHANGELOG.md`를 정리합니다.
2. `master`에 반영한 뒤 `git tag v버전 && git push origin v버전`을 실행합니다.
3. Release 워크플로가 `ghcr.io/park-gwimong/bazaar:버전` 이미지와 GitHub 릴리스를 만듭니다.

## 라이선스

기여한 내용은 이 저장소의 [MIT 라이선스](LICENSE)로 배포됩니다.
