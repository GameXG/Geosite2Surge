#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_REPO = "GameXG/Geosite2Surge";
const DEFAULT_BRANCH = "main";
const UPSTREAM_URL = "https://github.com/v2fly/domain-list-community";
const VALID_LIST_NAME = /^[a-z0-9!_-]+$/i;
const ASSETS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "site-assets");
const RULE_TYPE_ORDER = ["DOMAIN-SUFFIX", "DOMAIN", "DOMAIN-KEYWORD", "DOMAIN-REGEX", "DOMAIN-WILDCARD"];

const ICON_MOON = `<svg class="icon-moon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M13.4 9.7A6 6 0 0 1 6.3 2.6a6 6 0 1 0 7.1 7.1Z"></path></svg>`;
const ICON_SUN = `<svg class="icon-sun" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="8" r="3.1"></circle><path d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.3 3.3l1.1 1.1M11.6 11.6l1.1 1.1M12.7 3.3l-1.1 1.1M4.4 11.6l-1.1 1.1"></path></svg>`;
const ICON_GITHUB = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path></svg>`;
const ICON_COPY = `<svg class="glyph icon-copy" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1"></rect><path d="M10.5 5.5V3.8a1 1 0 0 0-1-1H3.8a1 1 0 0 0-1 1v5.7a1 1 0 0 0 1 1h1.7"></path></svg>`;
const ICON_DONE = `<svg class="glyph icon-done" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 8.5 6.4 12 13 4.8"></path></svg>`;

export function buildSite(options = {}) {
  const dataDir = path.resolve(options.dataDir ?? process.env.GEOSITE_OUTPUT_DIR ?? "data");
  const siteDir = path.resolve(options.siteDir ?? process.env.SITE_DIR ?? "site");
  const repo = options.repo ?? process.env.GITHUB_REPOSITORY ?? DEFAULT_REPO;
  const branch = options.branch ?? process.env.GITHUB_REF_NAME ?? DEFAULT_BRANCH;
  const rawBaseUrl = (
    options.rawBaseUrl ??
    `https://raw.githubusercontent.com/${repo}/refs/heads/${branch}/${path.basename(dataDir)}`
  ).replace(/\/+$/, "");
  const generatedAt = normalizeGeneratedAt(options.generatedAt);

  const lists = loadGeneratedLists(dataDir);
  const names = [...lists.keys()].sort(compareNames);
  const orderedLists = names.map((name) => lists.get(name));

  const byName = new Map(orderedLists.map((list) => [list.name, list]));
  const includedBy = new Map(names.map((name) => [name, []]));

  for (const list of orderedLists) {
    list.includes = [...list.includes].filter((name) => byName.has(name)).sort(compareNames);
    for (const includeName of list.includes) {
      includedBy.get(includeName).push(list.name);
    }
  }

  for (const name of names) {
    includedBy.get(name).sort((left, right) => {
      const leftList = byName.get(left);
      const rightList = byName.get(right);
      return rightList.rules.length - leftList.rules.length || compareNames(left, right);
    });
  }

  const totalRules = orderedLists.reduce((sum, list) => sum + list.rules.length, 0);

  prepareSiteDirectory(siteDir, dataDir);
  fs.mkdirSync(path.join(siteDir, "view"), { recursive: true });
  fs.mkdirSync(path.join(siteDir, "assets"), { recursive: true });

  for (const asset of ["style.css", "app.js", "favicon.svg"]) {
    fs.copyFileSync(path.join(ASSETS_DIR, asset), path.join(siteDir, "assets", asset));
  }

  fs.writeFileSync(
    path.join(siteDir, "index.html"),
    renderIndexPage({ lists: orderedLists, totalRules, rawBaseUrl, repo, generatedAt }),
    "utf8"
  );

  for (const list of orderedLists) {
    const html = renderDetailPage({
      list,
      byName,
      includedBy: includedBy.get(list.name),
      rawBaseUrl,
      repo,
      generatedAt
    });
    fs.writeFileSync(path.join(siteDir, "view", `${list.name}.html`), html, "utf8");
  }

  return {
    dataDir,
    siteDir,
    lists: orderedLists.length,
    rules: totalRules,
    pages: orderedLists.length + 1,
    generatedAt
  };
}

export function loadGeneratedLists(dataDir) {
  if (!fs.existsSync(dataDir)) {
    throw new Error(`generated data directory not found: ${dataDir}`);
  }

  const entries = fs
    .readdirSync(dataDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && VALID_LIST_NAME.test(entry.name))
    .map((entry) => entry.name)
    .sort(compareNames);

  const lists = new Map();
  for (const name of entries) {
    const content = fs.readFileSync(path.join(dataDir, name), "utf8");
    lists.set(name, parseGeneratedList(name, content));
  }
  return lists;
}

function parseGeneratedList(name, content) {
  const normalized = content.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const rules = [];
  const typeCounts = Object.create(null);
  const includes = new Set();
  const leadingComments = [];
  let inLeading = true;

  for (const line of lines) {
    if (inLeading) {
      if (line.trim() === "") {
        // Keep scanning leading blank lines and comments.
      } else if (line.startsWith("#") && !line.startsWith("#include:")) {
        const text = line.replace(/^#\s?/, "").trim();
        if (text) {
          leadingComments.push(text);
        }
      } else {
        inLeading = false;
      }
    }

    if (line.startsWith("#include:")) {
      const token = line.slice("#include:".length).trim().split(/\s+/)[0];
      if (token && VALID_LIST_NAME.test(token)) {
        includes.add(token);
      }
      continue;
    }

    if (line.startsWith("#end include:") || line.startsWith("#")) {
      continue;
    }

    const comma = line.indexOf(",");
    if (comma <= 0) {
      continue;
    }

    const type = line.slice(0, comma);
    if (!/^[A-Z][A-Z0-9-]*$/.test(type)) {
      continue;
    }

    rules.push(line);
    typeCounts[type] = (typeCounts[type] ?? 0) + 1;
  }

  return {
    name,
    rules,
    typeCounts,
    includes,
    description: extractDescription(leadingComments)
  };
}

function extractDescription(comments) {
  for (const comment of comments) {
    const text = comment.trim();
    if (text.length < 6) {
      continue;
    }
    if (
      /^(references?:?|https?:\/\/|all \.|main domain\b|cdn\b|for compatibility only|use `geosite:)/i.test(text) ||
      text.includes("://")
    ) {
      continue;
    }
    return text;
  }
  return "";
}

function renderIndexPage({ lists, totalRules, rawBaseUrl, repo, generatedAt }) {
  const root = "";
  const groups = groupLists(lists);
  const groupAnchor = (key) => (key === "#" ? "g-0-9" : `g-${key.toLowerCase()}`);

  const jumpLinks = groups
    .map(([key]) => `<a href="#${groupAnchor(key)}">${escapeHtml(key)}</a>`)
    .join("");

  const groupSections = groups
    .map(([key, items]) => {
      const itemLinks = items
        .map(
          (list) =>
            `<li data-name="${escapeHtml(list.name.toLowerCase())}"><a href="${root}view/${encodeURIComponent(list.name)}.html"><span>${escapeHtml(list.name)}</span><span class="n">${formatNumber(list.rules.length)}</span></a></li>`
        )
        .join("");

      return `<section class="group" id="${groupAnchor(key)}">
  <h2><span>${escapeHtml(key)}</span><span class="group-count">${formatNumber(items.length)}</span></h2>
  <ul class="cols">${itemLinks}</ul>
</section>`;
    })
    .join("\n");

  const title = "Geosite2Surge — Geosite 转 Surge 规则集";
  const description = `收录全部 ${formatNumber(lists.length)} 个 Geosite 分流规则集（共 ${formatNumber(totalRules)} 条规则），可直接用于 Surge RULE-SET，支持搜索、在线查看和复制配置地址。`;
  const base = escapeHtml(rawBaseUrl);

  const main = `<main class="home">
  <section class="intro">
    <h1>Geosite2Surge</h1>
    <p>把 v2fly/domain-list-community 的全部 Geosite 列表转换为 Surge 规则集，可直接用于 <code>RULE-SET</code>，自动更新。选择任意列表查看规则并复制配置地址。</p>
    <p class="facts"><span><b>${formatNumber(lists.length)}</b> 个规则集</span><span><b>${formatNumber(totalRules)}</b> 条规则</span><span>构建于 <time datetime="${escapeHtml(generatedAt)}">${escapeHtml(formatTimestamp(generatedAt))}</time></span></p>
  </section>
  <p class="usage"><span class="usage-item">Surge <code>RULE-SET,${base}/<i>&lt;列表&gt;</i>,PROXY</code></span><span class="usage-item">配置地址 <code>${base}/<i>&lt;列表&gt;</i></code></span></p>
  <nav class="jump" aria-label="按首字母跳转">${jumpLinks}</nav>
  <p class="status" data-status hidden></p>
  <p class="empty" data-empty hidden>没有名称包含“<span data-empty-query></span>”的规则集。 <a href="${root}index.html" data-clear-search>显示全部</a></p>
  ${groupSections}
  <p class="hint home-note">每个列表页提供原始规则文件地址和可直接粘贴到 Surge <code>[Rule]</code> 段的 <code>RULE-SET</code> 配置；规则集由 GitHub Actions 定时自动更新。</p>
</main>`;

  return renderDocument({
    root,
    repo,
    title,
    description,
    main,
    scriptPrefix: root
  });
}

function renderDetailPage({ list, byName, includedBy, rawBaseUrl, repo, generatedAt }) {
  const root = "../";
  const rawUrl = `${rawBaseUrl}/${encodeURIComponent(list.name)}`;
  const ruleSetLine = `RULE-SET,${rawUrl},PROXY`;
  const types = RULE_TYPE_ORDER.filter((type) => (list.typeCounts[type] ?? 0) > 0);
  const typeChips = types.length
    ? `<div class="types" aria-label="规则类型分布">${types
        .map(
          (type) =>
            `<span class="type">${escapeHtml(type)} <b>${formatNumber(list.typeCounts[type])}</b></span>`
        )
        .join("")}</div>`
    : "";

  const includeLinks = renderListLinks({ names: list.includes, byName, root });
  const includedByLinks = renderListLinks({ names: includedBy, byName, root });
  const copyButton = (value, label) =>
    `<button class="icon copy" type="button" data-copy="${escapeHtml(value)}" aria-label="${label}" title="${label}">${ICON_COPY}${ICON_DONE}</button>`;

  const rulesSection =
    list.rules.length > 0
      ? `<section class="sec" id="rules">
    <div class="sec-head">
      <h2 class="eyebrow">规则预览</h2>
      <span class="count">共 ${formatNumber(list.rules.length)} 条</span>
      <button class="btn-ghost copy" type="button" data-copy-target="#rules-text" aria-label="复制全部规则">${ICON_COPY}${ICON_DONE}<span class="copy-label">复制全部规则</span></button>
    </div>
    <pre class="rules" id="rules-text" tabindex="0"><code>${escapeHtml(list.rules.join("\n"))}</code></pre>
  </section>`
      : `<section class="sec" id="rules">
    <h2 class="eyebrow">规则预览</h2>
    <p class="hint">此列表没有规则行。</p>
  </section>`;

  const title = `geosite:${list.name} · Geosite2Surge`;
  const description = list.description || `Geosite 规则集 ${list.name}，共 ${formatNumber(list.rules.length)} 条规则，可直接用于 Surge RULE-SET。`;

  const main = `<main class="list">
  <article class="doc">
    <nav class="crumb" aria-label="面包屑"><a href="${root}index.html">Geosite2Surge</a><span class="sep">/</span><span>${escapeHtml(list.name)}</span></nav>
    <h1 class="name"><span class="ns">geosite:</span>${escapeHtml(list.name)}</h1>
    ${list.description ? `<p class="note">${escapeHtml(list.description)}</p>` : ""}
    <p class="facts"><span><b>${formatNumber(list.rules.length)}</b> 条规则</span>${list.includes.length > 0 ? `<span><b>${formatNumber(list.includes.length)}</b> 个包含列表</span>` : ""}<span>构建于 <time datetime="${escapeHtml(generatedAt)}">${escapeHtml(formatTimestamp(generatedAt))}</time></span></p>
    ${typeChips}
    <section class="sec" id="urls">
      <h2 class="eyebrow">配置地址</h2>
      <ul class="urls">
        <li>
          <span class="client">Surge 规则集</span>
          <a class="url" href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener">${renderDisplayUrl(rawUrl)}</a>
          ${copyButton(rawUrl, "复制规则集地址")}
        </li>
        <li>
          <span class="client">配置写法</span>
          <span class="url">${renderDisplayUrl(ruleSetLine)}</span>
          ${copyButton(ruleSetLine, "复制 RULE-SET 配置")}
        </li>
      </ul>
      <p class="hint">把末尾的 <code>PROXY</code> 换成你的策略名；列表内容更新后地址保持不变。</p>
    </section>
    ${rulesSection}
  </article>
  <aside class="side">
    <section class="sec">
      <h2 class="eyebrow">包含的列表 <span class="badge">${formatNumber(list.includes.length)}</span></h2>
      ${includeLinks || `<p class="hint">没有包含其他列表。</p>`}
    </section>
    <section class="sec">
      <h2 class="eyebrow">被这些列表包含 <span class="badge">${formatNumber(includedBy.length)}</span></h2>
      ${includedByLinks || `<p class="hint">没有被其他列表包含。</p>`}
    </section>
    <p class="hint"><a href="${root}index.html">← 返回全部规则集</a></p>
  </aside>
</main>`;

  return renderDocument({
    root,
    repo,
    title,
    description,
    main,
    scriptPrefix: root
  });
}

function renderListLinks({ names, byName, root }) {
  if (names.length === 0) {
    return "";
  }

  const items = names
    .map(
      (name) =>
        `<li><a href="${root}view/${encodeURIComponent(name)}.html">${escapeHtml(name)} <span class="n">${formatNumber(byName.get(name).rules.length)}</span></a></li>`
    )
    .join("");
  return `<ul class="links">${items}</ul>`;
}

function renderDocument({ root, repo, title, description, main, scriptPrefix }) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="description" content="${escapeHtml(description)}">
  <title>${escapeHtml(title)}</title>
  <link rel="icon" href="${root}assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="${root}assets/style.css">
  <script>
    try {
      const stored = localStorage.getItem("geosite-theme");
      if (stored === "light" || stored === "dark") {
        document.documentElement.dataset.theme = stored;
      }
    } catch (_) {}
  </script>
</head>
<body>
${renderHeader({ root, repo })}
${main}
${renderFooter({ root, repo })}
<script src="${scriptPrefix}assets/app.js" defer></script>
</body>
</html>
`;
}

function renderHeader({ root, repo }) {
  return `<header class="top">
  <a class="brand" href="${root}index.html">Geosite2Surge</a>
  <form class="search" action="${root}index.html" method="get" role="search">
    <input type="search" name="q" value="" placeholder="搜索规则集，例如 google" aria-label="搜索规则集" autocomplete="off" spellcheck="false" data-search>
  </form>
  <nav class="tools" aria-label="工具">
    <button class="tool square theme-toggle" type="button" aria-label="切换浅色或深色模式" title="切换主题">${ICON_MOON}${ICON_SUN}</button>
    <a class="tool square" href="https://github.com/${escapeHtml(repo)}" target="_blank" rel="noopener" aria-label="GitHub 仓库" title="GitHub 仓库">${ICON_GITHUB}</a>
  </nav>
</header>`;
}

function renderFooter({ root, repo }) {
  const repoUrl = `https://github.com/${escapeHtml(repo)}`;
  return `<footer class="foot">
  <span>数据来自 <a href="${UPSTREAM_URL}" target="_blank" rel="noopener">v2fly/domain-list-community</a>（MIT）</span>
  <span class="sep">/</span>
  <a href="${repoUrl}" target="_blank" rel="noopener">${escapeHtml(repo)}</a>
  <nav class="foot-nav" aria-label="页脚导航">
    <a href="${root}index.html">全部规则集</a>
    <a href="${repoUrl}" target="_blank" rel="noopener">GitHub</a>
  </nav>
</footer>`;
}

function groupLists(lists) {
  const groups = new Map();
  for (const list of lists) {
    const key = groupKey(list.name);
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(list);
  }

  const order = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  return order.filter((key) => groups.has(key)).map((key) => [key, groups.get(key)]);
}

function groupKey(name) {
  const first = name.charAt(0);
  return /[a-z]/i.test(first) ? first.toUpperCase() : "#";
}

function prepareSiteDirectory(siteDir, dataDir) {
  const resolvedData = path.resolve(dataDir);
  const root = path.parse(siteDir).root;
  const siteWithSep = `${siteDir}${path.sep}`;
  const dataWithSep = `${resolvedData}${path.sep}`;

  if (
    siteDir === root ||
    siteDir === os.homedir() ||
    siteDir === resolvedData ||
    siteDir.startsWith(dataWithSep) ||
    resolvedData.startsWith(siteWithSep)
  ) {
    throw new Error(`refuse to clean unsafe site directory: ${siteDir}`);
  }

  fs.rmSync(siteDir, { recursive: true, force: true });
  fs.mkdirSync(siteDir, { recursive: true });
}

function normalizeGeneratedAt(value) {
  if (!value) {
    return new Date().toISOString();
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function formatTimestamp(iso) {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

function formatNumber(value) {
  return Number(value).toLocaleString("en-US");
}

function compareNames(left, right) {
  return left.localeCompare(right, "en");
}

function renderDisplayUrl(value) {
  return escapeHtml(value).replace(/([/,])/g, "$1<wbr>");
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseArgs(argv) {
  const options = {};

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const readValue = () => {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error(`missing value for ${arg}`);
      }
      index += 1;
      return value;
    };

    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--data-dir") {
      options.dataDir = readValue();
    } else if (arg === "--site-dir") {
      options.siteDir = readValue();
    } else if (arg === "--repo") {
      options.repo = readValue();
    } else if (arg === "--branch") {
      options.branch = readValue();
    } else if (arg === "--raw-base-url") {
      options.rawBaseUrl = readValue();
    } else if (arg === "--generated-at") {
      options.generatedAt = readValue();
    } else if (arg === "--quiet") {
      options.quiet = true;
    } else {
      throw new Error(`unknown option: ${arg}`);
    }
  }

  return options;
}

function printHelp() {
  console.log(`Usage: node src/site.js [options]

Options:
  --data-dir <path>      directory containing generated Surge rule files
  --site-dir <path>      output directory for the static site
  --repo <owner/name>    GitHub repository used in links
  --branch <name>        branch used in raw rule URLs
  --raw-base-url <url>   explicit base URL for raw rule files
  --generated-at <date>  build timestamp shown on pages
  --quiet                suppress summary output
`);
}

function isMainModule() {
  return process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isMainModule()) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
      printHelp();
      process.exit(0);
    }

    const result = buildSite(options);
    if (!options.quiet) {
      console.log(
        `Built static site with ${result.lists} lists and ${result.rules} rules into ${result.siteDir}.`
      );
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
