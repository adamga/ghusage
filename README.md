# ghusage

`ghusage` is a small Node.js CLI for downloading GitHub Copilot enterprise usage metrics reports to your local machine.

It is configured by default for this enterprise reports endpoint:

```text
https://api.github.com/enterprises/canadadas/copilot/metrics/reports/
```

## Requirements

- Node.js 18 or newer
- A GitHub token that can read enterprise Copilot metrics

For enterprise reports, GitHub documents these token requirements:

- Fine-grained GitHub App user or installation token with `Enterprise Copilot metrics` read permission
- Or a token with `manage_billing:copilot` or `read:enterprise` scope, where applicable

The enterprise Copilot usage metrics policy must also be enabled.



## Usage

Run directly from the project:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
node .\src\index.js --days 7
```

Or install/link the CLI locally:

```powershell
npm link
$env:GITHUB_TOKEN = "YOUR_TOKEN"
ghusage --days 7
```

The CLI downloads daily reports for the requested number of complete days. By default, `--days 7` requests yesterday and the six days before it.

Downloaded report files and a manifest are written to `./reports`.

## Options

```text
Required:
  -days, --days <number>        Number of complete days to download, ending yesterday by default.

Options:
  --endpoint <url>              Reports endpoint base URL.
  --token <token>               GitHub token. Prefer GITHUB_TOKEN or GH_TOKEN instead.
  --output <dir>                Output directory. Default: ./reports
  --report <type>               enterprise, users, or both. Default: enterprise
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
node .\src\index.js -days 30
```

Download both enterprise aggregate reports and user-level reports:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
node .\src\index.js --days 14 --report both --output .\reports
```

Download a specific report day:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
node .\src\index.js --days 1 --end-date 2026-04-27
```

Preview the API URLs without downloading anything:

```powershell
node .\src\index.js --days 3 --report both --dry-run
```

Debug a run without printing your token:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
node .\src\index.js --days 1 --debug
```

You can also enable debug output with an environment variable:

```powershell
$env:GHUSAGE_DEBUG = "1"
node .\src\index.js --days 1
```

## Notes

The GitHub API returns signed `download_links` for each report request. This CLI first requests those links from the GitHub REST API, then downloads each linked file to disk. Signed links expire, so the manifest stores them for traceability, not long-term reuse.
