const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Handlebars = require('handlebars');

const BASE_URL = 'https://www.zhongshengji.vip';
const PUBLIC_DIR = './public';
const contentEntries = [];
const brandNames = { 'zh-hans': '兹心阁', 'zh-hant': '茲心閣', en: 'Zi Xin Ge' };

// Articles and videos share one publisher across languages.
function publisher(lang) {
  return {
    '@type': 'Organization',
    '@id': `${BASE_URL}/#organization`,
    name: brandNames[lang],
    url: BASE_URL,
  };
}

Handlebars.registerPartial('videoEmbed', fs.readFileSync('./templates/video-embed.html', 'utf8'));

// Chinese entry pages use small, local stylesheets. Embed them in order to
// avoid a second network round trip before the first paint on mobile.
function inlineStyles(names) {
  const css = names.map(name => {
    const source = fs.readFileSync(path.join(PUBLIC_DIR, 'assets/css', name + '.css'), 'utf8');
    if (/@import|url\(|<\/style/i.test(source)) throw new Error('Cannot inline ' + name);
    return source.replace(/\/\*[\s\S]*?\*\//g, '').trim().replace(/\s*\n\s*/g, ' ');
  }).join('\n');
  return '<style data-local-styles>\n' + css + '\n  </style>';
}

Handlebars.registerHelper('articleStyles', lang => inlineStyles(['article-' + lang, 'contact-shared-v2']));

Handlebars.registerHelper('videoStyles', gallery => inlineStyles(
  gallery ? ['video', 'contact-shared-v2', 'process-evidence'] : ['video', 'contact-shared-v2']
));

const templates = {
  'zh-hans': Handlebars.compile(fs.readFileSync('./templates/page-zh-hans.html', 'utf-8')),
  'zh-hant': Handlebars.compile(fs.readFileSync('./templates/page-zh-hant.html', 'utf-8')),
  'en': Handlebars.compile(fs.readFileSync('./templates/page-en.html', 'utf-8')),
  'video': Handlebars.compile(fs.readFileSync('./templates/page-video.html', 'utf-8')),
};

const LANG_CONFIG = {
  'zh-hans': { dir: 'data/zh-hans', outPrefix: '', hreflang: 'zh-Hans', label: '简体中文' },
  'zh-hant': { dir: 'data/zh-hant', outPrefix: 'zh-tw/', hreflang: 'zh-Hant', label: '繁體中文' },
  'en': { dir: 'data/en', outPrefix: 'en/', hreflang: 'en', label: 'English' },
};

// Static pages carry an explicit `updated` date: file mtimes are checkout
// times in a fresh clone and must never become sitemap lastmod values.
const staticPages = [
  ...Object.values(LANG_CONFIG).map(({ outPrefix, hreflang }) => ({
    loc: `/${outPrefix}anniversary/`,
    file: `./public/${outPrefix}anniversary/index.html`,
    language: hreflang,
    priority: '0.8',
    changefreq: 'weekly',
    updated: '2026-12-20',
  })),
  { loc: '/', file: './public/index.html', language: 'zh-Hans', priority: '1.0', changefreq: 'weekly', updated: '2026-12-28' },
  { loc: '/about/', file: './public/about/index.html', language: 'zh-Hans', priority: '0.8', changefreq: 'monthly', updated: '2026-12-28' },
  { loc: '/yuyue/', file: './public/yuyue/index.html', language: 'zh-Hans', priority: '0.9', changefreq: 'monthly', updated: '2026-12-28' },
  { loc: '/zh-tw/', file: './public/zh-tw/index.html', language: 'zh-Hant', priority: '1.0', changefreq: 'weekly', updated: '2026-12-28' },
  { loc: '/zh-tw/about/', file: './public/zh-tw/about/index.html', language: 'zh-Hant', priority: '0.8', changefreq: 'monthly', updated: '2026-12-28' },
  { loc: '/zh-tw/yuyue/', file: './public/zh-tw/yuyue/index.html', language: 'zh-Hant', priority: '0.9', changefreq: 'monthly', updated: '2026-12-28' },
  { loc: '/en/', file: './public/en/index.html', language: 'en', priority: '1.0', changefreq: 'weekly', updated: '2026-12-28' },
  { loc: '/privacy/', file: './public/privacy/index.html', language: 'zh-Hans', priority: '0.3', changefreq: 'yearly', updated: '2026-12-28' },
  { loc: '/terms/', file: './public/terms/index.html', language: 'zh-Hans', priority: '0.3', changefreq: 'yearly', updated: '2026-12-28' },
  { loc: '/zh-tw/privacy/', file: './public/zh-tw/privacy/index.html', language: 'zh-Hant', priority: '0.3', changefreq: 'yearly', updated: '2026-12-28' },
  { loc: '/zh-tw/terms/', file: './public/zh-tw/terms/index.html', language: 'zh-Hant', priority: '0.3', changefreq: 'yearly', updated: '2026-12-28' },
  { loc: '/en/privacy/', file: './public/en/privacy/index.html', language: 'en', priority: '0.3', changefreq: 'yearly', updated: '2026-12-28' },
  { loc: '/en/terms/', file: './public/en/terms/index.html', language: 'en', priority: '0.3', changefreq: 'yearly', updated: '2026-12-28' },
];

const stalePaths = [
  './public/index_backup.html',
  './public/mingren-fuha#U043e-zhong-sheng-ji',
  './public/mingren-fuha#U82af-zhong-sheng-ji',
  './public/mingren-fuhaо-zhong-sheng-ji',
  './public/mingren-fuha芯-zhong-sheng-ji',
];

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function removeStalePaths() {
  stalePaths.forEach(p => {
    if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
  });
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function stripHtml(value = '') {
  return String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function htmlMeta(filePath) {
  const html = fs.readFileSync(filePath, 'utf-8');
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
  const description = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1]
    || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)?.[1]
    || '';
  return { title: stripHtml(title), description: stripHtml(description) };
}

function htmlToMarkdown(html) {
  return String(html)
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<nav\b[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer\b[\s\S]*?<\/footer>/gi, '')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, heading) =>
      '\n# ' + heading.replace(/<\/?span\b[^>]*>/gi, '') + '\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n';
}

// Static pages survive rebuilds. Strip the previous placement before rendering
// both the HTML and its ad-free Markdown representation.
function withoutBanner(html) {
  return html.replace(/<style data-anniversary-banner>[\s\S]*?<\/style>\n?/g, '')
    .replace(/<!-- anniversary-banner -->[\s\S]*?<!-- \/anniversary-banner -->\n?/g, '');
}

const bannerLabels = {
  'zh-cn': '种生基引入中国大陆10周年 · 特别回馈 · 梁东荣 · 点击查看线上说明会',
  'zh-tw': '種生基引入中國大陸10週年 · 特別回饋 · 梁東榮 · 點擊查看線上說明會',
  en: '10 Years Since Sheng Ji Came to Mainland China · A Special Thank You · Liang Dongrong · See Briefing Details',
};

function placeBanner(html, file) {
  const root = file.startsWith('en/') ? '/en/' : file.startsWith('zh-tw/') ? '/zh-tw/' : '/';
  const language = root === '/' ? 'zh-cn' : root.slice(1, -1);
  const href = root + 'anniversary/';
  if ('/' + file === href + 'index.html') return html;
  const image = '/assets/img/anniversary-banner/' + language;
  const banner = `<!-- anniversary-banner --><a class="anniversary-banner" href="${href}"><picture>
  <source media="(max-width: 760px)" srcset="${image}-mobile.webp" width="1287" height="975">
  <img src="${image}-desktop.webp" width="1952" height="640" fetchpriority="high" alt="${bannerLabels[language]}">
</picture></a><!-- /anniversary-banner -->\n`;
  // Only the home, video, about and booking layouts have a fixed top bar.
  const fixed = html.includes('<nav class="nav">');
  const home = '/' + file === root + 'index.html';
  const video = file.startsWith('video-') || file.startsWith('videos/');
  const style = `<style data-anniversary-banner>
.anniversary-banner,.anniversary-banner picture,.anniversary-banner img{display:block;width:100%;height:auto}
.anniversary-banner:hover{filter:brightness(1.06)}
.anniversary-banner:focus-visible{outline:4px solid white;outline-offset:-5px}
${fixed ? 'body{padding-top:62px}' : ''}
${home ? '.anniversary-banner+.hero{min-height:auto;padding-top:66px}@media(max-width:760px){.anniversary-banner+.hero{padding-top:46px}}' : ''}
${fixed && !home ? '.anniversary-banner+.page-hero{padding-top:' + (video ? 34 : 58) + 'px}' : ''}
</style>\n`.replace(/\n+/g, '\n');
  const headEnd = html.includes('</head>') ? '</head>' : '<body>';
  const anchor = home || !html.includes('</nav>') ? '<main>' : '</nav>';
  if (!html.includes(anchor) || !html.includes(headEnd)) throw new Error('Missing banner position: ' + file);
  return html.replace(headEnd, style + headEnd).replace(anchor, anchor + banner);
}

function writePageRepresentations() {
  const stack = [PUBLIC_DIR];
  let count = 0;

  while (stack.length) {
    const dir = stack.pop();
    fs.readdirSync(dir, { withFileTypes: true }).forEach(entry => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.name.endsWith('.html')) {
        const file = path.relative(PUBLIC_DIR, fullPath).split(path.sep).join('/');
        if (file === 'anniversary/watch/index.html' || file === 'anniversary/thanks/index.html') return;
        if (file === '404.html') return;
        const original = fs.readFileSync(fullPath, 'utf-8');
        const html = withoutBanner(original);
        const rendered = placeBanner(html, file);
        if (rendered !== original) fs.writeFileSync(fullPath, rendered);
        if (entry.name !== 'index.html') return;
        if (/name=["']robots["'][^>]+noindex/i.test(html)) return;
        fs.writeFileSync(path.join(dir, 'index.md'), htmlToMarkdown(html));
        count += 1;
      }
    });
  }

  return count;
}

function writeAgentResources() {
  const apiDir = path.join(PUBLIC_DIR, 'agent-api');
  const wellKnownDir = path.join(PUBLIC_DIR, '.well-known');
  const skillPublicDir = path.join(wellKnownDir, 'agent-skills', 'site-content');
  const mcpPublicDir = path.join(wellKnownDir, 'mcp');
  ensureDir(apiDir);
  ensureDir(skillPublicDir);
  ensureDir(mcpPublicDir);

  const indexDocument = {
    name: '种生基网站公开内容索引',
    description: '用于搜索和引用本站已公开文章。内容属于传统文化资料，不构成医疗、财务或结果保证。',
    generatedAt: `${contentEntries.reduce((latest, entry) => entry.updated > latest ? entry.updated : latest, '1970-01-01')}T00:00:00.000Z`,
    total: contentEntries.length,
    entries: contentEntries,
  };
  fs.writeFileSync(path.join(apiDir, 'content-index.json'), JSON.stringify(indexDocument, null, 2));

  const openapi = {
    openapi: '3.1.0',
    info: {
      title: '种生基网站公开内容 API',
      version: '1.1.0',
      description: '只读内容查询与完整索引，用于查找并引用本站公开页面。',
      license: {
        name: '本站公开内容使用政策（search=yes, ai-input=yes, ai-train=no）',
        url: `${BASE_URL}/llms.txt`,
      },
    },
    servers: [{ url: BASE_URL }],
    security: [],
    paths: {
      '/api/content-search': {
        get: {
          operationId: 'searchPublicContent',
          summary: '按关键词搜索公开页面',
          description: '返回标题、描述或 URL 同时包含全部查询词的公开页面。空结果返回 200 和空 results。',
          parameters: [
            {
              name: 'q',
              in: 'query',
              required: true,
              description: '查询关键词；多个空格分隔的关键词必须同时匹配。',
              schema: { type: 'string', minLength: 1, maxLength: 100 },
            },
            {
              name: 'language',
              in: 'query',
              required: false,
              schema: { type: 'string', enum: ['zh-Hans', 'zh-Hant', 'en'] },
            },
            {
              name: 'limit',
              in: 'query',
              required: false,
              schema: { type: 'integer', minimum: 1, maximum: 10, default: 5 },
            },
          ],
          responses: {
            200: {
              description: '搜索结果（可以为空）',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/SearchResponse' } },
              },
            },
            400: {
              description: '缺少或无效的查询参数',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
              },
            },
            405: {
              description: '不支持的 HTTP 方法',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
              },
            },
          },
        },
      },
      '/agent-api/content-index.json': {
        get: {
          operationId: 'listPublicContent',
          summary: '列出可公开检索的页面',
          responses: {
            200: {
              description: '公开内容索引',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['name', 'description', 'generatedAt', 'total', 'entries'],
                    properties: {
                      name: { type: 'string' },
                      description: { type: 'string' },
                      generatedAt: { type: 'string', format: 'date-time' },
                      total: { type: 'integer', minimum: 0 },
                      entries: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/ContentEntry' },
                      },
                    },
                  },
                },
              },
            },
            404: {
              description: '内容索引不存在',
            },
          },
        },
      },
    },
    components: {
      schemas: {
        ContentEntry: {
          type: 'object',
          additionalProperties: false,
          required: ['language', 'title', 'description', 'url', 'updated'],
          properties: {
            language: { type: 'string', enum: ['zh-Hans', 'zh-Hant', 'en'] },
            title: { type: 'string' },
            description: { type: 'string' },
            url: { type: 'string', format: 'uri' },
            updated: { type: 'string', format: 'date' },
          },
        },
        SearchResponse: {
          type: 'object',
          additionalProperties: false,
          required: ['query', 'language', 'limit', 'total', 'results'],
          properties: {
            query: { type: 'string' },
            language: { type: ['string', 'null'], enum: ['zh-Hans', 'zh-Hant', 'en', null] },
            limit: { type: 'integer', minimum: 1, maximum: 10 },
            total: { type: 'integer', minimum: 0 },
            results: { type: 'array', items: { $ref: '#/components/schemas/ContentEntry' } },
          },
        },
        ErrorResponse: {
          type: 'object',
          additionalProperties: false,
          required: ['error'],
          properties: {
            error: {
              type: 'object',
              additionalProperties: false,
              required: ['code', 'message'],
              properties: {
                code: { type: 'string' },
                message: { type: 'string' },
              },
            },
          },
        },
      },
    },
  };
  fs.writeFileSync(path.join(apiDir, 'openapi.json'), JSON.stringify(openapi, null, 2));
  fs.writeFileSync(path.join(apiDir, 'docs.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>种生基网站公开内容 API</title><body><main><h1>种生基网站公开内容 API</h1><p>这是只读公开内容服务，用于查找并引用本站文章。</p><h2>查询</h2><p><code>GET /api/content-search?q=费用&amp;language=zh-Hans&amp;limit=5</code></p><p>q 为必填参数；language 可选 zh-Hans、zh-Hant 或 en；limit 为 1–10，默认 5。无匹配结果时返回空 results。</p><ul><li><a href="/api/content-search?q=%E8%B4%B9%E7%94%A8&amp;language=zh-Hans&amp;limit=5">查询示例</a></li><li><a href="/agent-api/content-index.json">完整内容索引</a></li><li><a href="/agent-api/openapi.json">OpenAPI 文档</a></li><li><a href="/.well-known/mcp/server-card.json">MCP Server Card</a></li></ul><p>传统文化内容不构成医疗、财务或结果保证。</p></main></body></html>`);

  const skillSource = './agent-skills/site-content/SKILL.md';
  const skillText = fs.readFileSync(skillSource, 'utf-8');
  const skillDigest = crypto.createHash('sha256').update(skillText).digest('hex');
  fs.writeFileSync(path.join(skillPublicDir, 'SKILL.md'), skillText);
  fs.writeFileSync(path.join(wellKnownDir, 'agent-skills', 'index.json'), JSON.stringify({
    $schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json',
    skills: [{
      name: 'site-content',
      type: 'skill-md',
      description: '搜索、读取并引用种生基网站的公开内容。',
      url: `${BASE_URL}/.well-known/agent-skills/site-content/SKILL.md`,
      digest: `sha256:${skillDigest}`,
    }],
  }, null, 2));

  const apiCatalogText = JSON.stringify({
    linkset: [{
      anchor: `${BASE_URL}/api/content-search`,
      'service-desc': [{ href: `${BASE_URL}/agent-api/openapi.json`, type: 'application/vnd.oai.openapi+json;version=3.1' }],
      'service-doc': [{ href: `${BASE_URL}/agent-api/docs.html`, type: 'text/html' }],
    }],
  }, null, 2);
  fs.writeFileSync(path.join(wellKnownDir, 'api-catalog.json'), apiCatalogText);

  fs.writeFileSync(path.join(wellKnownDir, 'ai-catalog.json'), JSON.stringify({
    specVersion: '1.0',
    host: { displayName: '种生基网站', identifier: 'did:web:www.zhongshengji.vip' },
    entries: [
      {
        identifier: 'urn:air:www.zhongshengji.vip:api:public-content',
        displayName: '种生基网站公开内容索引',
        type: 'application/vnd.oai.openapi+json;version=3.1',
        url: `${BASE_URL}/agent-api/openapi.json`,
        representativeQueries: ['什么是种生基', '种生基需要准备什么', '种生基费用和流程是什么'],
      },
      {
        identifier: 'urn:air:www.zhongshengji.vip:mcp:public-content',
        displayName: '种生基网站公开内容 MCP',
        type: 'application/json',
        url: `${BASE_URL}/.well-known/mcp/server-card.json`,
        representativeQueries: ['通过 MCP 搜索种生基公开内容', '查找种生基流程文章', '查询种生基费用页面'],
      },
      {
        identifier: 'urn:air:www.zhongshengji.vip:skill:site-content',
        displayName: '种生基网站内容查询 Skill',
        type: 'text/markdown',
        url: `${BASE_URL}/.well-known/agent-skills/site-content/SKILL.md`,
        representativeQueries: ['搜索种生基相关文章', '读取种生基常见问题', '引用种生基网站公开资料'],
      },
    ],
  }, null, 2));

  fs.writeFileSync(path.join(mcpPublicDir, 'server-card.json'), JSON.stringify({
    name: 'zhongshengji-public-content',
    title: '种生基网站公开内容 MCP',
    description: '通过一个有边界的只读工具搜索 zhongshengji.vip 已公开的文章和视频页面。',
    version: '1.0.0',
    mcp: {
      endpoint: `${BASE_URL}/api/mcp`,
      transport: 'streamable-http',
      protocolVersions: ['2025-11-25', '2025-06-18', '2025-03-26'],
      authentication: { type: 'none' },
    },
    tools: [{
      name: 'search_site_content',
      description: '按关键词和可选语言搜索本站公开内容。',
      readOnly: true,
    }],
    boundaries: {
      reads: '仅限本站公开内容索引',
      writes: false,
      personalData: false,
      disclaimer: '传统文化内容不构成医疗、财务或效果保证。',
    },
  }, null, 2));

  const contentPolicyLines = [
    '## 内容使用政策',
    '',
    '- 搜索索引：允许（search=yes）',
    '- AI 输入与带来源引用：允许（ai-input=yes）',
    '- AI 模型训练：不授权（ai-train=no）',
    '',
  ];
  const corePaths = new Set([
    '/',
    '/about/',
    '/yuyue/',
    '/zhong-sheng-ji-shi-shen-me/',
    '/zhong-sheng-ji-jia-ge-fei-yong/',
    '/zhong-sheng-ji-jinji-zhuyishi/',
    '/zhong-sheng-ji-pian-ju-bian-bie/',
    '/videos/',
    '/zh-tw/',
    '/zh-tw/about/',
    '/zh-tw/yuyue/',
    '/en/',
    '/en/yuyue/',
    '/en/about/',
  ]);
  const coreEntries = contentEntries.filter(entry => {
    const pathname = new URL(entry.url).pathname;
    return corePaths.has(pathname);
  });
  const llmsLines = [
    '# 种生基网站',
    '',
    '> 台湾兹心阁种生基公开资料。内容属于传统文化介绍，个人体验因人而异，不构成医疗、财务或结果保证。',
    '',
    ...contentPolicyLines,
    '## 核心内容',
    '',
    ...coreEntries.map(entry => `- [${entry.title}](${entry.url}): ${entry.description}`),
    '',
    '## 机器可读入口',
    '',
    `- [完整公开资料](${BASE_URL}/llms-full.txt)`,
    `- [公开内容查询 API](${BASE_URL}/api/content-search?q=%E7%A7%8D%E7%94%9F%E5%9F%BA)`,
    `- [内容索引](${BASE_URL}/agent-api/content-index.json)`,
    `- [OpenAPI](${BASE_URL}/agent-api/openapi.json)`,
    `- [MCP Server Card](${BASE_URL}/.well-known/mcp/server-card.json)`,
    `- [Agent Skill](${BASE_URL}/.well-known/agent-skills/site-content/SKILL.md)`,
  ];
  const languageSections = [
    ['简体中文', 'zh-Hans'],
    ['繁體中文', 'zh-Hant'],
    ['English', 'en'],
  ].flatMap(([heading, language]) => [
    `## ${heading}`,
    '',
    ...contentEntries
      .filter(entry => entry.language === language)
      .map(entry => `- [${entry.title}](${entry.url}): ${entry.description}（更新：${entry.updated}）`),
    '',
  ]);
  const llmsFullLines = [
    '# 种生基网站完整公开资料索引',
    '',
    '> 本文件汇总网站全部公开页面的标题、摘要、语言和更新时间。传统文化内容不构成医疗、财务或结果保证。',
    '',
    ...contentPolicyLines,
    ...languageSections,
    '## 机器可读入口',
    '',
    `- [简要导航](${BASE_URL}/llms.txt)`,
    `- [公开内容查询 API](${BASE_URL}/api/content-search?q=%E7%A7%8D%E7%94%9F%E5%9F%BA)`,
    `- [结构化内容索引](${BASE_URL}/agent-api/content-index.json)`,
    `- [OpenAPI](${BASE_URL}/agent-api/openapi.json)`,
    `- [MCP Server Card](${BASE_URL}/.well-known/mcp/server-card.json)`,
    `- [Agent Skill](${BASE_URL}/.well-known/agent-skills/site-content/SKILL.md)`,
  ];
  fs.writeFileSync(path.join(PUBLIC_DIR, 'llms.txt'), llmsLines.join('\n') + '\n');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'llms-full.txt'), llmsFullLines.join('\n') + '\n');
}

function listJsonFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.json'))
    .sort()
    .map(f => path.join(dir, f));
}

function getLastmod(data, filePath) {
  const schema = data && data.schema ? data.schema : {};
  const candidates = [
    schema.dateModified,
    schema.datePublished,
    schema.uploadDate,
    data.dateModified,
    data.datePublished,
  ].filter(Boolean);

  if (candidates.length > 0) return String(candidates[0]).slice(0, 10);

  // No declared date: fail loudly instead of inventing a lastmod from the
  // checkout mtime or today's date. Add schema.dateModified to the data file.
  throw new Error('Missing schema dateModified/datePublished/uploadDate in ' + filePath);
}

function extractFaqItems(schema) {
  if (!schema) return [];

  const schemas = Array.isArray(schema['@graph']) ? schema['@graph'] : [schema];
  const items = [];

  schemas.forEach(node => {
    const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
    const isFaq = types.includes('FAQPage') || Array.isArray(node.mainEntity);
    if (!isFaq || !Array.isArray(node.mainEntity)) return;

    node.mainEntity.forEach(entity => {
      if (!entity || entity['@type'] !== 'Question') return;
      const answer = entity.acceptedAnswer && entity.acceptedAnswer.text;
      if (!entity.name || !answer) return;
      items.push({
        question: entity.name,
        answer,
      });
    });
  });

  return items;
}

function addFaqSchema(schema, faqItems) {
  if (!Array.isArray(faqItems) || faqItems.length === 0) return schema || {};

  const source = schema || {};
  const graph = Array.isArray(source['@graph'])
    ? source['@graph'].map(node => ({ ...node }))
    : [{ ...source }];

  graph.forEach(node => delete node['@context']);
  graph.push({
    '@type': 'FAQPage',
    mainEntity: faqItems.map(item => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  });

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

function buildLanguageMaps() {
  const maps = {
    byEn: new Map(),
    byZhHans: new Map(),
    byZhHant: new Map(),
    // 互指校验：仅当英文数据文件真实存在且声明了对应中文 slug 时，
    // 中文页才输出 hreflang="en"，避免非互指的 hreflang 被 Google 忽略
    enTargetByZhHans: new Map(),
  };

  listJsonFiles(LANG_CONFIG['en'].dir).forEach(filePath => {
    const data = readJson(filePath);
    if (data.slug && data.slugZhHans) {
      maps.enTargetByZhHans.set(data.slugZhHans, data.slug);
    }
  });

  Object.entries(LANG_CONFIG).forEach(([lang, cfg]) => {
    listJsonFiles(cfg.dir).forEach(filePath => {
      const data = readJson(filePath);
      const zhHans = data.slugZhHans || (lang === 'zh-hans' ? data.slug : undefined);
      const zhHant = data.slugZhHant || (lang === 'zh-hant' ? data.slug : zhHans);
      const en = data.slugEn || (lang === 'en' ? data.slug : undefined);
      const record = { zhHans, zhHant, en };

      if (en && !maps.byEn.has(en)) maps.byEn.set(en, record);
      if (zhHans && !maps.byZhHans.has(zhHans)) maps.byZhHans.set(zhHans, record);
      if (zhHant && !maps.byZhHant.has(zhHant)) maps.byZhHant.set(zhHant, record);
    });
  });

  return maps;
}

// Group translations by the original slug, using labels from each homepage.
function articleSection(slug, lang) {
  const labels = (simplified, traditional, english) =>
    ({ 'zh-hans': simplified, 'zh-hant': traditional, en: english })[lang];
  switch (slug) {
    case 'zhong-sheng-ji-jia-ge-fei-yong':
      return labels('费用说明', '費用說明', 'Pricing');
    case 'zhong-sheng-ji-duojiu-jian-xiao':
      return labels('效果时间线', '效果時間線', 'Fundamentals');
    case 'zhong-sheng-ji-zuofa-buzhou':
    case 'zhong-sheng-ji-quan-guo-cheng':
    case 'zhong-sheng-ji-xuyao-sheme-wupin':
      return labels('仪式全过程', '儀式流程', 'Process');
    case 'zhong-sheng-ji-pian-ju-bian-bie':
      return labels('防骗指南', '防騙指南', 'Due Diligence');
    case 'taiwan-lin-laoshi-zhong-sheng-ji':
    case 'zhong-sheng-ji-fengshui-shi-nali-zhao':
      return labels('师资背景', '深入了解', 'Due Diligence');
    case 'malaixiya-xinjiapo-zhong-sheng-ji':
    case 'xianggang-zhong-sheng-ji':
      return labels('按场景了解', '深入了解', 'Overseas Clients');
    case 'guanjian-juece-qian-zhong-sheng-ji':
    case 'zinv-kaoshi-shengxue-zhong-sheng-ji':
    case 'yunshi-shoucuo-zhuanyun-zhong-sheng-ji':
    case 'jiankang-tiaoli-zhong-sheng-ji':
    case 'qiyejia-jiazu-chuancheng-zhong-sheng-ji':
      return labels('按场景了解', '深入了解', 'Learn More');
    default:
      return labels('基础知识', '基礎知識', 'Fundamentals');
  }
}

function enrichDataForLanguage(data, lang, maps) {
  const enriched = { ...data };
  let record;

  if (lang === 'en') {
    record = maps.byEn.get(enriched.slug);
    enriched.slugEn = enriched.slug;
  } else if (lang === 'zh-hant') {
    record = maps.byZhHant.get(enriched.slug) || maps.byZhHans.get(enriched.slug);
    enriched.slugZhHant = enriched.slug;
  } else {
    record = maps.byZhHans.get(enriched.slug) || maps.byZhHant.get(enriched.slug);
    enriched.slugZhHans = enriched.slug;
  }

  enriched.slugZhHans = enriched.slugZhHans || (record && record.zhHans) || enriched.slug;
  enriched.slugZhHant = enriched.slugZhHant || (record && record.zhHant) || enriched.slugZhHans || enriched.slug;

  if (lang === 'en') {
    enriched.hasEn = true;
    enriched.slugEn = enriched.slug;
  } else {
    // 只承认互指的英文版：英文数据文件必须声明 slugZhHans 指回本页
    const reciprocalEn = maps.enTargetByZhHans.get(enriched.slugZhHans);
    enriched.hasEn = Boolean(reciprocalEn);
    enriched.slugEn = reciprocalEn || '';
  }

  enriched.isServicePage = Boolean(data.isBooking || data.isAbout);
  enriched.brandName = brandNames[lang];
  const schema = { ...enriched.schema, publisher: publisher(lang) };
  if ([].concat(schema['@type']).includes('Article')) {
    schema.mainEntityOfPage = {
      '@type': 'WebPage',
      '@id': `${BASE_URL}/${LANG_CONFIG[lang].outPrefix}${enriched.slug}/`,
    };
    schema.description = enriched.metaDescription;
    schema.articleSection = articleSection(enriched.slugZhHans, lang);
    schema.inLanguage = { 'zh-hans': 'zh-CN', 'zh-hant': 'zh-TW', en: 'en' }[lang];
    schema.image = `${BASE_URL}/assets/img/og-default.png`;
  }
  if (schema.author?.['@type'] === 'Person' && ['梁东荣', '梁東榮', 'Liang Dongrong'].includes(schema.author.name)) {
    schema.author = { ...schema.author, '@id': `${BASE_URL}/about/#liang-dongrong` };
  }
  enriched.schemaString = JSON.stringify(schema, null, 2).replace(/</g, '\\u003c');
  enriched.faqItems = extractFaqItems(enriched.schema);
  enriched.lang = lang;

  return enriched;
}

function renderPage(tmpl, data, outDir) {
  ensureDir(outDir);
  fs.writeFileSync(path.join(outDir, 'index.html'), tmpl(data));
}

function escapeXml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sitemapEntry(page) {
  const videoXml = (page.videos || []).map(video => `
    <video:video>
      <video:thumbnail_loc>${escapeXml(video.thumbnailLoc)}</video:thumbnail_loc>
      <video:title>${escapeXml(video.title)}</video:title>
      <video:description>${escapeXml(video.description)}</video:description>
      <video:player_loc>${escapeXml(video.playerLoc)}</video:player_loc>
    </video:video>`).join('');

  return `  <url>
    <loc>${BASE_URL}${page.loc}</loc>${page.lastmod ? `
    <lastmod>${page.lastmod}</lastmod>` : ''}
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>${videoXml}
  </url>`;
}

function build() {
  ensureDir(PUBLIC_DIR);
  ensureDir('./public/zh-tw');
  ensureDir('./public/en');
  removeStalePaths();

  for (const [file, name] of [['index.html', 'home-zh-hans'], ['zh-tw/index.html', 'home-zh-hant']]) {
    const target = path.join(PUBLIC_DIR, file);
    const html = fs.readFileSync(target, 'utf8');
    const styles = inlineStyles([name, 'contact-shared-v2', 'process-evidence']);
    const rendered = html.replace(/<style data-local-styles>[\s\S]*?<\/style>/, () => styles);
    if (rendered !== html) fs.writeFileSync(target, rendered);
  }

  const maps = buildLanguageMaps();
  const pages = [];

  staticPages.forEach(page => {
    if (fs.existsSync(page.file)) {
      const meta = htmlMeta(page.file);
      pages.push({
        ...page,
        lastmod: page.updated,
      });
      contentEntries.push({
        language: page.language,
        title: meta.title,
        description: meta.description,
        url: `${BASE_URL}${page.loc}`,
        updated: page.updated,
      });
    }
  });

  Object.entries(LANG_CONFIG).forEach(([lang, cfg]) => {
    const files = listJsonFiles(cfg.dir);
    const tmpl = templates[lang];

    files.forEach(filePath => {
      const rawData = readJson(filePath);
      const data = enrichDataForLanguage(rawData, lang, maps);
      const loc = `/${cfg.outPrefix}${data.slug}/`;
      const outDir = path.join(PUBLIC_DIR, cfg.outPrefix, data.slug);

      renderPage(tmpl, data, outDir);
      console.log(`✓ [${cfg.label}] ${loc}`);

      pages.push({
        loc,
        lastmod: getLastmod(rawData, filePath),
        priority: '0.8',
        changefreq: 'monthly',
      });
      contentEntries.push({
        language: cfg.hreflang,
        title: stripHtml(rawData.metaTitle || rawData.h1),
        description: stripHtml(rawData.metaDescription || rawData.heroSub),
        url: `${BASE_URL}${loc}`,
        updated: getLastmod(rawData, filePath),
      });
    });
  });

  const videoRecords = listJsonFiles('./data/video').map(filePath => ({
    filePath,
    rawData: readJson(filePath),
  }));
  const watchVideos = new Map(videoRecords
    .map(record => record.rawData)
    .filter(item => item.mainVideoId && item.slug !== 'videos')
    .map(item => [item.mainVideoId, item.schema]));
  const videoDirectory = videoRecords
    .map(record => record.rawData)
    .filter(record => record.slug !== 'videos')
    .map(record => ({
      slug: record.slug,
      label: record.pageTag,
      title: stripHtml(record.h1 || record.metaTitle),
      description: stripHtml(record.heroSub || record.metaDescription),
    }));

  videoRecords.forEach(({ filePath, rawData }) => {
    const coverId = rawData.mainVideoId || rawData.videoGrid?.[0]?.videoId;
    const videoIds = [coverId, ...(rawData.videoGrid || []).map(item => item.videoId)];
    for (const id of videoIds) {
      if (!/^[a-zA-Z0-9_-]{11}$/.test(id) || !fs.existsSync(path.join(PUBLIC_DIR, 'assets/img/video', id + '.jpg'))) {
        throw new Error('Missing local video cover for ' + id);
      }
    }
    const coverUrl = `${BASE_URL}/assets/img/video/${coverId}.jpg`;
    const currentIndex = videoDirectory.findIndex(item => item.slug === rawData.slug);
    const relatedVideos = currentIndex < 0 ? [] : Array.from({ length: Math.min(4, videoDirectory.length - 1) }, (_, offset) => (
      videoDirectory[(currentIndex + offset + 1) % videoDirectory.length]
    ));
    const baseSchema = rawData.slug === 'videos' ? {
      ...(rawData.schema || {}),
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: videoDirectory.length,
        itemListElement: videoDirectory.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.title,
          url: `${BASE_URL}/${item.slug}/`,
        })),
      },
    } : (rawData.schema || {});
    const faqItems = Array.isArray(rawData.faqItems) && rawData.faqItems.length > 0
      ? rawData.faqItems
      : extractFaqItems(rawData.schema);
    if (baseSchema.thumbnailUrl) baseSchema.thumbnailUrl = coverUrl;
    const clips = [];
    if (baseSchema['@type'] === 'ItemList') {
      baseSchema.itemListElement = rawData.videoGrid.map((entry, index) => {
        const item = {
          '@type': 'VideoObject',
          name: entry.title,
          description: entry.description,
          url: `https://www.youtube.com/watch?v=${entry.videoId}`,
          embedUrl: `https://www.youtube.com/embed/${entry.videoId}`,
          thumbnailUrl: `${BASE_URL}/assets/img/video/${entry.videoId}.jpg`,
          uploadDate: entry.uploadDate,
          publisher: publisher('zh-hans'),
        };
        clips.push(item);
        return { '@type': 'ListItem', position: index + 1, item };
      });
    } else if (rawData.slug === 'videos') {
      const { name, description, uploadDate, duration, embedUrl } = watchVideos.get(coverId);
      baseSchema.video = {
        '@type': 'VideoObject', name, description, uploadDate, duration, embedUrl, thumbnailUrl: coverUrl,
      };
    }
    // For an ItemList, attribute the containing page rather than the list itself.
    const videoPublisher = publisher('zh-hans');
    const publishedSchema = baseSchema['@type'] === 'ItemList'
      ? { ...baseSchema, mainEntityOfPage: { '@type': 'CollectionPage', url: baseSchema.url, publisher: videoPublisher } }
      : { ...baseSchema, publisher: videoPublisher };
    const schema = addFaqSchema(publishedSchema, faqItems);
    const data = {
      ...rawData,
      coverId,
      brandName: brandNames['zh-hans'],
      schemaString: JSON.stringify(schema, null, 2),
      faqItems,
      videoDirectory: rawData.slug === 'videos' ? videoDirectory : [],
      relatedVideos,
      lang: 'video',
    };
    const loc = `/${data.slug}/`;
    const outDir = path.join(PUBLIC_DIR, data.slug);

    renderPage(templates.video, data, outDir);
    console.log(`✓ [视频] ${loc}`);

    pages.push({
      loc,
      lastmod: getLastmod(rawData, filePath),
      priority: data.slug === 'videos' ? '0.8' : '0.7',
      changefreq: 'monthly',
      videos: data.mainVideoId ? [{
        thumbnailLoc: coverUrl,
        title: stripHtml(data.h1 || data.metaTitle),
        description: stripHtml(data.metaDescription || data.heroSub),
        playerLoc: `https://www.youtube.com/embed/${data.mainVideoId}`,
      }] : clips.map(item => ({
        thumbnailLoc: item.thumbnailUrl,
        title: item.name,
        description: item.description,
        playerLoc: item.embedUrl,
      })),
    });
    contentEntries.push({
      language: 'zh-Hans',
      title: stripHtml(rawData.metaTitle || rawData.h1),
      description: stripHtml(rawData.metaDescription || rawData.heroSub),
      url: `${BASE_URL}${loc}`,
      updated: getLastmod(rawData, filePath),
    });
  });

  const seen = new Set();
  const uniquePages = pages
    .filter(page => {
      if (seen.has(page.loc)) return false;
      seen.add(page.loc);
      return true;
    })
    .sort((a, b) => a.loc.localeCompare(b.loc));

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${uniquePages.map(sitemapEntry).join('\n')}
</urlset>`;

  fs.writeFileSync('./public/sitemap.xml', sitemapXml);
  console.log(`\n✓ sitemap.xml 已更新（${uniquePages.length} 个 URL）`);
  writeAgentResources();
  const markdownCount = writePageRepresentations();
  console.log(`✓ AI 公开内容索引已更新（${contentEntries.length} 条）`);
  console.log(`✓ Markdown 表示已更新（${markdownCount} 个页面）`);
  console.log('✓ 完成！');
}

build();
