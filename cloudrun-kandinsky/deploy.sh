#!/usr/bin/env bash
set -euo pipefail

# Run inside Google Cloud Shell (no local gcloud install needed) or any shell with gcloud logged in.
PROJECT_ID="${PROJECT_ID:?Set PROJECT_ID (e.g. export PROJECT_ID=my-gcp-project)}"
REGION="${REGION:-asia-southeast1}"
SERVICE_NAME="${SERVICE_NAME:-kandinsky-imagesr-api}"
REPO_NAME="${REPO_NAME:-upscale-repo}"
KANDINSKY_API_KEY="${KANDINSKY_API_KEY:?Set a strong random KANDINSKY_API_KEY}"

gcloud config set project "$PROJECT_ID"
gcloud services enable run.googleapis.com artifactregistry.googleapis.com cloudbuild.googleapis.com

gcloud artifacts repositories describe "$REPO_NAME" --location="$REGION" >/dev/null 2>&1 || \
  gcloud artifacts repositories create "$REPO_NAME" \
    --repository-format=docker \
    --location="$REGION" \
    --description="AI Photo Upscale GPU images"

IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}/${SERVICE_NAME}:latest"

# Cloud Build builds the Docker image on Google Cloud (no local upload bandwidth needed)
gcloud builds submit --tag "$IMAGE_URI" .

# Deploy to Cloud Run GPU (NVIDIA L4) with scale-to-zero and max-instances=1 cost guard
gcloud run deploy "$SERVICE_NAME" \
  --image "$IMAGE_URI" \
  --region "$REGION" \
  --gpu 1 \
  --gpu-type nvidia-l4 \
  --cpu 4 \
  --memory 16Gi \
  --min-instances 0 \
  --max-instances 1 \
  --concurrency 1 \
  --timeout 300 \
  --no-gpu-zonal-redundancy \
  --no-cpu-throttling \
  --allow-unauthenticated \
  --set-env-vars "KANDINSKY_API_KEY=${KANDINSKY_API_KEY},ISR_MAX_OUTPUT_SIDE=8192"

SERVICE_URL="$(gcloud run services describe "$SERVICE_NAME" --region "$REGION" --format='value(status.url)')"
echo ""
echo "Deployed Cloud Run GPU URL: ${SERVICE_URL}"
echo "Next steps in ai-photo-upscale-web:"
echo "  1. Set KANDINSKY_BACKEND=\"cloudrun\" and KANDINSKY_CLOUDRUN_URL=\"${SERVICE_URL}\" in wrangler.jsonc"
echo "  2. Run: npx wrangler secret put KANDINSKY_API_KEY   (paste the same key)"
echo "  3. Run: npm run deploy"
