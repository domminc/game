# 작은 과수원

과일을 모아 친구와 꾸미기 선물을 얻고, 우리 정원을 꾸미는 가족 게임입니다. [공개 게임](https://game.jejulands.com)

Node.js 22.18 이상을 사용합니다.

```sh
npm ci
npm run dev
```

`npm run build`로 정적 파일을 `dist/`에 만들고, `npm run dev:worker`로 Workers API와 함께 확인할 수 있습니다. `npm run check:worker`는 이미 빌드한 파일로 모의 배포를 실행합니다.

- `src/`에는 게임 규칙, 저장 형식, 화면, 일러스트, 드래그 처리가 있습니다.
- `worker/`는 게임 API, 정적 파일 제공과 세션을 처리합니다.
- `db/001_orchard.sql`은 복구한 API의 쿼리에 맞춰 다시 작성한 Neon Postgres 초기 스키마입니다.
- `recovered-production/`과 `recovered-worker/`에는 이관할 때 확보한 배포본이 있습니다. 복구 범위는 [RECOVERY.md](RECOVERY.md)에 기록했습니다.

```sh
npm test
npx playwright-core install chromium
npm run build
npm run test:browser
```

이미 설치한 Chromium을 사용하려면 `CHROMIUM_PATH=/path/to/chromium npm run test:browser`를 실행합니다.

서버 저장을 켜려면 게임 전용 Neon 데이터베이스에 스키마를 적용하고, Wrangler에 `HYPERDRIVE`와 비공개 R2 버킷의 `MEDIA` 바인딩을 추가합니다. `SESSION_SECRET`은 32자 이상의 무작위 값으로 Workers Secret에 설정합니다. 바인딩과 시크릿이 빠져 있으면 브라우저에 저장합니다. 상점의 꾸미기 묶음은 판매 전 미리보기이며 결제는 연결되어 있지 않습니다.

화면은 Figma "06 · 작은 과수원 전체 개편 — 과일 가게"를 기준으로 하며, 개편 화면의 스타일은 `src/orchard.css`에 있습니다.
