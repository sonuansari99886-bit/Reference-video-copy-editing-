# ReferenceCut AI — Production Backend & Android APK Deployment Guide

ReferenceCut AI requires a Node.js 22 backend with **FFmpeg / FFprobe** and **Liberation fonts** installed for server-side video rendering, reference keyframe extraction, Gemini Vision analysis, audio transcription, Gemini TTS, and Pexels/Pixabay stock media proxy endpoints.

## 1. Required Environment Variables (Hosting Secrets)

Never place API keys inside frontend code (`src/`) or Android APK assets. Configure these on your Node/Docker host:

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Recommended | Enables Gemini Vision reference analysis, B-roll suggestions, speech transcription, and AI voiceover |
| `PEXELS_API_KEY` | Optional | Enables licensed Pexels stock video search & import |
| `PIXABAY_API_KEY` | Optional | Enables licensed Pixabay stock video search & import (also acts as fallback if Pexels fails) |
| `PORT` | Auto-injected | Listening port (defaults to `3000`, uses host `PORT` automatically) |
| `NODE_ENV` | `production` | Serves the compiled React bundle + Express API routes |
| `MAX_PROJECT_STORAGE_GB` | Optional | Project storage cap up to `100` GB (bounded by host free disk space); supports resumable chunked uploads |
| `S3_BUCKET` / `S3_ENDPOINT` / `S3_REGION` | Optional | Optional S3-compatible object storage endpoint configuration |

## 2. Option A — Deploy via Docker (Render, Railway, Fly.io, Google Cloud Run)

This repository includes a production `Dockerfile` (Node 22 + `ffmpeg` + `ffprobe` + `fonts-liberation`) and `render.yaml`:

### Render (Blueprint / Docker)
1. Push this repository to GitHub.
2. In Render Dashboard, click **New + -> Blueprint** (or **Web Service -> Docker**) and select `sonuansari99886-bit/Reference-video-copy-editing`.
3. Set `GEMINI_API_KEY`, `PEXELS_API_KEY`, and `PIXABAY_API_KEY` in the **Environment** tab.
4. Render deploys to a permanent HTTPS URL (for example `https://referencecut-ai-backend.onrender.com`) and checks `/api/health`.

### Railway / Cloud Run
- **Railway**: Connect the GitHub repo (auto-detects `Dockerfile`), add `GEMINI_API_KEY`, `PEXELS_API_KEY`, `PIXABAY_API_KEY` under **Variables**, and generate a public HTTPS domain.
- **Google Cloud Run**:
  ```bash
  gcloud run deploy referencecut-ai \
    --source . \
    --region asia-southeast1 \
    --allow-unauthenticated \
    --set-env-vars NODE_ENV=production \
    --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest
  ```

## 3. Connect Your Permanent HTTPS URL to the Android APK

Once your backend is live, verify it first:
```bash
curl -fsS https://YOUR-BACKEND-DOMAIN/api/health
```
Expected JSON response:
```json
{"ok":true,"ffmpegAvailable":true,"ffprobeAvailable":true,"geminiConfigured":true,...}
```

Then connect the Android APK in either of two ways:
1. **Bake the URL permanently into future APKs (Recommended)**:
   - In GitHub Repository **Settings -> Secrets and variables -> Actions -> Variables**, create variable `APP_URL` set to `https://YOUR-BACKEND-DOMAIN` (no trailing slash).
   - Re-run or push to trigger **Build and Publish Debug APK** (`.github/workflows/build-apk.yml` automatically passes `VITE_API_BASE_URL` into `npm run build`).
2. **Connect at runtime inside an already-installed APK**:
   - Open **Studio Settings -> Backend Server Connection**, enter `https://YOUR-BACKEND-DOMAIN`, and tap **Save & Test Connection**.
