# UCHIHA NIGHT — No-Worker Flutter Build System

This is a combined repository: Vercel build dashboard + the Flutter app in `UCHIHA_NIGHT/` + GitHub Actions workflow. It does **not** use Cloudflare Worker, R2, KV, or any Worker secret.

## 1. Upload this complete folder to one GitHub repository

Upload the contents of this folder to the repository root, including the hidden `.github` folder. Keep this structure:

```text
repo-root/
  .github/workflows/uchiha-night-build.yml
  api/build.js
  api/status.js
  api/logs.js
  src/
  UCHIHA_NIGHT/pubspec.yaml
  UCHIHA_NIGHT/lib/
  UCHIHA_NIGHT/android/
  index.html
  package.json
```

Set the repository default branch to `main` (or change `GITHUB_REF`). The workflow builds the source already committed under `UCHIHA_NIGHT/`; this dashboard does not upload arbitrary ZIP files.

## 2. GitHub token

Create a Fine-grained Personal Access Token limited to this repository with:
- Actions: Read and write
- Contents: Read-only
- Metadata: Read-only

The token stays server-side in Vercel. Never put it in frontend code or a `VITE_` variable.

## 3. Deploy the same repository to Vercel

Import this GitHub repository into Vercel. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.

Add these Vercel Environment Variables:
- `GITHUB_TOKEN` = your fine-grained token
- `GITHUB_OWNER` = GitHub username or organization
- `GITHUB_REPO` = repository name
- `GITHUB_WORKFLOW_FILE` = `uchiha-night-build.yml`
- `GITHUB_REF` = `main`

Redeploy after saving the variables.

## 4. Run a build

Open the Vercel website, choose APK or AAB and Debug or Release, then click Start Flutter build. The dashboard dispatches the workflow and polls GitHub Actions for the run state and job-step progress. Open the run page and download the file from its **Artifacts** section.

## Notes

- No Cloudflare account or Worker setup is needed.
- GitHub Actions usage is subject to the current plan's included minutes and storage limits. GitHub may require billing details after free quotas are exceeded.
- Release builds are not production-signed unless you configure your own Android upload keystore and signing secrets. Debug builds are suitable for testing.
- Artifact retention is set to 7 days.
- `api/logs.js` exposes job/step status summaries. Full command output is available on the GitHub Actions run page.
