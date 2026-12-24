# 작은 과수원 · 과일 수영장

공개 게임: https://game.jejulands.com

**현재 저장소는 프런트엔드와 Workers 배포본, Workers 소스맵에서 복구한 TypeScript를 보관합니다. 원본 소스 전체의 이관은 아직 완료되지 않았습니다.**

- `recovered-production/`: 공개 사이트에서 내려받은 HTML, JavaScript, CSS, 아이콘, 웹 앱 매니페스트, 서비스 워커
- `recovered-worker/`: Cloudflare에서 내려받은 서버 번들과 소스맵
- `src/`와 `worker/`: 서버 소스맵에서 복구한 TypeScript 원본 7개
- `wrangler.recovered.json`: 배포본과 운영 바인딩을 바탕으로 작성한 Wrangler 설정
- `production-files.json`: 각 파일의 원본 URL, 크기, SHA-256, 수집 시각
- `RECOVERY.md`: 원본 복구가 필요한 파일과 이전 구현 상태

배포본을 로컬에서 실행하려면 다음 명령을 사용합니다.

```sh
python3 -m http.server 3000 --bind 127.0.0.1 --directory recovered-production
```

이후 `http://127.0.0.1:3000`을 엽니다. 이 명령은 정적 파일만 제공합니다. 서버와 함께 로컬에서 실행하려면 `npx wrangler dev --config wrangler.recovered.json`을 사용합니다. 서버 연결이 없을 때의 기기 저장 모드가 배포 JavaScript에 포함되어 있습니다. 저장 기록은 브라우저 출처별로 분리되므로 공개 사이트의 기록이 로컬 주소로 자동 이동하지 않습니다.

공개 HTTP 응답을 그대로 보관했으므로 HTML에는 Cloudflare가 삽입한 분석 스크립트가 들어갈 수 있습니다. Pretendard 다이나믹 서브셋 등 외부 서비스는 이 백업에 내려받지 않았습니다.
