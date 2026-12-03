# Kandinsky ImageSR 2.0 — Google Cloud Run GPU (NVIDIA L4) 배포 가이드

Google AI Ultra 요금제에 포함된 **Google Cloud 월간 크레딧**으로 Kandinsky ImageSR 2.0을 Scale-to-Zero(`min-instances=0`) 방식으로 운영하기 위한 백엔드 패키지입니다.

## 1. AI Ultra 월간 Google Cloud 크레딧 활성화
1. Google AI Ultra 계정으로 [Google Developer Program](https://developers.google.com/program)에 접속해 혜택을 활성화합니다.
2. Google Cloud Console → **결제(Billing)**에서 월간 크레딧이 적용된 결제 계정을 프로젝트에 연결합니다.
3. **결제 → 예산 및 알림**에서 월간 크레딧 한도(예: \$40 또는 \$100)에 맞춰 50% / 80% / 100% 이메일 알림을 설정하세요.

## 2. 배포 방법 (로컬 `gcloud` 설치 없이 Cloud Shell로 바로 배포)
1. [Google Cloud Console](https://console.cloud.google.com/) 우측 상단의 **Cloud Shell** 아이콘을 엽니다.
2. 이 `cloudrun-kandinsky` 폴더를 업로드(또는 Git clone)한 뒤 폴더로 이동합니다.
3. 아래 명령을 실행합니다.

```bash
export PROJECT_ID="내-GCP-프로젝트-ID"
export REGION="us-central1"
export KANDINSKY_API_KEY="$(openssl rand -hex 32)"
echo "SAVE THIS KEY FOR CLOUDFLARE: $KANDINSKY_API_KEY"
bash deploy.sh
```

> **비용 안전 설정 (`deploy.sh`에 이미 포함)**
> - `--min-instances 0`: 사용하지 않을 때 GPU 비용 **\$0**
> - `--max-instances 1`: 동시 트래픽 폭주로 인한 예상치 못한 과금 방지
> - `--no-gpu-zonal-redundancy`: L4 온디맨드 최저 단가 적용
> - `KANDINSKY_API_KEY`: Cloudflare Worker 프록시 외 외부 직접 호출 차단

## 3. 웹사이트(Cloudflare Worker)에 연결
배포 완료 후 출력된 `https://kandinsky-imagesr-api-xxxx.run.app` 주소를 `ai-photo-upscale-web` 루트에 반영합니다.

1. `wrangler.jsonc`의 `vars` 수정:
   ```jsonc
   "KANDINSKY_BACKEND": "cloudrun",
   "KANDINSKY_CLOUDRUN_URL": "https://kandinsky-imagesr-api-xxxx.run.app"
   ```
2. 비밀키 등록 (평문 저장 금지):
   ```bash
   npx wrangler secret put KANDINSKY_API_KEY
   ```
3. 재배포:
   ```bash
   npm run deploy
   ```
