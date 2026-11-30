# 기여 안내

버그 제보와 개선 제안, Pull Request 모두 환영합니다.

## 개발 환경

Node.js 22 이상이 필요합니다. 실행 방법은 [README의 개발 항목](README.md#개발)을 참고하세요.

## 변경을 보내기 전에

```bash
cd backend && npm test          # 백엔드 테스트
cd frontend && npm run build    # 프론트엔드 빌드
docker build -t bazaar .        # 이미지 빌드
```

Pull Request를 열면 같은 검사가 CI에서 실행됩니다.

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
- 사용자에게 보이는 문구는 한국어로 씁니다.

## 라이선스

기여한 내용은 이 저장소의 [MIT 라이선스](LICENSE)로 배포됩니다.
