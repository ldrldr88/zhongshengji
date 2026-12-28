const assert = require('assert');
const fs = require('fs');

const contentSearchHandler = require('./api/content-search');
const mcpHandler = require('./api/mcp');

function invoke(handler, request) {
  const headers = {};
  let body = '';
  const response = {
    statusCode: 200,
    setHeader(name, value) {
      headers[String(name).toLowerCase()] = value;
    },
    end(value = '') {
      body = value;
    },
  };
  handler(request, response);
  return { statusCode: response.statusCode, headers, body };
}

function json(body) {
  return body ? JSON.parse(body) : null;
}

const known = invoke(contentSearchHandler, {
  method: 'GET',
  query: { q: '费用', language: 'zh-Hans', limit: '3' },
});
assert.equal(known.statusCode, 200);
assert.ok(json(known.body).total > 0);
assert.ok(json(known.body).results.length <= 3);

const empty = invoke(contentSearchHandler, {
  method: 'GET',
  query: { q: '绝对不存在的查询词-8f1d2a' },
});
assert.equal(empty.statusCode, 200);
assert.deepEqual(json(empty.body).results, []);

const missing = invoke(contentSearchHandler, { method: 'GET', query: {} });
assert.equal(missing.statusCode, 400);
assert.equal(json(missing.body).error.code, 'missing_query');

const invalidLanguage = invoke(contentSearchHandler, {
  method: 'GET',
  query: { q: '费用', language: 'de' },
});
assert.equal(invalidLanguage.statusCode, 400);
assert.equal(json(invalidLanguage.body).error.code, 'invalid_language');

const naturalPreparationQuery = invoke(contentSearchHandler, {
  method: 'GET',
  query: { q: '种生基需要准备什么', language: 'zh-Hans', limit: '3' },
});
assert.equal(naturalPreparationQuery.statusCode, 200);
assert.ok(json(naturalPreparationQuery.body).total > 0);
assert.ok(json(naturalPreparationQuery.body).results.some(result => (
  result.url.endsWith('/zhong-sheng-ji-xuyao-sheme-wupin/')
)));

const scamPreventionQuery = invoke(contentSearchHandler, {
  method: 'GET',
  query: { q: '种生基怎么防骗', language: 'zh-Hans', limit: '3' },
});
assert.equal(scamPreventionQuery.statusCode, 200);
assert.ok(json(scamPreventionQuery.body).total > 0);
assert.ok(json(scamPreventionQuery.body).results.some(result => (
  result.url.endsWith('/zhong-sheng-ji-pian-ju-bian-bie/')
)));

const initialize = invoke(mcpHandler, {
  method: 'POST',
  headers: {},
  body: {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'local-audit', version: '1.0.0' },
    },
  },
});
assert.equal(initialize.statusCode, 200);
assert.equal(json(initialize.body).result.protocolVersion, '2025-11-25');

const list = invoke(mcpHandler, {
  method: 'POST',
  headers: {},
  body: { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
});
assert.equal(list.statusCode, 200);
assert.equal(json(list.body).result.tools[0].name, 'search_site_content');
assert.equal(json(list.body).result.tools[0].annotations.readOnlyHint, true);
assert.deepEqual(
  json(list.body).result.tools[0].outputSchema.properties.language.anyOf,
  [
    { type: 'string', enum: ['zh-Hans', 'zh-Hant', 'en'] },
    { type: 'null' },
  ],
);

const call = invoke(mcpHandler, {
  method: 'POST',
  headers: {},
  body: {
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'search_site_content', arguments: { q: '流程', limit: 2 } },
  },
});
assert.equal(call.statusCode, 200);
assert.equal(json(call.body).result.isError, false);
assert.ok(json(call.body).result.structuredContent.total > 0);

const notification = invoke(mcpHandler, {
  method: 'POST',
  headers: {},
  body: { jsonrpc: '2.0', method: 'notifications/initialized' },
});
assert.equal(notification.statusCode, 202);
assert.equal(notification.body, '');

const rejectedOrigin = invoke(mcpHandler, {
  method: 'POST',
  headers: { origin: 'https://example.invalid' },
  body: { jsonrpc: '2.0', id: 4, method: 'tools/list', params: {} },
});
assert.equal(rejectedOrigin.statusCode, 403);

const openapi = JSON.parse(fs.readFileSync('./public/agent-api/openapi.json', 'utf8'));
assert.ok(openapi.paths['/api/content-search']);
const serverCard = JSON.parse(fs.readFileSync('./public/.well-known/mcp/server-card.json', 'utf8'));
assert.equal(serverCard.mcp.endpoint, 'https://www.zhongshengji.vip/api/mcp');

console.log('✓ Agent API 与只读 MCP 本地契约测试通过');

const index = JSON.parse(fs.readFileSync('./public/agent-api/content-index.json', 'utf8'));
const expectedBrands = { 'zh-Hans': '兹心阁', 'zh-Hant': '茲心閣', en: 'Zi Xin Ge' };
const publisherId = 'https://www.zhongshengji.vip/#organization';
for (const { url, language } of index.entries) {
  const html = fs.readFileSync(`./public${new URL(url).pathname}index.html`, 'utf8');
  const brand = expectedBrands[language];
  assert.ok(html.includes(`<meta property="og:site_name" content="${brand}">`), url);
  assert.doesNotMatch(html, /慈心[阁閣]|Tzu[ -]?Hsin[ -]?Ge/i, url);
  let hasOrganization = false;
  for (const [, source] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    JSON.parse(source, (_, node) => {
      if (node?.publisher) assert.equal(node.publisher['@id'], publisherId, url);
      if (node?.['@id'] === publisherId && node.name) {
        assert.equal(node.name, brand, url);
        hasOrganization = true;
      }
      return node;
    });
  }
  assert.ok(hasOrganization, url);
}
console.log(`✓ 已核对 ${index.entries.length} 页的品牌名和机构标识`);

const site = 'https://www.zhongshengji.vip';
const homepageHeadings = { '/': '种生基台湾风水世家三代传承', '/zh-tw/': '種生基台灣風水世家三代傳承', '/en/': 'Zhong Sheng Ji The Ancient Taoist Living Tomb Ritual · Traditions in Taiwan' };
const sectionLabels = {};
for (const [path, title] of Object.entries(homepageHeadings)) {
  const html = fs.readFileSync(`./public${path}index.html`, 'utf8');
  const headings = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)];
  assert.deepEqual(headings.map(match => match[1].replace(/<[^>]+>/g, '')), [title], path);
  const md = fs.readFileSync(`./public${path}index.md`, 'utf8');
  assert.ok(md.split('\n').includes('# ' + title), path);
  const lang = html.match(/<html lang="([^"]+)"/)[1];
  sectionLabels[lang] = new Set([...html.matchAll(/class="(?:section-tag|inner-link-label|page-link-label)"[^>]*>([^<]+)</g)]
    .map(match => match[1]));
}
const alternates = new Map();
for (const { url, language } of index.entries) {
  const pathname = new URL(url).pathname;
  const html = fs.readFileSync(`./public${pathname}index.html`, 'utf8');
  assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic|googletagmanager\.com/, pathname);
  assert.ok(html.includes('src="/assets/js/analytics.js" defer'), pathname);
  assert.equal(html.includes('/assets/css/english-fonts.css'), language === 'en', pathname);
  const targets = [...html.matchAll(/<link rel="alternate" hreflang="[^"]+"\s+href="([^"]+)"/g)].map(match => match[1]);
  assert.ok(!targets.length || targets.some(target => target !== url), url);
  assert.doesNotMatch(html, /<div class="reader-guide-links" aria-label=/, url);
  alternates.set(url, targets);
  if (language === 'en') {
    assert.ok(html.includes('href="/en/yuyue/"'), pathname);
    assert.ok(html.includes('href="/en/about/"'), pathname);
    assert.doesNotMatch(html, /<a [^>]*href="\/yuyue\/"[^>]*>(?!简体)/, pathname);
  } else {
    assert.doesNotMatch(html, /<a [^>]*href="\/en\/yuyue\/[^"]*"[^>]*>(?!EN|English)/, pathname);
  }
  for (const [frame] of html.matchAll(/<iframe\b[^>]+>/g)) {
    const id = frame.match(/src="https:\/\/www\.youtube\.com\/embed\/([\w-]{11})/)[1];
    assert.ok(frame.includes('srcdoc=') && frame.includes(`/assets/img/video/${id}.jpg`), pathname);
    assert.ok(fs.existsSync(`./public/assets/img/video/${id}.jpg`), id);
  }
}
for (const [url, targets] of alternates) {
  for (const target of targets) assert.ok(alternates.get(target)?.includes(url), url + ' ↔ ' + target);
}
for (const slug of ['about', 'yuyue']) {
  assert.ok(alternates.get(`${site}/${slug}/`).includes(`${site}/en/${slug}/`));
}
console.log('✓ 预约路径、多语言互链、字体及视频封面验证通过');

const videoQuestions = new Set();
const sitemap = fs.readFileSync('./public/sitemap.xml', 'utf8');
for (const { url, description } of index.entries) {
  const html = fs.readFileSync(`./public${new URL(url).pathname}index.html`, 'utf8');
  const videoIds = new Set();
  let articles = 0;
  for (const [, source] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    JSON.parse(source, (_, node) => {
      const types = [].concat(node?.['@type']);
      if (types.includes('Article')) {
        articles++;
        assert.deepStrictEqual(node.mainEntityOfPage, { '@type': 'WebPage', '@id': url }, url);
        assert.ok(html.includes(`<link rel="canonical" href="${url}">`), url);
        assert.ok(node.description?.trim(), url);
        assert.equal(node.description, description, url);
        assert.ok(sectionLabels[node.inLanguage]?.has(node.articleSection), url);
        assert.ok(node.image && html.includes(`property="og:image" content="${node.image}"`), url);
        assert.equal(node.inLanguage, html.match(/<html lang="([^"]+)"/)[1], url);
        assert.match(node.datePublished, /^\d{4}-\d{2}-\d{2}$/, url);
        assert.equal(new Date(node.datePublished).toISOString().slice(0, 10), node.datePublished, url);
        assert.ok(Date.parse(node.datePublished) <= Date.parse(node.dateModified), url);
        assert.notEqual(node.datePublished, '2026-01-01', url);
      }
      if (types.includes('VideoObject')) {
        assert.ok(node.name && node.description && node.thumbnailUrl && node.embedUrl && Date.parse(node.uploadDate), url);
        videoIds.add(node.embedUrl);
      }
      if (url.includes('/video-') && types.includes('Question')) {
        assert.ok(!videoQuestions.has(node.name), url + ' repeats ' + node.name);
        videoQuestions.add(node.name);
      }
      return node;
    });
  }
  if (html.includes('property="og:type" content="article"')) assert.equal(articles, 1, url);
  if (url.endsWith('/video-kehu-quancheng/')) assert.equal(videoIds.size, 5);
  const block = sitemap.split(`<loc>${url}</loc>`)[1].split('</url>')[0];
  assert.equal((block.match(/<video:player_loc>/g) || []).length, videoIds.size, url);
  for (const player of videoIds) {
    assert.ok(block.includes(`<video:player_loc>${player}</video:player_loc>`), url);
    assert.ok(html.includes(`src="${player}?`), url);
  }
}
console.log('✓ 文章配图、视频结构化数据和网站地图验证通过');

const briefingPath = '/anniversary/watch/';
const checkout = 'https://buy.stripe.com/fZudRbbnKghp2xJfQm6oo00';
const briefing = fs.readFileSync('./public' + briefingPath + 'index.html', 'utf8');
assert.match(briefing, /name="robots" content="noindex/);
assert.ok(!sitemap.includes(briefingPath));
assert.ok(!index.entries.some(entry => entry.url.includes(briefingPath)));
assert.ok(!briefing.includes(checkout));
for (const root of Object.keys(homepageHeadings)) {
  const landing = root + 'anniversary/';
  const page = fs.readFileSync('./public' + landing + 'index.html', 'utf8');
  assert.ok(fs.readFileSync('./public' + root + 'index.html', 'utf8').includes('href="' + landing + '"'));
  assert.ok(sitemap.includes('<loc>' + site + landing + '</loc>'));
  assert.equal((page.match(/class="chapter"/g) || []).length, 9);
  const buttons = [...page.matchAll(/<div class="notice">([^<]+)<a href="mailto:[^"]+">[^<]+<\/a><\/div><a class="book" href="([^"]+)"/g)];
  assert.equal(buttons.length, 4);
  for (const [, notice, href] of buttons) {
    assert.ok(notice.includes({'/':'简体中文版','/zh-tw/':'繁體中文版','/en/':'English recording'}[root]), landing);
    assert.equal(href, checkout);
  }
  for (const target of Object.keys(homepageHeadings)) {
    assert.ok(alternates.get(site + landing).includes(site + target + 'anniversary/'));
  }
}
console.log('✓ 三语邀请函、12 个收款入口和说明会页索引设置验证通过');

assert.ok(!briefing.includes('anniversary-banner'));
const guestScript = fs.readFileSync('./public/assets/js/anniversary-guest.js', 'utf8');
for (const [lang, id] of [['zh-CN','FPEynhlNfkA'],['zh-TW','ogPnQglfBao'],['en','zqnXZnqWiHc']]) {
  assert.ok(guestScript.split('\n').some(line => line.includes(lang === 'en' ? 'en: {' : "'" + lang + "': {") && line.includes("videoId:'" + id + "'")), lang);
  assert.ok(briefing.includes('https://youtu.be/' + id));
}
assert.ok(briefing.includes('href="https://buy.stripe.com/bJe14pajG0ir8W78nU6oo01"'));
assert.match(briefing, /id="refund"[^>]*href="mailto:liangdongrong@gmail\.com/);
const thanksPath = '/anniversary/thanks/';
const thanks = fs.readFileSync('./public' + thanksPath + 'index.html', 'utf8');
assert.match(thanks, /name="robots" content="noindex/);
assert.ok(!sitemap.includes(thanksPath) && !index.entries.some(entry => entry.url.includes(thanksPath)));
assert.ok(!thanks.includes('anniversary-banner') && !thanks.includes('buy.stripe.com'));
for (const value of ['mailto:liangdongrong@gmail.com', 'tel:+8615900707424', 'NSDG521', '返回官网']) assert.ok(thanks.includes(value));
let bannerCount = 0;
for (const file of fs.readdirSync('./public', { recursive: true })) {
  if (!file.endsWith('.html') || file === '404.html' || [briefingPath, thanksPath].some(p => '/' + file === p + 'index.html')) continue;
  const html = fs.readFileSync('./public/' + file, 'utf8');
  const lang = html.match(/<html lang="([^"]+)"/)[1].toLowerCase();
  const landing = { 'zh-cn': '/anniversary/', 'zh-tw': '/zh-tw/anniversary/', en: '/en/anniversary/' }[lang];
  if ('/' + file === landing + 'index.html') {
    assert.ok(!html.includes('anniversary-banner'), file);
    continue;
  }
  const banners = [...html.matchAll(/<a class="anniversary-banner" href="([^"]+)">([\s\S]*?)<\/a>/g)];
  assert.equal(banners.length, 1, file);
  assert.equal(banners[0][1], landing, file);
  for (const size of ['mobile', 'desktop']) {
    const asset = `/assets/img/anniversary-banner/${lang}-${size}.webp`;
    assert.ok(banners[0][2].includes('"' + asset + '"') && fs.existsSync('./public' + asset), file);
  }
  bannerCount++;
}
console.log(`✓ ${bannerCount} 页横幅及跳转验证通过，三语预约页和付款后的观看页均无横幅`);
