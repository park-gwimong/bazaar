# Ubuntu 서버 배포

이 문서는 Docker가 설치된 Ubuntu 서버 한 대에 앱과 Caddy(HTTPS)를 함께 올리는 방법입니다. 예시는 서버의 `/opt/bazaar`에 배포하고 도메인이 `bazaar.example.com`이라고 가정합니다. 자신의 값으로 바꿔 사용하세요.

참가자 주소는 `https://bazaar.example.com`, 관리자 주소는 `https://bazaar.example.com/admin`입니다. 사용자 안내(`/guide`)와 가상 데이터 체험(`/demo/`)은 로그인이 필요 없고 실제 행사 데이터에 접근하지 않습니다.

첫 배포는 새 데이터베이스로 시작합니다. 관리자 **운영 설정**에서 행사 일시와 지정 기부처·공통 계좌를 설정하세요.

`compose.yml`은 앱과 Caddy를 실행합니다. 외부에는 80/443 포트만 열고, 앱의 3000 포트는 Docker 네트워크 안에서만 사용합니다. 서버의 네트워크 접근 제어에서도 TCP 80/443을 허용해야 합니다. UDP 443은 HTTP/3용이며 선택 사항입니다. HTTP 접속은 HTTPS로 이동합니다.

## 설정

이 폴더의 `compose.yml`, `Caddyfile`을 서버의 `/opt/bazaar`에 복사하고 아래 두 파일을 만듭니다.

- `.env`: `APP_IMAGE`(실행할 이미지 태그)와 `DOMAIN`(서비스 도메인). `.env.example` 참고. 도메인의 DNS A 레코드는 서버의 공인 IP를 가리켜야 합니다.
- `Caddyfile`: `DOMAIN`으로 받은 도메인을 앱으로 연결합니다. 서버 IP로 접속한 사람을 도메인으로 보내려면 파일 안의 주석 처리된 블록을 사용합니다.
- `credentials.env`: `ADMIN_PASSWORD=...`와 선택 사항인 `EVENT_TITLE=...`. 값은 따옴표 없이 한 줄로 기록하며 `$` 등은 그대로 전달됩니다. 권한은 `600`으로 유지합니다.
- 앱의 `TRUST_PROXY=1`은 Caddy를 거친 HTTPS와 실제 클라이언트 주소를 인식합니다. 이 설정으로 앱의 포트를 외부에 직접 노출하면 안 됩니다.
- 데이터베이스와 사진은 `bazaar_bazaar_data`, 인증서와 갱신 정보는 `bazaar_caddy_data` 볼륨에 보관합니다. `docker compose down -v`는 이 데이터를 삭제하므로 사용하지 않습니다.

Caddy는 도메인의 Let's Encrypt 인증서를 자동 발급·갱신합니다. IP 리디렉션 블록을 켜면 HTTPS IP 접속도 리디렉션할 수 있도록 [IP 인증서](https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability/)를 `shortlived` 프로필로 계속 갱신합니다. IP 인증서는 약 6일간 유효하므로 서버와 80/443 포트가 계속 접근 가능해야 합니다. `default_sni`는 공인 IP가 NAT를 통해 연결되는 환경에서도 IP 인증서를 선택하도록 합니다.

## 확인 및 재시작

서버에서 실행합니다.

```sh
cd /opt/bazaar
docker compose ps
docker compose logs --tail 50 app proxy
docker compose restart
curl -fsS https://bazaar.example.com/api/public/state
```

Docker 서비스는 부팅 시 실행되며, 두 컨테이너에 `restart: unless-stopped`를 적용합니다. 로그는 서비스별 최대 30MB로 순환합니다.

Caddyfile만 변경할 때는 파일을 제자리에서 수정한 뒤 검증하고 다시 읽습니다. 앱을 재시작할 필요는 없습니다. 파일 바인드 마운트를 사용하므로 다른 파일을 `mv`로 덮어쓰지 않습니다.

```sh
docker compose exec -T proxy caddy validate --config /etc/caddy/Caddyfile
docker compose exec -T proxy caddy reload --config /etc/caddy/Caddyfile
```

## 자동 배포 (GitHub Actions)

자동 배포는 선택 사항입니다. 운영 서버에 저장소용 self-hosted 러너(`self-hosted`, `Linux` 라벨)를 설치하고, 저장소 변수 `DEPLOY_DOMAIN`(**Settings → Secrets and variables → Actions → Variables**)에 서비스 도메인을 넣습니다. 변수가 없으면 Deploy 작업은 건너뜁니다. `master`에 푸시해 **CI**가 성공하면 `.github/workflows/deploy.yml`이 러너에서 다음을 실행합니다. GitHub의 **Actions → Deploy → Run workflow**로 직접 실행할 수도 있습니다.

1. 커밋을 체크아웃해 서버에서 `bazaar-app:YYYYMMDD-<커밋7자리>` 이미지를 빌드합니다.
2. 아래 [데이터 백업](#데이터-백업) 방식으로 DB 스냅샷을 `/data/backups`에 만듭니다. 최근 20개만 유지합니다.
3. `/opt/bazaar/.env`의 `APP_IMAGE`를 새 이미지로 바꾸고 `docker compose up -d --wait`로 재시작합니다.
4. 컨테이너 안과 Caddy(HTTPS)를 거쳐 `/api/public/state` 응답을 확인합니다. 실패하면 이전 `APP_IMAGE`로 되돌려 재시작합니다.
5. 성공하면 최근 5개를 제외한 `bazaar-app` 이미지를 정리합니다.

워크플로는 `APP_IMAGE`만 바꿉니다. `compose.yml`, `Caddyfile`, `credentials.env`는 서버의 파일을 그대로 사용하므로 변경 시 아래 안내대로 직접 반영합니다. 러너 실행 계정(`ubuntu`)은 `docker` 그룹에 속하고, `/opt/bazaar`에 들어갈 수 있어야(`x`) 하며, `/opt/bazaar/.env` 쓰기와 `/opt/bazaar/credentials.env` 읽기 권한이 있어야 합니다. `docker compose`는 모든 명령에서 `credentials.env`를 읽습니다. 권한이 부족하면 사전 점검 단계에서 서버를 변경하기 전에 중단합니다.

### 공개 저장소에서 주의할 점

self-hosted 러너는 워크플로가 시키는 명령을 서버에서 그대로 실행합니다. 저장소가 공개라면 다음을 함께 설정하세요.

- **Settings → Actions → General → Approval for running fork pull request workflows**를 *Require approval for all external contributors*로 둡니다.
- 외부 Pull Request의 워크플로 실행을 승인하기 전에 `.github/workflows/` 변경 여부를 확인합니다.
- `master`에 브랜치 보호(PR, CI 통과 필수)를 적용합니다.

### 배포 승인

GitHub **Settings → Environments → production**에 다음 보호 규칙을 설정합니다.

- **Required reviewers**: 배포를 승인할 사람. 본인이 푸시한 배포도 승인할 수 있도록 *Prevent self-review*는 끕니다.
- **Deployment branches**: `master`만 허용합니다. 다른 브랜치에서 Deploy를 수동 실행하면 승인 단계 전에 거부됩니다.

CI가 성공하면 Deploy 실행이 **Waiting** 상태로 멈추고 승인자에게 알림이 갑니다. Actions의 해당 실행 화면에서 **Review deployments → production → Approve and deploy**를 누르면 배포가 시작되고, **Reject**하면 서버를 변경하지 않고 끝납니다. 30일 안에 승인하지 않으면 자동 취소됩니다. 배포는 한 번에 하나만 실행됩니다(`concurrency: deploy-production`). 여러 커밋이 연달아 푸시되어 승인 대기가 쌓이면 최신 커밋의 실행을 승인하고 나머지는 거절합니다. 각 배포는 해당 커밋 전체를 빌드하므로 최신 실행만으로 이전 변경도 함께 반영됩니다.

롤백은 이전 이미지를 사용하며 DB는 되돌리지 않습니다. 스키마 변경을 되돌려야 할 때는 배포 직전 백업으로 DB를 복구합니다.

## 수동 업데이트

로컬 작업 폴더에서 버전 태그를 변경해 이미지를 빌드하고 저장합니다. 커밋되지 않은 최신 코드도 이미지에 포함됩니다. `.env`, 로컬 DB, 사진은 이미지에 포함되지 않습니다.

```sh
docker build --platform linux/amd64 -t bazaar-app:VERSION .
docker save -o bazaar-app-VERSION.tar bazaar-app:VERSION
scp bazaar-app-VERSION.tar USER@SERVER:/opt/bazaar/
```

서버에서 아래 명령을 실행합니다.

```sh
cd /opt/bazaar
docker load -i bazaar-app-VERSION.tar
# 먼저 아래 방식으로 DB를 백업합니다.
# .env의 APP_IMAGE를 bazaar-app:VERSION으로 변경합니다.
docker compose up -d --wait
docker compose ps
curl -fsS https://bazaar.example.com/api/public/state
```

이전 이미지 태그를 보관하면 `.env`의 `APP_IMAGE`를 이전 값으로 되돌려 같은 명령으로 복구할 수 있습니다. 데이터 스키마가 변경된 버전은 해당 버전의 DB 백업과 함께 복구해야 합니다.

## 데이터 백업

운영 중인 SQLite 파일을 직접 복사하지 않고 SQLite 백업 API를 사용합니다. 아래 명령은 DB 볼륨 안에 스냅샷을 만듭니다. DB와 사진 백업은 서버 외부에도 보관하세요.

```sh
cd /opt/bazaar
docker compose exec -T app node -e 'const fs=require("node:fs"); const Database=require("better-sqlite3"); const db=new Database("/data/bazaar.db",{readonly:true}); fs.mkdirSync("/data/backups",{recursive:true}); const file="/data/backups/bazaar-"+new Date().toISOString().replaceAll(":","-")+".db"; db.backup(file).then(()=>{db.close(); console.log(file);});'
# 위 명령이 출력한 파일 경로를 사용합니다.
docker cp bazaar-app:/data/backups/FILE.db ./FILE.db
docker cp bazaar-app:/data/uploads ./uploads-backup
```

기부자 계좌와 참가자 정보가 포함되므로 백업 폴더와 파일 접근 권한을 제한합니다.
