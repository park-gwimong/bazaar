---
version: alpha
name: Charity Bazaar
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

# Charity Bazaar Design System

## Overview

### Creative North Star

토스의 명확한 글자 계층과 절제된 색상을 참고한 한국어 자선 경매 앱.
참가자는 휴대폰에서 물품을 살펴보고 입찰하며, 운영자는 등록·진행·정산을 관리한다.
첫 화면의 파란 선물 일러스트가 나눔의 성격을 전달하고, 실제 경매에서는 금액과 행동에 집중한다.

사용자의 2026-11-30 UI 개선 요청에 따라 기존 어두운 배경·붉은 강조색을 밝은 화면·파란 행동색으로 전환했다.
대상은 README에 정의된 사내·동호회 바자회이며, 기능과 서버 경매 규칙은 유지한다.
UI 언어는 한국어, 숫자·날짜는 ko-KR이다. 날짜는 기존의 접속 기기 시간대 정책을 유지한다.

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
| primary-soft, illustration | `--primary-soft`, `--primary-art` | badges, price panel, brand mark |
| background, surface, surface-muted | `--background`, `--surface`, `--surface-muted` | page, panel, field |
| text, secondary-text, muted-text | `--text-strong`, `--text-body`, `--text-muted` | body, Tailwind gray aliases |
| border | `--line` | panels and dividers |
| danger, success, warning | `--color-danger`, `--color-success`, `--color-warning` | semantic badges and actions |
| typography.sans | `--font-sans` | body, Tailwind sans/mono aliases |
| rounded.control, rounded.panel | `--radius-control`, `--radius-panel` | field, button, panel, dialog |

## Typography

SIL OFL의 Noto Sans KR 가변 폰트를 로컬로 제공한다. 라이선스는 `frontend/public/fonts/OFL.txt`에 보관한다.
본문은 16px/1.6, 일반 설명·레이블은 14px 이상, 보조 메타데이터는 12px이다.
화면 제목은 24–28px, 첫 화면의 핵심 문구는 반응형 32–52px이다.
가격과 타이머는 같은 서체의 tabular-nums를 사용해 숫자 변경에 따른 흔들림을 줄인다.

## Layout

최대 1160px의 문서 스크롤 레이아웃, 모바일 좌우 20px, 큰 화면 32px.
첫 화면은 데스크톱 2열, 768px 미만에서 1열이다. 물품은 1/2/3열로 변한다.
공통 헤더의 주요 메뉴는 홈·기부 물품·낙찰 내역·경매다. 모바일에서도 네 메뉴를 같은 위치에 표시하고 현재 화면은 파란 글자와 아래 선으로 구분한다. 홈은 시작 전 행사 안내·참여·물품 미리 보기를 제공하고, 로그인한 참가자에게는 행사 시작 즉시 경매 화면으로 바뀌며 종료 후 결과를 표시한다. 비로그인 상태에서는 등록·로그인 안내를 유지한다. 목록은 각 메인 화면의 문서 스크롤로 제공한다.
실시간 경매는 입찰 패널과 순위의 2열을 모바일에서 세로로 배치한다.
고정 높이로 폼을 자르지 않으며 순위·팝업처럼 긴 내부 목록만 높이를 제한한다.

## Elevation & Depth

패널은 얇은 경계선으로 구분한다. 그림자는 참여 패널·팝업·알림에 제한한다.
물품 사진은 고정 비율을 확보하며 없거나 로드에 실패하면 같은 크기의 선물 아이콘을 표시한다.

## Shapes

12px 입력·버튼, 20px 카드, 24px 패널. 상태 표시는 작은 둥근 사각형이다.
일반 데이터 카드에는 클릭을 암시하는 포인터나 과한 호버 애니메이션을 붙이지 않는다.

## Components

공유 `.btn`, `.field`, `.badge`, `.panel` 및 `Icon`, `SecretInput`, `Form`, `Modal`, `ToastProvider`를 재사용한다.
홈은 ‘참여자로 등록하기’와 ‘기부자로 등록하기’를 구분하고, 기존 계정 로그인은 별도 행동으로 제공한다. 등록 폼은 Modal에 이름·4자리 PIN·PIN 확인 순서로 배치한다. 행사 전에도 등록·로그인·본인 정보 수정이 가능하며, 등록 후 안내 카드에서 물품 등록 또는 경매·낙찰 내역으로 이동한다. 내 정보는 공통 헤더에서 연다.
기부자 등록·수정은 이름과 기부 방식 순서로 구성한다. 자체 기부를 선택할 때만 계좌 입력을 표시하고, 기부처 기부는 바자회 지정 기부처 안내를 표시한다. 방식은 선택된 카드의 파란 경계와 네이티브 라디오로 표현한다.
`DonorFields`가 관리자와 본인 등록·수정 폼의 공통 표현을 소유한다. 내 정보에서 기부자 정보는 접힌 요약과 명시적인 수정 행동을 제공하며, 참여자는 같은 계정에 기부자 등록을 추가할 수 있다. 기부자 표시 이름과 로그인 이름은 레이블로 구분한다.
기부 물품 화면은 ‘전체 물품’과 ‘내 기부 물품’으로 나누고, 본인 물품 목록과 등록 폼을 페이지 안에 제공한다. 공개·본인 목록은 `ItemCard`를 공유하고, 본인 목록에는 경매 상태를 표시한다. `ItemFields`를 관리자 폼과 공유하고 본인 등록에서는 기부자를 읽기 전용으로 표시한다. 사진은 등록 전에 미리 보고 선택을 취소할 수 있다. 등록 성공·취소는 본인 목록으로 돌아가며 등록 버튼으로 포커스를 복원한다. 내 정보 팝업에는 기부자 정보와 로그인 이름·로그아웃만 남긴다.
물품 분류는 `Dropdown`으로 선택하고 네이티브 선택 목록의 키보드·모바일 동작을 유지한다. 시작가는 `WonInput`이 천 단위 쉼표와 오른쪽 ‘원’ 단위로 표시하며, 금액은 우측 정렬한다. `ItemPhotoField`는 사진 선택·바꾸기 버튼, 파일명·처리 상태, 미리 보기와 삭제 행동을 제공한다. 브라우저의 기본 파일 선택 문구 대신 앱의 안내를 사용한다.
정산과 참가자 내역은 자체 기부자별 계좌와 바자회 지정 기부처의 공통 계좌로 물품·금액을 묶는다. 물품마다 기부자를 표시하며, 확인 시각과 취소 행동을 가까이 배치한다. 좁은 화면에서는 물품명과 금액·행동을 두 줄로 배치한다.
버튼에는 hover/focus/pressed/disabled/busy가 있으며, 기본 터치 영역은 44px 이상이다.
경고·삭제는 안전한 기본 행동과 구분하며, 최종 확인에만 강한 위험 색상을 사용한다.
비밀번호·PIN은 기본 마스킹, 보기 전환 버튼을 제공한다.
로딩은 작은 스피너와 텍스트, 실패는 재시도 행동, 빈 목록은 구체적인 안내를 제공한다.
네이티브 dialog가 포커스·배경 비활성화를 담당하고, 수동 popover 알림이 dialog 위에도 표시된다.

아이콘은 `Icon.jsx`의 일관된 선 아이콘이며 장식 그림은 `GiftIllustration.jsx`에 한정한다.
모션은 상태 변경을 위한 160–200ms 전환이 기본이다. reduced-motion에서는 이동·반복 효과와 낙찰 confetti를 줄인다.
문구는 한국어 해요체 중심으로 다음 행동을 알려준다. 금액은 콤마와 원 단위를 표시한다.

## Do's and Don'ts

- 행사 제목·D-day·실제 시작 일시와 서버에서 받은 금액을 유지한다.
- 재사용되는 색상과 컴포넌트 변경은 런타임 기준과 이 문서를 함께 수정한다.
- 광고성 수치, 가짜 물품, 가짜 참가자·기부금은 제품에 넣지 않는다.
- 과도한 배경 애니메이션, 글자 그라데이션, 저대비 회색 설명은 사용하지 않는다.
