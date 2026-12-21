# 정산하기 Implementation Plan

> **For agentic workers:** 이 계획은 작업(Task) 단위로 Codex가 구현하고 Claude가 작업마다 diff 검토와 테스트를 한다. 체크박스(`- [ ]`)로 진행을 기록한다.

**Goal:** 낙찰자가 송금을 알리고, 돈을 받는 쪽(자체 기부자·기부처 담당자·운영자)이 입금을 확인하는 정산하기 화면을 만든다.

**Architecture:** 확인자 판단과 상태 전이는 `backend/src/models/settlement.js` 한 곳에 두고 참가자·운영자 라우트가 호출한다. 참가자 화면은 `useSettlement` 훅 하나로 조회한 데이터를 헤더·낙찰 내역·정산하기가 함께 쓴다.

**Tech Stack:** Node.js, Express 4, better-sqlite3, node:test / React 18, Vite, Vitest, Tailwind

**Spec:** `docs/superpowers/specs/2026-12-21-settlement-design.md`

## Global Constraints

- 새 의존성을 추가하지 않는다. `npm ci`·`npm install`을 실행하지 않는다.
- 커밋·푸시·배포를 하지 않는다. `deploy/`와 `.env` 파일을 건드리지 않는다. 실행 중인 개발 서버를 끄지 않는다.
- 배포된 마이그레이션 1~7은 수정하지 않고 끝에 8번을 추가한다.
- 참가자 식별은 `req.session.userId`로만 한다.
- 상태 변경 후 `broadcaster.settlement()`를 호출하며, 알림에 개인정보를 싣지 않는다.
- 계좌, 담당자, 확인자 계정 이름은 공개 API와 경매 스냅샷에 넣지 않는다.
- 사용자 문구는 한국어다. 상태 이름은 정확히 `입금 전`, `확인 대기`, `입금 확인됨`이다.
- 화면은 `DESIGN.md`와 `UX-CONTRACT.md`를 따르고 기존 클래스(`panel`, `btn`, `badge`, `notice`, `field`)와 공통 컴포넌트를 쓴다.

## Review Focus

1. 운영자가 확인한 뒤 기부자 계정이 연결된 건: 권한이 기부자에게 넘어가 기부자만 취소할 수 있다 (Task 1).
2. 화면을 연 뒤 새로 낙찰된 물품: 전체 확인·알림에 섞이지 않는다 (Task 1, 2).
3. 한 사람이 낙찰자·자체 기부자·기부처 담당자를 겸함: 세 목록이 모두 맞고 본인 낙찰로 표시된다 (Task 1, 3).
4. 낙찰자가 알림을 취소하는 순간 확인자가 확인함: 이미 확인된 건은 취소되지 않고 새로 불러오라는 안내가 나온다 (Task 1, 3).
5. 확인 대기 건이 있는데 담당자를 해제함: 알림은 유지되고 운영자가 처리할 수 있다 (Task 1).

---

### Task 1: 정산 규칙 (DB·모델)

**Files:**
- Modify: `backend/src/db/migrations.js`, `backend/src/models/settings.js`, `backend/src/models/settlement.js`, `backend/src/models/donors.js`, `backend/src/models/items.js`
- Test: `backend/test/settlement.test.js` (새 파일). 기존 테스트는 그대로 통과해야 한다.

**Interfaces — Produces:**

마이그레이션 8 `settlementReports`: `auctions`에 `payment_reported_at DATETIME`, `payment_returned_at DATETIME`, `paid_by_user_id INTEGER REFERENCES users(id)`.

settings:
- config 키 `BENEFICIARY_MANAGER_USER_ID`
- `getBeneficiaryManager(): { id, name } | null` — 없는 계정이면 null
- `getAdmin()`에 `beneficiaryManager` 추가. `getPublic()`과 `designatedBeneficiary`에는 넣지 않는다.
- `update({ beneficiaryManagerUserId })`: `undefined` 유지, `null` 해제, 등록되지 않은 값은 400 `BENEFICIARY_MANAGER_INVALID` '담당자로 지정할 계정을 선택해주세요.'

settlement (상태 `status`: `'UNPAID' | 'REPORTED' | 'PAID'`, paid_at이 reported_at보다 우선):
- 확인자 `{ role: 'DONOR' | 'MANAGER' | 'ADMIN', userId, name }`. SELF + `owner_user_id` → DONOR, BENEFICIARY + 담당자 → MANAGER, 나머지 → ADMIN(userId·name은 null).
- `userHistory(userId)`: 기존 필드 + `status`, `reportedAt`, `returned: boolean`, `confirmerRole`, `canReport`(계좌 있음 && status !== 'PAID'). 확인자 이름·계정 id는 넣지 않는다.
- `userSettlement(userId): { pay, receive, isConfirmer, pendingCount }`
  - `pay` = `userHistory(userId)`
  - `receive` = 내가 확인자인 건의 `{ auctionId, title, provider, price, buyerName, own, role, status, reportedAt, paidAt }`. 계좌는 넣지 않는다.
  - `isConfirmer` = 연결된 기부자가 SELF이거나 내가 담당자 (받을 건이 없어도 true)
  - `pendingCount` = receive 중 REPORTED 건수
- `reportPayments(userId, auctionIds, reported): { updated }`
- `confirmPayments(userId, auctionIds, paid): { updated }`
- `returnPayments(userId, auctionIds): { updated }`
- `setAuctionPaid(auctionId, paid)` — 반환 형식 유지
- `setUserPaid(userId, paid, auctionIds?)` — 변경 건수 반환. `auctionIds`가 없으면 그 참가자의 ADMIN 건만 처리하고, 있으면 전부 그 참가자의 ADMIN 건이어야 한다.
- `returnAuction(auctionId): { updated }` — 운영자용
- `userSummaries()`: 사용자에 `reportedAmount`, `paymentStatus: 'NONE' | 'PAID' | 'REPORTED' | 'PARTIAL' | 'UNPAID'`(이 순서로 판단) 추가. `unpaidAmount`는 지금처럼 `total - paidAmount`. `wonItems`에 `status`, `reportedAt`, `confirmer: { role, name }`, `adminCanConfirm`, `confirmedBy: string | null` 추가.

상태 전이와 오류 (모두 한 트랜잭션, 하나라도 오류면 전체 롤백):

| 상황 | 결과 |
|---|---|
| `auctionIds`가 1~200개의 양의 정수 배열이 아님 | 400 `AUCTION_IDS_INVALID` (중복은 제거) |
| 유효 낙찰이 아니거나, 참가자 함수에서 내 건이 아님 | 404 `SETTLEMENT_NOT_FOUND` |
| 운영자 함수에서 확인자가 ADMIN이 아님 | 403 `CONFIRMER_REQUIRED` '이 입금은 받는 분이 직접 확인해요. 내역을 새로 불러와주세요.' |
| 이미 PAID인데 알림·알림 취소·되돌리기 | 409 `PAYMENT_ALREADY_CONFIRMED` '이미 입금이 확인된 물품이 있어요. 내역을 새로 불러와주세요.' |
| 계좌 없는 건 알림 | 409 `BANK_ACCOUNT_NOT_READY` '입금 계좌가 아직 준비되지 않았어요. 운영진에게 문의해주세요.' |
| 알림 | reported_at은 처음 값 유지, returned_at 지움 |
| 확인 | paid_at은 처음 값 유지, paid_by_user_id는 확인한 계정(운영자는 null), returned_at 지움 |
| 확인 취소 | paid_at·paid_by_user_id만 지움. reported_at이 있으면 REPORTED로 돌아감 |
| 되돌리기 | REPORTED면 reported_at을 지우고 returned_at 기록. UNPAID면 변화 없음 |

donors.update / items.update: 유효 낙찰 중 REPORTED 건이 있을 때 `donationMode` 변경 또는 그 물품의 `donor_id` 변경은 409 `PAYMENT_PENDING` '입금 확인을 기다리는 물품이 있어요. 먼저 입금 확인을 처리한 뒤 변경해주세요.' 이름·계좌 수정은 허용한다.

- [ ] **Step 1: 실패하는 테스트 작성** — 아래 이름과 단언으로 작성한다. 낙찰은 `startAuction` + `placeBid` + `close`로 만든다.

```js
test('confirmer follows donation mode, linked account and manager')
// SELF+계정 DONOR / SELF 미연결 ADMIN / BENEFICIARY+담당자 MANAGER / 담당자 없음 ADMIN / 방식 미설정 ADMIN
// userSummaries()의 wonItems.map(w => w.confirmer.role)로 단언

test('only the confirmer can confirm')
// 기부자 건: setAuctionPaid → CONFIRMER_REQUIRED, 낙찰자의 confirmPayments → SETTLEMENT_NOT_FOUND,
// 기부자의 confirmPayments → { updated: 1 }, wonItems[0].confirmedBy === 기부자 계정 이름

test('report, cancel, return, confirm and undo move between the three states')
// UNPAID → REPORTED → (취소) UNPAID → REPORTED → (되돌리기) UNPAID && returned === true
// → REPORTED && returned === false → PAID → (확인 취소) REPORTED

test('repeated requests keep the first timestamps and updated is 0')

test('a batch with one invalid auction changes nothing')
// [내 건, 남의 건] → SETTLEMENT_NOT_FOUND, 내 건은 여전히 UNPAID. [], ['1'], [1.5], 201개 → AUCTION_IDS_INVALID

test('cancelling a report after confirmation is rejected and stays paid')
// PAYMENT_ALREADY_CONFIRMED, status 'PAID'

test('a win without a bank account cannot be reported but can be confirmed')

test('linking the donor account moves the right to undo an admin confirmation')
// 운영자 확인 → setOwner → setAuctionPaid(id, false)는 CONFIRMER_REQUIRED, 기부자 confirmPayments(.., false) 성공

test('clearing the manager keeps the report and hands it to the admin')

test('one person can be buyer, donor and manager at once')
// pay 1건, receive는 role DONOR·MANAGER 둘 다, 본인 낙찰은 own === true, 그 외 false

test('bulk confirmation covers only admin items and only the listed auctions')
// auctionIds 없이: 기부자 건 제외. auctionIds=[첫 건]: 이후 낙찰은 UNPAID. 기부자 건 포함 → CONFIRMER_REQUIRED

test('re-auctioned items start unpaid for the new winner')

test('donation mode and item donor are locked while a report is pending')
// PAYMENT_PENDING, 계좌번호 수정은 성공, 확인 후에는 방식 변경 성공

test('migration 8 keeps existing confirmations')
// 7번까지 적용한 DB의 paid_at이 유지되고 status 'PAID', confirmedBy null
```

- [ ] **Step 2: 실패 확인** — `node --test backend/test/settlement.test.js` → FAIL
- [ ] **Step 3: 마이그레이션과 settings 구현**
- [ ] **Step 4: settlement 구현** — 유효 낙찰 조회 하나에 낙찰자·기부자 계정 이름과 새 열을 함께 읽고, 확인자·상태 계산 함수를 모든 읽기와 쓰기가 공유한다.
- [ ] **Step 5: donors·items의 PAYMENT_PENDING 구현** — 판정 쿼리는 `validAuctions.js`에 `hasPendingReport(db, { donorId } | { itemId }): boolean`로 둔다.
- [ ] **Step 6: 통과 확인** — `npm --prefix backend test`, `npm --prefix backend run lint` → 모두 PASS

---

### Task 2: API와 정산표

**Files:**
- Modify: `backend/src/routes/user.js`, `backend/src/routes/admin.js`
- Test: `backend/test/settlement-api.test.js` (새 파일)

**Interfaces — Consumes:** Task 1의 settlement·settings 함수
**Interfaces — Produces:**

| 요청 | 본문 | 응답 |
|---|---|---|
| `GET /api/user/settlement` | - | `userSettlement()` 결과 |
| `PUT /api/user/settlement/reports` | `{ auctionIds, reported }` | `{ updated }` |
| `PUT /api/user/settlement/paid` | `{ auctionIds, paid }` | `{ updated }` |
| `PUT /api/user/settlement/returns` | `{ auctionIds }` | `{ updated }` |
| `PUT /api/admin/users/:id/paid` | `{ paid, auctionIds? }` | `{ updated }` |
| `PUT /api/admin/settlement/:auctionId/return` | - | `{ updated }` |
| `PUT /api/admin/settings` | `+ beneficiaryManagerUserId` | 기존 형식 |

- `reported`가 boolean이 아니면 400 `PAYMENT_STATUS_INVALID`.
- 설정에서 `designatedBeneficiary` 또는 `beneficiaryManagerUserId`가 오면 `broadcaster.settlement()`를 호출한다.
- 이름 변경(`PUT /api/user/name`) 후에도 받을 돈의 이름이 갱신되게 `broadcaster.settlement()`를 호출한다.
- CSV 열 제목은 그대로. 상태: `입금 완료` / `확인 대기` / `일부 입금` / `미입금`. 물품별 입금 확인: `입금 확인 (시각 · 확인한 사람|운영자)` / `확인 대기 (알림 시각)` / `미입금`.

- [ ] **Step 1: 실패하는 테스트 작성**

```js
test('buyer reports and donor confirms over HTTP')
// 기부자: POST /api/public/register { registrationType: 'DONOR', donationMode: 'SELF', bankAccount }
// 알림 200 → 기부자 GET settlement: pendingCount 1, buyerName 일치, JSON에 구매자 계정 id·계좌 없음
// 운영자 PUT settlement/:id/paid → 403, 기부자 paid → 200, 구매자 history status 'PAID'

test('manager set in settings confirms shared-account deposits and has no other admin access')
// 담당자 GET /api/admin/users → 403, 관계없는 참가자의 paid → 404

test('saving beneficiary details without the manager field keeps the manager')

test('settlement endpoints require login and ignore user ids in the body')
// 비로그인 4개 요청 모두 401, 본문 userId는 무시

test('public responses never include the manager or accounts')
// /api/public/state, items, ranking JSON에 담당자 이름·계좌번호 없음

test('csv shows pending reports and who confirmed')
```

- [ ] **Step 2: 실패 확인** — `node --test backend/test/settlement-api.test.js` → FAIL
- [ ] **Step 3: 라우트와 CSV 구현** — 규칙은 넣지 않고 모델만 호출한다.
- [ ] **Step 4: 통과 확인** — `npm --prefix backend test`, `npm --prefix backend run lint` → PASS

---

### Task 3: 참가자 화면

**Files:**
- Create: `frontend/src/hooks/useSettlement.js`, `frontend/src/pages/SettlementPage.jsx`, `frontend/src/components/auction/PaySection.jsx`, `frontend/src/components/auction/ReceiveSection.jsx`, `frontend/src/components/common/PaymentStatusBadge.jsx`
- Modify: `frontend/src/api/index.js`, `frontend/src/lib/settlement.js`, `frontend/src/components/auction/HistorySummary.jsx`, `frontend/src/components/auction/EndedView.jsx`, `frontend/src/components/common/MainHeader.jsx`, `frontend/src/pages/HistoryPage.jsx`, `frontend/src/pages/ParticipantPage.jsx`, `frontend/src/LiveApp.jsx`, `frontend/src/pages/DemoPage.jsx`, `frontend/src/lib/demo.js`
- Test: `frontend/src/lib/settlement.test.js`, `frontend/src/pages/SettlementPage.test.jsx`, `frontend/src/pages/ParticipantPage.test.jsx`(api mock에 `getSettlement` 추가)

**Interfaces — Consumes:** Task 2의 참가자 API
**Interfaces — Produces:**
- `api.getSettlement()`, `api.reportPayments(auctionIds, reported)`, `api.confirmPayments(auctionIds, paid)`, `api.returnPayments(auctionIds)`. 쓰지 않게 된 `api.getHistory`는 지운다.
- `useSettlement(userId): { settlement, error, reload }` — userId가 없으면 요청하지 않는다. `settlement:update`, `connect`, 경매 `end` 스냅샷, 화면 복귀 때 다시 읽는다. 늦게 온 이전 응답은 버린다. ParticipantPage에서 한 번만 호출한다.
- `groupWinsByPaymentDestination(items)`: 그룹에 `due`(UNPAID 합), `reported`(REPORTED 합) 추가. `unpaid`(PAID가 아닌 합)는 유지.
- `groupReceiptsByBuyer(receipts)`: `{ key, buyerName, own, items, unpaid, reported }[]`. REPORTED가 있는 그룹 → UNPAID가 있는 그룹 → 모두 PAID 순.
- `PaymentStatusBadge({ status })`: 입금 전 `badge-amber`, 확인 대기 `badge-blue`, 입금 확인됨 `badge-green`
- `PaySection({ wins, sample = false, onReport })`, `ReceiveSection({ receipts, onConfirm, onReturn })`. `onReport(auctionIds, reported)`, `onConfirm(auctionIds, paid)`, `onReturn(auctionIds)`는 Promise를 돌려준다.

화면 결정:
- 경로 `/settlement`, 문서 제목 '정산하기'. 탭은 `#pay`, `#receive` 링크이며 뒤로 가기가 된다. `isConfirmer`가 false면 탭 없이 보낼 돈만 보인다.
- 비로그인 안내: '정산하기' / '로그인하면 보낼 돈과 받을 돈을 확인할 수 있어요.'
- 보낼 돈 맨 위: '보낼 금액' = `due` 합. 확인 대기가 있으면 '확인 대기 n원'을 함께 보인다.
- 입금처마다 '입금했어요'(UNPAID이면서 canReport인 건 전부), REPORTED가 있으면 '알림 취소'. 계좌가 없으면 기존 준비 중 안내만 보이고 버튼은 없다.
- 확인자 안내: DONOR '기부자가 입금을 확인해요.' / MANAGER '기부처 담당자가 입금을 확인해요.' / ADMIN '운영진이 입금을 확인해요.'
- `returned`인 물품: '입금이 확인되지 않았어요. 송금 내역을 확인해주세요.'
- 받을 돈: role이 둘 다 있으면 '내 기부 물품'과 '바자회 지정 기부처' 제목으로 나눈다. 구매자별로 '입금 확인'(PAID가 아닌 건), REPORTED가 있으면 '아직 안 들어왔어요', PAID 물품에는 '확인 취소'. 본인 낙찰은 '본인 낙찰' 배지.
- 구매자의 물품이 여러 건이면 '입금 확인'·'아직 안 들어왔어요' 팝업에서 물품을 체크박스로 고른다. '입금 확인'은 REPORTED가 있으면 REPORTED만, 없으면 모두 미리 선택한다. '아직 안 들어왔어요'는 REPORTED를 모두 미리 선택한다. 합계는 고른 물품만 더하고, 하나도 고르지 않으면 실행할 수 없다. (화면 확인 중 추가: 일부만 송금했거나 알림 뒤 새로 낙찰된 물품까지 확인되는 것을 막는다)
- '입금 확인'·'아직 안 들어왔어요'·'확인 취소'는 이름·물품·금액을 다시 보여주는 `ConfirmModal`을 거친다. 받을 건이 없으면 '아직 받을 돈이 없어요.'
- 요청 중 중복 클릭을 막고, 성공 안내는 서버 성공 뒤에 띄운다. 실패하면 서버 문구를 toast로 보이고 다시 읽는다.
- 낙찰 내역: 물품·기부자·상태·합계만 남기고 계좌는 뺀다. '정산하기' 버튼을 두고, `pendingCount > 0`이면 맨 위에 '확인할 입금이 n건 있어요' 알림과 `/settlement#receive` 링크를 둔다. 낙찰이 없어도 이 알림은 보인다.
- 헤더: '낙찰 내역' 메뉴는 `/settlement`에서도 현재 메뉴이며 `pendingCount > 0`이면 `live-dot`에 `aria-label="확인할 입금 있음"`.
- 종료 화면 주 버튼 '정산하기' → `/settlement`, 보조 버튼 '내 낙찰 내역 보기' → `/history`.
- 샘플 체험: `history` 단계에 `HistorySummary`와 `PaySection sample`을 함께 보인다. '입금했어요'·'알림 취소'는 메모리 안에서만 상태를 바꾸고, 확인 후 보기 라벨은 '받는 분이 모두 확인한 후'다. 서버 요청은 없다. `demo.js`의 낙찰 데이터에 `status`, `returned: false`, `confirmerRole`, `canReport`를 넣는다.

- [ ] **Step 1: 실패하는 테스트 작성**

```js
// settlement.test.js
it('separates amounts to send from amounts waiting for confirmation')
// UNPAID 10000 + REPORTED 20000 + PAID 5000 → due 10000, reported 20000, unpaid 30000
it('puts buyers waiting for confirmation first')

// SettlementPage.test.jsx (api·socket mock)
it('reports only the unpaid items shown for that account')      // reportPayments([1, 2], true)
it('hides the report button without a bank account')
it('shows only the pay section to people who confirm nothing')
it('confirms a deposit after showing the buyer and amount')     // 팝업에 이름·15,000원 → confirmPayments([5], true)
it('tells the buyer when a report was returned')
it('splits own donations and the shared account for a donor who is also the manager')
it('shows the server message and reloads when the state changed meanwhile') // 409 → toast 문구, getSettlement 재호출
```

- [ ] **Step 2: 구현**
- [ ] **Step 3: 통과 확인** — `npm --prefix frontend test`, `npm --prefix frontend run lint`, `npm --prefix frontend run build` → PASS

---

### Task 4: 운영자 화면

**Files:**
- Modify: `frontend/src/components/admin/UsersTab.jsx`, `frontend/src/components/admin/SettingsTab.jsx`, `frontend/src/api/index.js`
- Test: `frontend/src/components/admin/UsersTab.test.jsx`, `frontend/src/components/admin/SettingsTab.test.jsx`

**Interfaces — Consumes:** Task 1 `userSummaries()`, Task 2 운영자 API, Task 3 `PaymentStatusBadge`
**Interfaces — Produces:** `api.admin.setUserPaid(id, paid, auctionIds)`, `api.admin.returnPayment(auctionId)`

화면 결정:
- 설정: 지정 기부처 폼에 '기부처 담당자' select. 첫 항목 '지정 안 함 (운영자가 확인)', 나머지는 `api.admin.getUsers()`의 계정. 도움말 '담당자를 지정하면 기부처 계좌의 입금은 담당자만 확인할 수 있어요.' 저장할 때 `designatedBeneficiary`와 `beneficiaryManagerUserId`(숫자 또는 null)를 함께 보낸다. 계정 목록을 못 읽으면 기존 오류·다시 불러오기를 쓴다.
- 참가자 배지: `paymentStatus`로 입금 완료 / 확인 대기 / 일부 입금 / 미입금. 필터 '확인 대기만 보기'(`reportedAmount > 0`)를 추가하며 미입금자 필터와 함께 쓸 수 있다.
- `adminCanConfirm`이 false면 버튼 대신 '기부자 ○○ 님 확인 대기' / '담당자 ○○ 님 확인 대기', PAID면 '○○ 님이 확인'.
- true면 기존 버튼에 더해 REPORTED일 때 '아직 안 들어왔어요'.
- '전체 입금 확인·취소'는 `adminCanConfirm`인 건의 id만 보내고, 대상이 없으면 숨긴다. 제외 건이 있으면 팝업에 '받는 분이 직접 확인하는 n건은 제외돼요.'
- 맨 위 안내 문구를 '자체 기부는 기부자가, 기부처 기부는 담당자가 확인해요. 계정이나 담당자가 없는 건만 여기에서 확인해주세요.'로 바꾼다.

- [ ] **Step 1: 실패하는 테스트 작성**

```js
// UsersTab.test.jsx
it('replaces the button with the confirmer when someone else confirms')
it('sends only admin-confirmable auctions in bulk and says how many are excluded')
it('filters participants waiting for confirmation')
// SettingsTab.test.jsx
it('saves the selected manager together with the beneficiary')  // beneficiaryManagerUserId: 7
it('sends null when no manager is selected')
```

- [ ] **Step 2: 구현**
- [ ] **Step 3: 통과 확인** — Task 3과 같은 명령 → PASS

---

### Task 5: 문서

**Files:**
- Modify: `frontend/src/pages/GuidePage.jsx`, `README.md`, `README.en.md`, `UX-CONTRACT.md`, `DESIGN.md`, `CHANGELOG.md`

- [ ] **Step 1: 확인자·상태·정산하기 화면 반영** — '운영진이 입금을 확인한다'는 설명을 모두 새 규칙으로 고친다. 가이드에는 기부자의 받을 돈 확인 방법과 담당자 지정 방법을 넣는다. README의 경로 표에 `/settlement`, API 표에 새 요청, 폴더 설명에 바뀐 내용을 넣는다.
- [ ] **Step 2: CHANGELOG** — 맨 위에 `## 다음 버전` 항목으로 추가·변경과 DB 마이그레이션 8을 적는다. 버전 번호는 올리지 않는다.
- [ ] **Step 3: 확인** — `grep -rn "운영진이 입금\|운영자의 수동 입금\|운영진의 입금 확인\|운영진의 수동" README.md UX-CONTRACT.md frontend/src` → 옛 규칙이 남아 있지 않음. frontend lint·test·build PASS

---

### 마무리 검토 (Claude)

- [ ] 전체 diff를 설계 문서와 대조하고 backend·frontend의 test, lint, build를 실행한다.
- [ ] 로컬 개발 서버에서 낙찰자·기부자·담당자·운영자 흐름을 크롬으로 확인한다. 로컬 DB는 먼저 백업한다.
- [ ] 확인할 주소를 사용자에게 알린다. 커밋은 사용자가 확인한 뒤 요청하면 한다.
