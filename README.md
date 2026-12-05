# UCHIHA NIGHT Build System — Full Edition

This repository contains the Vercel frontend/API, Cloudflare Worker + R2 storage service, and GitHub Actions Flutter/Gradle build engine.

## Architecture

Browser → Vercel API (private GitHub token) → Cloudflare Worker/R2 → GitHub Actions (Flutter stable + JDK 17 + Gradle) → GitHub Release APK/AAB → Worker job status → Browser console.

The GitHub token is used only by Vercel serverless functions. Never expose it as a `VITE_` variable or in browser code.

## 1. Deploy the GitHub build runner repository

Create a GitHub repository for this complete project. Push all files to its `main` branch.

In GitHub repository Settings → Actions → General:
- Allow GitHub Actions.
- Workflow permissions: **Read and write permissions** (needed to create Release assets).
- Allow actions used by this workflow, including `actions/checkout`, `actions/setup-java`, `subosito/flutter-action`, `actions/upload-artifact`, `softprops/action-gh-release`.

Add GitHub Actions repository secrets:
- `WORKER_URL` = `https://proxy.alyzsaderz.workers.dev`
- `WORKER_INTERNAL_SECRET` = same value as Vercel `WORKER_INTERNAL_SECRET`.

The workflow is `.github/workflows/flutter-android.yml`. It accepts workflow_dispatch inputs and runs the actual Flutter/Gradle compiler. APK/AAB is uploaded as a GitHub Actions artifact and published as a GitHub Release asset. For private repositories, the release asset download requires GitHub authentication.

## 2. Cloudflare Worker setup

Create an R2 bucket named `uchiha-night-builds` and a KV namespace. Copy its namespace ID into `worker/wrangler.toml`.

From the `worker` directory:
```bash
npm install -g wrangler
wrangler login
wrangler secret put UPLOAD_SIGNING_SECRET
wrangler secret put WORKER_INTERNAL_SECRET
wrangler deploy
```
Both secrets must match the corresponding Vercel environment variables. Set `ALLOWED_ORIGIN` in `wrangler.toml` to the deployed Vercel domain. Bindings are named `BUILDS` (R2) and `JOBS` (KV).

Worker routes:
- `GET /health`
- `POST /upload` — one-time signed ticket + multipart ZIP, writes to R2.
- `GET /jobs/:id` — public opaque job status/events.
- `PUT /internal/jobs/:id` — initialize job, protected by internal secret.
- `POST /internal/jobs/:id/events` — append build event/update state, protected.
- `GET /internal/download/:id` — download source ZIP for GitHub runner, protected.

Deploy:
```bash
cd worker
wrangler deploy
```

## 3. Vercel deployment

Import this repository into Vercel. Framework: Vite. Build command: `npm run build`. Output: `dist`.

Set these Environment Variables in Vercel Project → Settings → Environment Variables:

| Variable | Value |
|---|---|
| `GITHUB_TOKEN` | Fine-grained PAT with Actions: Read and write, Contents: Read and write, Metadata: Read |
| `GITHUB_OWNER` | GitHub owner/org |
| `GITHUB_REPO` | Repository containing this workflow |
| `GITHUB_WORKFLOW_FILE` | `flutter-android.yml` |
| `GITHUB_REF` | `main` |
| `WORKER_URL` | `https://proxy.alyzsaderz.workers.dev` |
| `WORKER_INTERNAL_SECRET` | same as Worker secret |
| `UPLOAD_SIGNING_SECRET` | same as Worker secret |
| `VITE_WORKER_URL` | Worker public URL (not secret) |

Redeploy after changing env vars.

## 4. Build

Open the Vercel website, choose a Flutter ZIP, select APK/AAB and Release/Debug, then press Start GitHub build.

The browser requests a short-lived upload ticket from Vercel. It uploads the ZIP directly to Worker/R2, then Vercel dispatches GitHub Actions. The UI polls actual Worker job events. The workflow compiles with Flutter and Gradle, publishes the artifact, and reports the result.

## 5. Important production notes

- Worker R2/KV binding setup is required; the Worker cannot run until those bindings exist.
- Worker upload limit defaults to 100 MB; change `MAX_UPLOAD_BYTES` if your Cloudflare plan/limits support larger uploads.
- A debug/release build works with the supplied Android signing configuration, but release is currently debug-signed in the source Gradle config. Configure a proper Android upload keystore in GitHub Secrets before distributing a production release.
- GitHub Releases from private repositories are not anonymous download links.
- The `GITHUB_TOKEN` never belongs in frontend code.
- The current Flutter project documents an existing NexaDev proxy path `/proxy?url=...`; that proxy does not compile Flutter. This repository's Worker build-storage API is separate from that legacy endpoint.
