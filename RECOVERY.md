# 복구 상태

## 확보한 파일

`recovered-production/`의 파일은 현재 공개 사이트의 HTTP 응답에서 확보했다. JavaScript와 CSS의 공개 파일명은 직전 배포 기록과 일치한다.

- `assets/index-YnSr_j3d.js`
- `assets/index-D_ei5na6.css`

JavaScript의 공개 소스맵 URL은 404를 반환했다. 이 디렉터리의 압축된 JavaScript는 원본 TypeScript가 아니다. Cloudflare 인증 후 현재 배포된 Workers 서버 번들과 소스맵도 받았다.

- `recovered-worker/index.js`와 `index.js.map`: Cloudflare에서 내려받은 파일
- `src/`와 `worker/`: 소스맵에서 그대로 추출한 자체 TypeScript 7개
- `wrangler.recovered.json`: 배포 설정을 바탕으로 작성했다. Wrangler 모의 배포에서 번들과 Assets, 분당 120건의 요청 제한 바인딩을 확인했다.

## 재구성 전 누락된 원본

이전 작업 경로는 `/workspace/little-orchard`, 이전 소스 패키지는 `/workspace/little-orchard-ready.zip`이었다. 현재 연결된 환경에는 두 경로 모두 없다. ZIP은 직전 작업 기록에서 61개 파일로 확인했지만 현재 다시 읽거나 업로드할 수 없다.

이전 원본 패키지에 들어 있던 파일이다.

- 서버 소스맵에 없는 프런트엔드 TypeScript와 SVG 제작 코드
- 서버 소스맵에 없는 별도 서버 설정용 코드
- `db/`의 PostgreSQL 스키마와 미적용 결제 원장 설계
- `scripts/`의 게임·꾸미기·상점 브라우저 검사
- `public/`, `design/` 및 원래의 `index.html`
- `package.json`, `package-lock.json`, `tsconfig.json`, Vite·Wrangler 설정
- 원래의 `README.md`, `IMPLEMENTATION.md`, `COMMERCE.md`

복구 시 원본으로부터 변경 내역을 검토하고, 비밀키·개인 인증 파일·`.dev.vars`·`.env`·`node_modules`를 제외한 뒤 커밋한다. 운영 서비스 배포는 별도 작업이다.

## 직전 작업 기록의 구현 상태

아래는 이전 작업 기록을 보존한 설명이며 현재 환경에서 원본 테스트를 다시 실행했다는 뜻은 아니다.

- Cloudflare Workers로 배포한 반응형 가족 게임. Neon Postgres는 Hyperdrive로, 파일은 R2로 연결하도록 설계했으나 직전 공개 배포에서는 해당 저장 바인딩이 연결되지 않아 기기 저장 모드로 동작했다.
- 30개 스테이지. 상하좌우로 연결된 같은 과일을 모으며 스테이지별 한 종류의 목표 과일만 수집량에 반영한다. 목표가 아닌 과일도 정리할 수 있다.
- 별 15개마다 꾸미기 아이템 하나를 지급한다. 별을 소비하지 않으며 중복 지급을 방지한다. 친구 보상은 별도의 레벨 조건을 따른다.
- 꾸미기 아이템 48종: 튜브·식물·가구·놀이시설, 분류별 12종. 플레이로 얻은 코인으로 구매하며 수량을 관리한다.
- 넓은 수영장에 친구·장식을 직접 배치한다. 마우스·터치 드래그, 가로 탐색, 경계 이동, 배치 저장을 지원한다.
- 코인 충전 상품 3종은 예정 가격을 보여 주는 비활성 미리보기다. 실제 결제·지급은 구현 완료된 상태가 아니다. 결제사, 서버 저장, 구매자 계정·복구 연결이 필요하다.
- Pretendard 다이나믹 서브셋을 사용한다.
- 마지막으로 기록된 Workers 버전: `bfd6f88e-c7ad-432a-a085-2c8cf6f8095c`. 이 값은 이전 배포 기록이다. 이번 회수는 Cloudflare 관리 API의 현재 스크립트 응답을 사용했다.
- 이전 원본에서 단위·서버 검사 26개, 빌드, Chromium·WebKit 상점·보상 검사가 통과한 기록이 있다. 현재 원본이 없어 이 검사를 재실행할 수 없다.

이번 GitHub 백업은 공개 서비스의 코드·DB·사용자 저장 기록을 변경하지 않는다.

## 수정 가능한 프로젝트 재구성

이제 저장소 루트에서 `npm ci`, `npm run dev`, `npm run build`를 실행할 수 있다. `wrangler.jsonc`는 복구된 TypeScript 서버를 직접 빌드하고 `dist/`를 제공한다. `wrangler.recovered.json`은 회수한 번들을 실행하는 설정이다.

- 서버 소스맵에서 추출한 TypeScript 7개를 게임 규칙, 저장 형식, 서버 API에 그대로 사용한다.
- 회수한 프런트엔드 번들에서 화면, CSS, 그림, 저장 연결, 드래그를 편집 가능한 파일로 복원했다. 브라우저 저장 키와 기존 데이터 형식을 유지한다. 복구 전 번들은 별도 보관한다.
- 실제 서버 쿼리에 맞춰 초기 PostgreSQL 마이그레이션을 다시 작성했다. 운영 DB에 적용하지 않았다.
- 별 15개 보상, 상점 구매, 기존 저장 데이터, 드래그 배치를 확인하는 테스트를 새로 작성했다.

원본 ZIP의 UI TypeScript, 디자인 파일, 테스트 스위트, 별도 설정 도구 및 결제 원장 초안은 확보하지 못했다. 현재 UI 모듈과 마이그레이션은 운영 배포본에서 확인할 수 있는 동작을 바탕으로 재구성했다.
