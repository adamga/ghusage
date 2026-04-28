#!/usr/bin/env node

const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');

const DEFAULT_API_BASE = 'https://api.github.com';
const DEFAULT_API_VERSION = '2022-11-28';
const USER_AGENT = 'ghusage-cli';

const PROJECT_ROOT = path.resolve(__dirname, '..');

function usage() {
  return `Usage:
  ghusage --days <number> [options]
  node ./src/index.js --days <number> [options]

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
  --api-version <version>       GitHub REST API version header. Default: ${DEFAULT_API_VERSION}
  --debug                       Print token-safe request, response, and download details.
  --dry-run                     Show what would be requested without calling GitHub.
  -h, --help                    Show this help.

Examples:
  GITHUB_TOKEN=ghp_xxx ghusage --ent canadadas --days 7
  GITHUB_TOKEN=ghp_xxx node ./src/index.js --org my-org -days 30 --report both --output ./reports
  ghusage --ghe canadadas --days 1 --end-date 2026-04-27 --dry-run
`;
}

function parseArgs(argv) {
  const options = {
    endpoint: '',
    ent: '',
    org: '',
    ghe: '',
    token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
    output: path.join(PROJECT_ROOT, 'reports'),
    report: 'aggregate',
    endDate: previousUtcDate(new Date()),
    apiVersion: DEFAULT_API_VERSION,
    debug: process.env.GHUSAGE_DEBUG === '1' || process.env.GHUSAGE_DEBUG === 'true',
    dryRun: false,
    help: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    switch (arg) {
      case '-h':
      case '--help':
        options.help = true;
        break;
      case '-days':
      case '--days':
        options.days = readValue(argv, index, arg);
        index += 1;
        break;
      case '--endpoint':
        options.endpoint = readValue(argv, index, arg);
        index += 1;
        break;
      case '--ent':
        options.ent = readValue(argv, index, arg);
        index += 1;
        break;
      case '--org':
        options.org = readValue(argv, index, arg);
        index += 1;
        break;
      case '--ghe':
        options.ghe = readValue(argv, index, arg);
        index += 1;
        break;
      case '--token':
        options.token = readValue(argv, index, arg);
        index += 1;
        break;
      case '--output':
        options.output = path.resolve(readValue(argv, index, arg));
        index += 1;
        break;
      case '--report':
        options.report = readValue(argv, index, arg).toLowerCase();
        index += 1;
        break;
      case '--end-date':
        options.endDate = readValue(argv, index, arg);
        index += 1;
        break;
      case '--api-version':
        options.apiVersion = readValue(argv, index, arg);
        index += 1;
        break;
      case '--debug':
        options.debug = true;
        break;
      case '--dry-run':
        options.dryRun = true;
        break;
      default:
        throw usageError(`Unknown option: ${arg}`);
    }
  }

  return options;
}

function readValue(argv, index, optionName) {
  const value = argv[index + 1];
  if (!value || value.startsWith('-')) {
    throw usageError(`${optionName} requires a value.`);
  }
  return value;
}

function usageError(message) {
  const error = new Error(message);
  error.showUsage = true;
  return error;
}

function validateOptions(options) {
  if (options.help) {
    return;
  }

  const days = Number(options.days);
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw usageError('--days must be an integer from 1 to 365.');
  }
  options.days = days;

  const targetCount = [options.endpoint, options.ent, options.org, options.ghe].filter(Boolean).length;
  if (targetCount !== 1) {
    throw usageError('Choose exactly one of --ent, --org, --ghe, or --endpoint.');
  }

  if (!['aggregate', 'enterprise', 'organization', 'users', 'both'].includes(options.report)) {
    throw usageError('--report must be aggregate, enterprise, organization, users, or both.');
  }

  if (!isIsoDate(options.endDate)) {
    throw usageError('--end-date must use YYYY-MM-DD format.');
  }

  if (!options.dryRun && !options.token) {
    throw usageError('Missing GitHub token. Set GITHUB_TOKEN or GH_TOKEN, or pass --token.');
  }

  try {
    if (options.endpoint) {
      new URL(options.endpoint);
    }
  } catch {
    throw usageError('--endpoint must be a valid URL.');
  }
}

function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && toIsoDate(date) === value;
}

function previousUtcDate(date) {
  const previous = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - 1));
  return toIsoDate(previous);
}

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

function getReportKinds(report) {
  if (report === 'both') {
    return ['aggregate', 'users'];
  }

  if (report === 'users') {
    return ['users'];
  }

  return ['aggregate'];
}

function getDateRange(endDate, days) {
  const end = new Date(`${endDate}T00:00:00.000Z`);
  const dates = [];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - offset));
    dates.push(toIsoDate(date));
  }

  return dates;
}

function getTarget(options) {
  if (options.endpoint) {
    return {
      type: 'endpoint',
      name: 'custom',
      reportsBaseUrl: options.endpoint
    };
  }

  if (options.org) {
    return {
      type: 'organization',
      name: options.org,
      reportsBaseUrl: `${DEFAULT_API_BASE}/orgs/${encodeURIComponent(options.org)}/copilot/metrics/reports/`
    };
  }

  if (options.ghe) {
    return {
      type: 'ghe-enterprise',
      name: options.ghe,
      reportsBaseUrl: `https://api.${options.ghe}.ghe.com/enterprises/${encodeURIComponent(options.ghe)}/copilot/metrics/reports/`
    };
  }

  return {
    type: 'enterprise',
    name: options.ent,
    reportsBaseUrl: `${DEFAULT_API_BASE}/enterprises/${encodeURIComponent(options.ent)}/copilot/metrics/reports/`
  };
}

function getAggregateReportPath(target, report) {
  if (target.type === 'organization' || report === 'organization') {
    return 'organization-1-day';
  }

  return 'enterprise-1-day';
}

function getKindLabel(target, kind) {
  if (kind === 'users') {
    return 'users';
  }

  return target.type === 'organization' ? 'organization' : 'enterprise';
}

function buildMetadataUrl(options, kind, day) {
  const target = getTarget(options);
  const base = target.reportsBaseUrl.endsWith('/') ? target.reportsBaseUrl : `${target.reportsBaseUrl}/`;
  const reportPath = kind === 'users' ? 'users-1-day' : getAggregateReportPath(target, options.report);
  const url = new URL(reportPath, base);
  url.searchParams.set('day', day);
  return url;
}

function debugLog(options, message, details) {
  if (!options.debug) {
    return;
  }

  if (details === undefined) {
    console.error(`[debug] ${message}`);
    return;
  }

  console.error(`[debug] ${message}: ${JSON.stringify(details, null, 2)}`);
}

function getTokenSource() {
  if (process.env.GITHUB_TOKEN) {
    return 'GITHUB_TOKEN';
  }

  if (process.env.GH_TOKEN) {
    return 'GH_TOKEN';
  }

  return 'command line';
}

function getResponseHeaders(response) {
  const interestingHeaders = [
    'content-type',
    'x-github-request-id',
    'x-ratelimit-limit',
    'x-ratelimit-remaining',
    'x-ratelimit-reset'
  ];

  const headers = {};
  for (const header of interestingHeaders) {
    const value = response.headers.get(header);
    if (value) {
      headers[header] = value;
    }
  }

  return headers;
}

function truncate(value, maxLength = 2000) {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength)}... [truncated ${value.length - maxLength} chars]`;
}

function buildGitHubApiError(response, url, body) {
  const hints = [];
  const isOrgRequest = url.pathname.startsWith('/orgs/');

  if (response.status === 403) {
    if (isOrgRequest) {
      hints.push('For organization Copilot metrics, use a token with Organization Copilot metrics: read, or a classic PAT with read:org where applicable.');
      hints.push('Also confirm your account can view Copilot metrics for the organization.');
    } else {
      hints.push('For enterprise Copilot metrics, use a classic PAT with read:enterprise or manage_billing:copilot if your enterprise allows classic PATs, or use a GitHub App token with Enterprise Copilot metrics: read. Fine-grained personal access tokens are not listed as supported for this enterprise endpoint.');
      hints.push('Also confirm your account can view enterprise Copilot metrics and that the enterprise Copilot usage metrics policy is enabled.');
    }
  }

  if (response.status === 404) {
    hints.push('Check the --ent, --org, --ghe, or --endpoint value and confirm the token has access to that target.');
  }

  const suffix = hints.length > 0 ? `\n\nHints:\n- ${hints.join('\n- ')}` : '';
  return new Error(`GitHub API request failed (${response.status} ${response.statusText}) for ${url}: ${body}${suffix}`);
}

async function fetchJson(url, options) {
  debugLog(options, 'GitHub API request', {
    method: 'GET',
    url: url.toString(),
    tokenSource: getTokenSource(),
    apiVersion: options.apiVersion
  });

  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${options.token}`,
      'User-Agent': USER_AGENT,
      'X-GitHub-Api-Version': options.apiVersion
    }
  });

  const responseHeaders = getResponseHeaders(response);
  debugLog(options, 'GitHub API response', {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders
  });

  if (!response.ok) {
    const body = await response.text();
    debugLog(options, 'GitHub API error body', truncate(body));
    throw buildGitHubApiError(response, url, body);
  }

  const metadata = await response.json();
  debugLog(options, 'GitHub API response body summary', {
    keys: Object.keys(metadata),
    reportDay: metadata.report_day,
    reportStartDay: metadata.report_start_day,
    reportEndDay: metadata.report_end_day,
    downloadLinkCount: Array.isArray(metadata.download_links) ? metadata.download_links.length : null
  });
  return metadata;
}

async function downloadFile(url, destination, options) {
  debugLog(options, 'Report download request', {
    method: 'GET',
    url,
    destination
  });

  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT
    }
  });

  debugLog(options, 'Report download response', {
    status: response.status,
    statusText: response.statusText,
    headers: getResponseHeaders(response)
  });

  if (!response.ok) {
    const body = await response.text();
    debugLog(options, 'Report download error body', truncate(body));
    throw new Error(`Report download failed (${response.status} ${response.statusText}) for ${url}: ${body}`);
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  await writeFile(destination, bytes);
  return bytes.length;
}

function chooseFileName(downloadUrl, kind, day, index) {
  const url = new URL(downloadUrl);
  const baseName = path.basename(url.pathname);
  const safeBaseName = sanitizeFileName(baseName || `report-${index + 1}.json`);
  return `${day}-${kind}-${index + 1}-${safeBaseName}`;
}

function sanitizeFileName(value) {
  return value.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_');
}

async function downloadReports(options) {
  const dates = getDateRange(options.endDate, options.days);
  const kinds = getReportKinds(options.report);
  const target = getTarget(options);
  const manifest = {
    target,
    requestedDays: options.days,
    reportTypes: kinds,
    startDate: dates[0],
    endDate: dates[dates.length - 1],
    downloadedAt: new Date().toISOString(),
    reports: []
  };

  debugLog(options, 'Run configuration', {
    target,
    output: options.output,
    reportTypes: kinds,
    startDate: dates[0],
    endDate: dates[dates.length - 1],
    requestedDays: options.days,
    apiVersion: options.apiVersion,
    tokenProvided: Boolean(options.token),
    tokenSource: options.token ? getTokenSource() : null
  });

  if (options.dryRun) {
    for (const day of dates) {
      for (const kind of kinds) {
        console.log(buildMetadataUrl(options, kind, day).toString());
      }
    }
    return manifest;
  }

  await mkdir(options.output, { recursive: true });

  for (const day of dates) {
    for (const kind of kinds) {
      const metadataUrl = buildMetadataUrl(options, kind, day);
      const kindLabel = getKindLabel(target, kind);
      console.log(`Requesting ${kindLabel} report links for ${day}`);
      const metadata = await fetchJson(metadataUrl, options);
      const links = Array.isArray(metadata.download_links) ? metadata.download_links : [];
      debugLog(options, 'Download links returned', {
        day,
        kind: kindLabel,
        count: links.length,
        links
      });

      if (links.length === 0) {
        console.log(`No download links returned for ${kindLabel} ${day}`);
        debugLog(options, 'Full metadata body with no links', metadata);
      }

      for (const [index, downloadUrl] of links.entries()) {
        const fileName = chooseFileName(downloadUrl, kindLabel, day, index);
        const destination = path.join(options.output, fileName);
        const bytes = await downloadFile(downloadUrl, destination, options);
        console.log(`Downloaded ${path.relative(process.cwd(), destination)} (${bytes} bytes)`);
        manifest.reports.push({
          day,
          kind: kindLabel,
          source: downloadUrl,
          file: destination,
          bytes
        });
      }
    }
  }

  const manifestPath = path.join(options.output, `manifest-${manifest.startDate}-to-${manifest.endDate}.json`);
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`Wrote manifest ${path.relative(process.cwd(), manifestPath)}`);

  return manifest;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  validateOptions(options);

  if (options.help) {
    console.log(usage());
    return;
  }

  const manifest = await downloadReports(options);
  const count = manifest.reports.length;
  console.log(`Done. Downloaded ${count} report file${count === 1 ? '' : 's'}.`);
}

main().catch((error) => {
  console.error(error.message);

  if (error.showUsage) {
    console.error('');
    console.error(usage());
  }

  process.exitCode = 1;
});