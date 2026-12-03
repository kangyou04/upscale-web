# AI 사진 업스케일 (Cloudflare WebGPU + Kandinsky AI 하이브리드)

구글·네이버 SEO와 자체 도메인 운영에 맞춰 제작된 Cloudflare Workers + Static Assets 기반 사진 업스케일 웹앱입니다.

- **기본 모드 (서버비 \$0, 무제한)**: 방문자 브라우저 WebGPU / WASM에서 `realesr-general-x4v3.onnx` (4.64 MB, BSD-3-Clause)로 타일링 2배·4배 업스케일링 (사진 서버 미전송)
- **고화질 모드 (선택)**: 원격 Kandinsky ImageSR 2.0 서버(초기: Hugging Face Space, 추후 `KANDINSKY_SPACE_URL` 환경변수만 교체해 Modal/Runpod으로 전환 가능)
- **다국어 & SEO**: `/`, `/en`, `/ja`, `/zh` 경로별 SSR HTML, `canonical`, `hreflang`, `og:*`, JSON-LD, `/robots.txt`, `/sitemap.xml`, `/privacy`, `/licenses`

## 명령어

```bash
npm run build   # ONNX Runtime Web 벤더 동기화 + 파일 검사 + 단위 테스트
npm run test    # Worker SEO/라우팅 테스트
npm run dev     # 로컬 프리뷰 (Wrangler)
npm run deploy  # Cloudflare Workers 배포
```

## 도메인 및 검색엔진 등록 설정

`wrangler.jsonc`의 `vars`에서 아래 값을 실제 값으로 변경한 뒤 `npm run deploy`를 실행하세요.

- `SITE_ORIGIN`: 실제 연결한 자체 도메인 (예: `https://upscale.yourdomain.com`)
- `GOOGLE_SITE_VERIFICATION`: Google Search Console HTML 태그 인증 값
- `NAVER_SITE_VERIFICATION`: 네이버 서치어드바이저 HTML 태그 인증 값
- `KANDINSKY_SPACE_URL`: 원격 Kandinsky GPU 엔드포인트 URL
