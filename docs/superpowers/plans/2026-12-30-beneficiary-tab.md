# 관리자 '기부처' 탭 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. 이 저장소에서는 Codex가 구현하고 Claude가 검토·검사한다. 커밋은 사용자가 요청할 때만 한다.

**Goal:** 관리자가 바자회 지정 기부처로 가는 낙찰 내역과 합계를 보고 CSV로 받는다.

**Architecture:** `models/settlement.js`의 `validWins()`를 재사용해 읽기 전용 보고서를 만들고, 관리자 API 두 개와 새 탭 컴포넌트를 붙인다.

**Spec:** `docs/superpowers/specs/2026-12-30-beneficiary-tab-design.md`

## Global Constraints

- DB·의존성 변경 없음. 기존 입금 확인 권한과 동작 변경 없음. `npm ci` 금지, 개발 서버 종료 금지.
- 문구는 한국어. 상태 이름은 `입금 전` / `확인 대기` / `입금 확인됨`, 배지는 `PaymentStatusBadge` 사용.
- `DESIGN.md`, `UX-CONTRACT.md`를 따른다.

## Review Focus

1. 기부처 설정 전: 오류 없이 안내하고, 내역이 있으면 그대로 보여준다.
2. 재경매·무효 낙찰이 합계에 섞이지 않는다.
3. CSV에서 `=`로 시작하는 이름·물품명은 기존 `toCsv`로 처리한다.
4. 실시간 갱신이 겹칠 때 늦게 온 이전 응답이 최신 목록을 덮지 않는다(`UsersTab`의 `loadId` 방식).
5. 390px 폭에서 탭 5개와 목록이 가로로 넘치지 않는다.

---

### Task 1: 보고서 API와 CSV

**Files:** Modify `backend/src/models/settlement.js`, `backend/src/routes/admin.js`; Test `backend/test/settlement-api.test.js`

**Interfaces (Produces):**
- `models.settlement.beneficiaryReport()` →
  `{ beneficiary: string|null, manager: {id,name}|null, totals: { total, paid, reported, unpaid }, items: [{ auctionId, title, provider, buyerName, price, status: 'UNPAID'|'REPORTED'|'PAID', reportedAt, paidAt, confirmedBy: string|null }] }`
  - `donation_mode === 'BENEFICIARY'`인 유효 낙찰만. `total = paid + reported + unpaid`(금액). 순서는 auctionId.
  - `beneficiary`는 `settings.getDesignatedBeneficiary()`의 이름. 계좌는 넣지 않는다.
- `GET /api/admin/beneficiary` → 위 객체. `requireAdmin` 뒤에 둔다.
- `GET /api/admin/export/beneficiary.csv` → `beneficiary.csv`, 열: `물품,기부자,낙찰자,금액,상태,입금 알림 시각,입금 확인 시각,확인한 사람`. 상태는 화면 문구와 같고, 확인됨인데 `confirmedBy`가 null이면 `운영자`.

- [ ] 실패하는 테스트 `beneficiary report lists only designated-beneficiary wins with totals` 작성: BENEFICIARY 낙찰 3건(입금 전·확인 대기·확인됨)과 SELF 낙찰 1건을 만들고, `items.length === 3`, SELF 물품 없음, `totals`의 네 값이 낙찰가 합과 일치, 비로그인·참가자 요청은 403/401(기존 관리자 API와 같은 코드), CSV에 헤더와 세 물품만 있음을 확인.
- [ ] 실패 확인 → 구현 → `npm --prefix backend test` 전체 통과, `npm --prefix backend run lint` 통과.

### Task 2: 탭 화면

**Files:** Create `frontend/src/components/admin/BeneficiaryTab.jsx`, `BeneficiaryTab.test.jsx`; Modify `frontend/src/pages/AdminPage.jsx`, `frontend/src/api/index.js`, `frontend/src/index.css`(탭 5개가 넘칠 때만), `README.md`, `README.en.md`, `CHANGELOG.md`, `UX-CONTRACT.md`, `frontend/src/pages/GuidePage.jsx`(관리자 안내에 한 줄)

**Interfaces (Consumes):** Task 1의 응답. `api.admin.getBeneficiaryReport()`, `api.admin.beneficiaryCsvUrl`.

- 탭: `{ key: 'BENEFICIARY', label: '기부처', title: '기부처에 전할 마음을 모아봐요', description: '바자회 지정 기부처의 낙찰·입금 내역을 확인하세요.' }`, `USERS`와 `SETTINGS` 사이.
- `export default function BeneficiaryTab({ state })`. 갱신 방식(`state.totalDonation`, `settlement:update`, `connect`, `auction:snapshot` end, visibility)은 `UsersTab`과 같게.
- 구성: 기부처 이름·`담당자: 이름|지정 안 함`(설정 전이면 `운영 설정에서 지정 기부처를 등록해주세요.`), 합계 `낙찰 총액/입금 확인/확인 대기/입금 전`(필터 무관), 필터 `전체/확인 대기/입금 전/입금 확인됨`, 목록(넓은 화면은 표 형태, 좁으면 쌓기), `기부 내역 내려받기 (CSV)`.
- 빈 상태 `기부처 낙찰 내역이 아직 없어요.`, 필터 결과 없음 `조건에 맞는 내역이 없어요.`, 실패 시 `다시 불러오기`.

- [ ] 실패하는 테스트: 합계와 행 표시, `확인 대기` 필터 후에도 합계 유지, 설정 전 안내, 불러오기 실패 후 다시 불러오기.
- [ ] 실패 확인 → 구현 → `npm --prefix frontend test`, `run lint`, `run build` 통과.
- [ ] 로컬 개발 서버 `http://localhost:5173`의 관리자 화면을 크롬에서 데스크톱·390px로 확인.
