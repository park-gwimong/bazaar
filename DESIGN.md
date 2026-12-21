---
version: alpha
name: Bazaar
description: A Korean charity auction with quiet surfaces, readable prices, and welcoming blue actions.
colors:
  primary: "#1b64da"
  primary-soft: "#e8f3ff"
  illustration: "#3182f6"
  background: "#f7f8fa"
  surface: "#ffffff"
  surface-muted: "#f2f4f6"
  text: "#191f28"
  secondary-text: "#4e5968"
  muted-text: "#6b7684"
  border: "#e5e8eb"
  danger: "#d22030"
  success: "#137c54"
  warning: "#946000"
typography:
  sans:
    fontFamily: "Noto Sans KR, -apple-system, BlinkMacSystemFont, Segoe UI, Malgun Gothic, sans-serif"
    fontSize: "1rem"
    lineHeight: 1.6
  mobile:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Malgun Gothic, sans-serif"
rounded:
  control: "12px"
  card: "20px"
  panel: "24px"
spacing:
  page-max: "1160px"
  mobile-inset: "20px"
  desktop-inset: "32px"
  section-gap: "60px"
---

# Bazaar Design System

## Overview

### Creative North Star

토스의 명확한 글자 계층과 절제된 색상을 참고한 한국어 자선 경매 앱.
참가자는 휴대폰에서 물품을 살펴보고 입찰하며, 운영자는 등록·진행·정산을 관리한다.
첫 화면의 파란 선물 일러스트가 나눔의 성격을 전달하고, 실제 경매에서는 금액과 행동에 집중한다.

사용자의 2026-11-30 UI 개선 요청에 따라 기존 어두운 배경·붉은 강조색을 밝은 화면·파란 행동색으로 전환했다.
대상은 README에 정의된 사내·동호회 바자회이며, 기능과 서버 경매 규칙은 유지한다.
UI 언어는 한국어, 숫자·날짜는 ko-KR이다. 날짜는 기존의 접속 기기 시간대 정책을 유지한다.
서비스 이름은 `Bazaar`로 통일하며 헤더·페이지 제목·홈 이동 링크에 동일하게 사용한다. ‘바자회’는 행사 설명과 행사명에 사용한다.

참고: [TDS Colors](https://tossmini-docs.toss.im/tds-mobile/foundation/colors/),
[TDS Typography](https://tossmini-docs.toss.im/tds-mobile/foundation/typography/).
토스 로고·전용 폰트·패키지를 사용하지 않으며, 이 앱의 컴포넌트로 원칙을 적용한다.

## Colors

밝은 회색 바탕 위 흰색 패널을 사용한다. 파란색은 참여·저장과 중요한 금액에 한정한다.
버튼은 흰 글자의 대비를 위해 TDS blue700에 해당하는 primary를 사용하며, 선물 그림은 더 밝은 illustration 색상이다.
성공·주의·오류는 색상과 함께 문구·아이콘으로 표시한다. 자동 다크 모드는 지원하지 않는다.

런타임의 기준은 `frontend/src/index.css`의 `:root`이다. `tailwind.config.js`는 CSS 변수를 참조하고, 이 문서는 그 값을 기록한다.

| Document role | Runtime owner | Consumers |
| --- | --- | --- |
| primary | `--color-primary` (RGB channels) | `.btn-primary`, `text-primary`, focus |
| primary-soft, illustration | `--primary-soft`, `--primary-art` | badges, price panel, invitation background, brand mark |
| background, surface, surface-muted | `--background`, `--surface`, `--surface-muted` | page, panel, field |
| text, secondary-text, muted-text | `--text-strong`, `--text-body`, `--text-muted` | body, Tailwind gray aliases |
| border | `--line` | panels and dividers |
| danger, success, warning | `--color-danger`, `--color-success`, `--color-warning` | semantic badges and actions |
| typography.sans | `--font-sans` | body, Tailwind sans/mono aliases |
| typography.mobile | 모바일 미디어 쿼리의 `--font-sans` | 모바일 body와 금액·입력 |
| rounded.control, rounded.panel | `--radius-control`, `--radius-panel` | field, button, panel, dialog |

## Typography

SIL OFL의 Noto Sans KR 가변 폰트를 로컬로 제공한다. 라이선스는 `frontend/public/fonts/OFL.txt`에 보관한다.
모바일은 기기의 시스템 폰트를 우선 사용해 글자 굵기를 안정적으로 표시하고 첫 화면의 웹폰트 다운로드를 줄인다. Noto Sans KR 사전 로드는 데스크톱 크기에서만 수행한다.
본문은 16px/1.6, 일반 설명·레이블은 14px 이상, 보조 메타데이터는 12px이다.
화면 제목은 24–28px, 첫 화면의 핵심 문구는 반응형 32–52px이다.
가격과 타이머는 같은 서체의 tabular-nums를 사용해 숫자 변경에 따른 흔들림을 줄인다.
시작 카운트다운은 날짜를 합친 ‘총 71시간 59분 9초’처럼 단위를 붙이고 항상 초까지 1초마다 갱신한다. 홈은 1시간 미만부터 시간을 생략한다. 경매 시작 전 초대장에는 ‘71시간 59분 09초’처럼 큰 파란 숫자와 작은 단위를 한 줄로 표시한다. 한 자리 숫자는 앞에 0을 붙이고, 공간이 부족하면 숫자와 단위를 함께 다음 줄로 넘긴다. 두 곳 모두 실제 시작 예정 일시를 함께 보여준다. 경매와 운영자 타이머도 ‘9분 30초’처럼 단위를 표시한다.

## Layout

최대 1160px의 문서 스크롤 레이아웃, 모바일 좌우 20px, 큰 화면 32px.
첫 화면은 데스크톱 2열, 768px 미만에서 1열이다. 물품은 1/2/3열로 변한다.
홈과 경매 시작 전 화면은 같은 선물 그림을 사용한다. 경매 시작 전에는 최대 너비 920px의 옅은 파란 초대장 왼쪽에 상태 배지·행사명과 시작 안내·카운트다운·예정 일시를, 오른쪽에 선물 그림을 둔다. 768px 미만에서는 그림을 위에 두고 가운데 정렬한다. 초대장 아래에는 비로그인 시 등록·로그인 버튼 세 개를 3열(768px 미만은 1열)로, 로그인 시 기부 물품 둘러보기 버튼을 가운데에 둔다.
공통 주요 메뉴는 홈·기부 물품·낙찰 내역·경매다. 데스크톱은 상단 메뉴, 768px 미만 및 높이 500px 이하의 터치 화면은 아이콘과 이름이 있는 하단 메뉴를 사용한다. 현재 화면은 파란 글자와 데스크톱 아래 선·모바일 옅은 파란 배경으로 구분한다. 정산하기에서도 ‘낙찰 내역’을 현재 메뉴로 표시하며, 확인할 입금이 있으면 메뉴 이름 옆에 작은 초록색 점을 붙인다. 하단 메뉴 기본 높이는 64px이며 기기의 안전 영역을 더한다. 본문·알림·맨 위로 버튼도 같은 높이를 반영해 겹치지 않게 한다. 홈은 시작 전 행사 안내·참여·물품 미리 보기를 제공하고, 로그인한 참가자에게는 행사 시작 즉시 경매 화면으로 바뀌며 종료 후 결과를 표시한다. 비로그인 상태에서는 등록·로그인 안내를 유지한다. 목록은 각 메인 화면의 문서 스크롤로 제공한다.
실시간 경매는 입찰 패널과 순위의 2열을 모바일에서 세로로 배치한다. 모바일은 물품 사진 64px와 간결한 여백을 사용하고 순위도 문서에서 함께 스크롤한다.
고정 높이로 폼을 자르지 않으며 순위·팝업처럼 긴 내부 목록만 높이를 제한한다.

## Elevation & Depth

패널은 얇은 경계선으로 구분한다. 그림자는 참여 패널·팝업·알림에 제한한다.
물품 사진은 고정 비율을 확보하며 없거나 로드에 실패하면 같은 크기의 선물 아이콘을 표시한다. 목록 카드는 대표 사진을 채워 보여주고 2장 이상이면 오른쪽 아래에 사진 장수 배지를 둔다.
물품 상세는 데스크톱에서 사진 갤러리와 정보의 2열, 900px 미만에서 1열이다. 갤러리는 1:1 영역에 사진 전체가 보이도록(contain) 표시하고, 가로 스크롤 스냅으로 넘기며, 44px 원형 이전/다음 버튼(양 끝에서는 숨김), 오른쪽 아래 ‘n / 전체’ 표시, 64px 썸네일 줄, 오른쪽 위 44px ‘크게 보기’ 버튼을 제공하며 사진 위에서는 확대 커서를 보인다. 크게 보기는 화면 전체를 덮는 어두운 뷰어로, 위쪽에 물품명·‘n / 전체’·닫기 버튼, 가운데에 화면을 채우는(contain) 사진, 양옆에 52px 이전/다음 버튼을 두고 기기 안전 영역을 반영한다. 정보 영역은 분류·상태 배지, 제목, 기부자, 좋아요, 시작가 패널, 경매 상태 안내, 설명 순서다.

## Shapes

12px 입력·버튼, 20px 카드, 24px 패널. 상태 표시는 작은 둥근 사각형이다.
일반 데이터 카드에는 클릭을 암시하는 포인터나 과한 호버 애니메이션을 붙이지 않는다.

## Components

`/guide`와 `/demo`는 로그인 없이 이용하는 사용자 학습 화면이다. 기존 색상·글자·패널·폼을 유지하며 `LearningLayout`의 사용자 가이드·샘플 체험 탐색과 실제 바자회로 돌아가기 링크를 공유한다. 가이드는 데스크톱 목차와 단계별 설명, 모바일 목차 목록을 사용한다. 샘플은 네 단계 탐색과 항상 보이는 체험 안내를 제공하고 `DonorFields`, `ItemFields`, `ItemPhotosField`, `ItemCard`, `LiveAuction`, `HistorySummary`, `PaySection`을 재사용한다. 낙찰·입금 단계에서는 계좌 복사 버튼 자리에 ‘예시 계좌 · 송금 불가’ 배지를 둔다. 체험용 물품 그림은 `/demo/`의 로컬 SVG이며 실제 물품 사진으로 사용하지 않는다.

공유 `.btn`, `.field`, `.badge`, `.panel` 및 `Icon`, `SecretInput`, `Form`, `Modal`, `ToastProvider`를 재사용한다.
홈은 ‘참여자로 등록하기’와 ‘기부자로 등록하기’를 구분하고, 기존 계정 로그인은 별도 행동으로 제공한다. 등록 폼은 Modal에 이름·4자리 PIN·PIN 확인 순서로 배치한다. 행사 전에도 등록·로그인·본인 정보 수정이 가능하며, 등록 후 안내 카드에서 물품 등록 또는 경매·낙찰 내역으로 이동한다. 내 정보는 공통 헤더에서 연다.
기부자 등록·수정은 이름과 기부 방식 순서로 구성한다. 자체 기부를 선택할 때만 계좌 입력을 표시하고, 기부처 기부는 바자회 지정 기부처 안내를 표시한다. 방식은 선택된 카드의 파란 경계와 네이티브 라디오로 표현한다.
`DonorFields`가 관리자와 본인 등록·수정 폼의 공통 표현을 소유한다. 내 정보에서 기부자 정보는 접힌 요약과 명시적인 수정 행동을 제공하며, 참여자는 같은 계정에 기부자 등록을 추가할 수 있다. 기부자 표시 이름과 로그인 이름은 레이블로 구분한다.
기부 물품 화면은 ‘전체 물품’과 ‘내 기부 물품’으로 나누고, 본인 물품 목록과 등록 폼을 페이지 안에 제공한다. 공개·본인 목록은 `ItemCard`를 공유하고, 본인 목록에는 경매 상태를 표시한다. `ItemFields`를 관리자 폼과 공유하고 본인 등록에서는 기부자를 읽기 전용으로 표시한다. 사진은 등록 전에 미리 보고 선택을 취소할 수 있다. 등록 성공·취소는 본인 목록으로 돌아가며 등록 버튼으로 포커스를 복원한다. 내 정보 팝업에는 기부자 정보와 로그인 이름·로그아웃만 남긴다.
물품 분류는 `Dropdown`으로 선택하고 네이티브 선택 목록의 키보드·모바일 동작을 유지한다. 시작가는 `WonInput`이 천 단위 쉼표와 오른쪽 ‘원’ 단위로 표시하며, 금액은 우측 정렬한다. `ItemPhotosField`는 최대 5장의 정사각형 미리 보기 격자, 첫 장의 파란 테두리와 ‘대표’ 배지, 사진별 빼기(오른쪽 위)와 ‘대표로’(아래 띠) 버튼, 사진 선택·추가 버튼, 장수와 처리 상태를 제공한다. 브라우저의 기본 파일 선택 문구 대신 앱의 안내를 사용한다.
낙찰 내역은 물품·기부자·낙찰 금액과 상태, 전체 합계를 보여주고 ‘정산하기’로 연결한다. 확인할 입금이 있으면 상단에 건수와 ‘받을 돈 확인하기’를 둔다. 낙찰자에게 보이는 경매 결과와 바자회 종료 화면의 주요 행동도 ‘정산하기’다.
정산하기(`/settlement`)는 ‘보낼 돈’을 기본으로 보여주며, 입금을 확인하는 계정에만 ‘보낼 돈’과 ‘받을 돈’ 탭을 둔다. `PaySection`은 보낼 금액을 크게, 확인 대기 금액을 따로 표시한다. 자체 기부자별 계좌와 바자회 지정 기부처의 공통 계좌로 물품을 묶고 확인자 안내·계좌 복사·입금 알림 행동을 함께 둔다. `ReceiveSection`은 낙찰자별로 묶고 확인 대기가 있는 낙찰자를 먼저 보여준다. 두 역할의 내역이 모두 있으면 ‘내 기부 물품’과 ‘바자회 지정 기부처’로 나눈다.
물품별 상태는 `PaymentStatusBadge`로 통일한다. ‘입금 전’은 호박색, ‘확인 대기’는 파란색, ‘입금 확인됨’은 초록색이다. 운영 설정의 공통 계좌 아래에는 ‘기부처 담당자’ 드롭다운을 둔다. 참가자 · 정산은 참가자별 요약 배지와 물품별 상태를 구분하고, 기부자나 담당자가 확인할 건에는 버튼 자리에 확인자 안내를 제공한다. 전체 확인·취소 팝업은 대상 계좌별 금액과 제외 건수를 구분한다. 좁은 화면에서는 긴 이름을 줄바꿈하고 물품명 아래에 금액·상태와 행동을 배치한다.
버튼에는 hover/focus/pressed/disabled/busy가 있으며, 기본 터치 영역은 44px 이상이다.
경고·삭제는 안전한 기본 행동과 구분하며, 최종 확인에만 강한 위험 색상을 사용한다.
비밀번호·PIN은 기본 마스킹, 보기 전환 버튼을 제공한다.
로딩은 작은 스피너와 텍스트, 실패는 재시도 행동, 빈 목록은 구체적인 안내를 제공한다.
네이티브 dialog가 포커스·배경 비활성화를 담당하고, 수동 popover 알림이 dialog 위에도 표시된다. 팝업 제목과 닫기 버튼은 고정하고 본문만 스크롤한다. 모바일 팝업은 화면 하단에서 넓게 표시하며 `useVisualViewport`의 `--visual-height`·`--visual-top`·`--visual-bottom`으로 키보드를 제외한 영역에 맞춘다. 화면 키보드가 열리면 하단 메뉴를 숨기고 입력 영역을 확보한다. 입력 글자는 최소 16px, 터치 버튼은 최소 44px, 물품 등록 완료 버튼은 52px를 사용한다. 사용자 화면 확대는 허용한다.

아이콘은 `Icon.jsx`의 일관된 선 아이콘이며 장식 그림은 `GiftIllustration.jsx`에 한정한다.
모션은 상태 변경을 위한 160–200ms 전환이 기본이다. reduced-motion에서는 이동·반복 효과와 낙찰 confetti를 줄인다.
문구는 한국어 해요체 중심으로 다음 행동을 알려준다. 금액은 콤마와 원 단위를 표시한다.

## Do's and Don'ts

- 행사 제목·실제 시작 일시와 서버에서 받은 금액을 유지한다. 남은 시간은 날짜와 시계를 나누지 않고 합산한 총시간으로 안내한다.
- 재사용되는 색상과 컴포넌트 변경은 런타임 기준과 이 문서를 함께 수정한다.
- 운영 화면에는 광고성 수치와 가짜 물품·참가자·기부금을 넣지 않는다. 사용자가 요청한 `/demo`에만 체험용임을 명시한 가상 데이터를 제공하며 실제 행사 데이터와 섞지 않는다.
- 과도한 배경 애니메이션, 글자 그라데이션, 저대비 회색 설명은 사용하지 않는다.
