# ghusage

`ghusage` is a small Node.js CLI for downloading GitHub Copilot usage metrics reports to your local machine.

## Requirements

- Node.js 18 or newer
- A GitHub token that can read Copilot metrics for the selected enterprise or organization

For enterprise reports, GitHub documents these token requirements:

- Fine-grained GitHub App user or installation token with `Enterprise Copilot metrics` read permission
- Or a token with `manage_billing:copilot` or `read:enterprise` scope, where applicable

The enterprise Copilot usage metrics policy must also be enabled.

For organization reports, GitHub documents these token requirements:

- Fine-grained personal access token, GitHub App user token, or GitHub App installation token with `Organization Copilot metrics` read permission
- Or a token with `read:org` scope, where applicable

## Usage

Run directly from the project:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
node .\src\index.js --ent canadadas --days 7
```

Or install/link the CLI locally:

```powershell
npm link
$env:GITHUB_TOKEN = "YOUR_TOKEN"
ghusage --ent canadadas --days 7
```

Build a self-contained Windows executable:

```powershell
npm install
npm run build:exe
$env:GITHUB_TOKEN = "YOUR_TOKEN"
.\dist\ghusage.exe --org YOUR_ORG --days 30
```

The CLI downloads daily reports for the requested number of complete days. By default, `--days 7` requests yesterday and the six days before it.

Downloaded report files and a manifest are written to `./reports`.

## Options

```text
Required:
  -days, --days <number>        Number of complete days to download, ending yesterday by default.
  --ent <enterprise>            GitHub Enterprise Cloud enterprise slug.
  --org <organization>          GitHub organization name.
  --ghe <enterprise>            GHE.com enterprise/subdomain name. Uses api.<enterprise>.ghe.com.

Choose exactly one of --ent, --org, --ghe, or --endpoint.

Options:
  --endpoint <url>              Advanced: full reports endpoint base URL override.
  --token <token>               GitHub token. Prefer GITHUB_TOKEN or GH_TOKEN instead.
  --output <dir>                Output directory. Default: ./reports
  --report <type>               aggregate, enterprise, organization, users, or both. Default: aggregate
  --end-date <YYYY-MM-DD>       Last report day to request. Default: yesterday in UTC
  --api-version <version>       GitHub REST API version header. Default: 2022-11-28
  --debug                       Print token-safe request, response, and download details.
  --dry-run                     Show what would be requested without calling GitHub.
  -h, --help                    Show help.
```

## Examples

Download the last 30 complete enterprise aggregate reports:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
node .\src\index.js --ent canadadas -days 30
```

Download the last 30 complete organization aggregate reports:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
node .\src\index.js --org YOUR_ORG -days 30
```

Download both enterprise aggregate reports and user-level reports:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
node .\src\index.js --ent canadadas --days 14 --report both --output .\reports
```

Download from a GHE.com enterprise endpoint:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
node .\src\index.js --ghe YOUR_ENTERPRISE --days 7
```

Download a specific report day:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
node .\src\index.js --ent canadadas --days 1 --end-date 2026-04-27
```

Preview the API URLs without downloading anything:

```powershell
node .\src\index.js --org YOUR_ORG --days 3 --report both --dry-run
```

Debug a run without printing your token:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
node .\src\index.js --ent canadadas --days 1 --debug
```

You can also enable debug output with an environment variable:

```powershell
$env:GHUSAGE_DEBUG = "1"
node .\src\index.js --ent canadadas --days 1
```

## Notes

The GitHub API returns signed `download_links` for each report request. This CLI first requests those links from the GitHub REST API, then downloads each linked file to disk. Signed links expire, so the manifest stores them for traceability, not long-term reuse.
