const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { parse } = require("/tmp/node_modules/node-html-parser");

const ROOT = "/root/workspace/guoappsun";

function convert(node) {
  const attrs = {};
  if (node.rawAttributes) {
    for (const [k, v] of Object.entries(node.rawAttributes)) attrs[k] = v;
  }
  const children = [];
  const directText = [];
  for (const child of node.childNodes || []) {
    if (child.nodeType === 3) {
      if (child.rawText) directText.push(child.rawText);
    } else if (child.nodeType === 1) {
      children.push(convert(child));
    }
  }
  const text = directText.join("");
  const result = { tag: (node.rawTagName || "").toLowerCase(), attrs, children };
  if (text.trim()) result.text = text;
  return result;
}

function fixtures(url) {
  if (url.includes("fenlei")) {
    return `<html><body><ul>
      <li><div class="card"><a href="/detail/1.html"><img src="/tu/1.jpg" alt="测试一"></a></div></li>
      <li><div class="card"><a href="/detail/2.html"><img src="/tu/2.jpg" alt="测试二"></a></div></li>
      <li><div class="card"><a href="/detail/3.html"><img src="/tu/3.jpg" alt="测试三"></a></div></li>
    </ul></body></html>`;
  }
  if (url.includes("/detail/")) {
    return `<html><head><title>详情标题</title><meta property="og:image" content="/tu/cover.jpg"><meta name="description" content="简介内容"></head>
      <body><ol class="eps-grid eps-main">
        <li><a href="/bf/1.html" title="第1集">1</a></li>
        <li><a href="/bf/2.html" title="第2集">2</a></li>
      </ol></body></html>`;
  }
  if (url.includes("/bf/")) {
    return `<html><body><video src="https://cdn.example.com/play/1.m3u8"></video></body></html>`;
  }
  if (url.includes("fs1.app")) {
    return `<html><body>
      <div class="video-img-box"><h6 class="title"><a href="/en/abc-123/">Jable 标题</a></h6><div class="img-box"><img data-src="https://img.example.com/a.jpg"></div></div>
      <div class="video-img-box"><h6 class="title"><a href="/en/def-456/">Jable 二号</a></h6><div class="img-box"><img data-src="https://img.example.com/b.jpg"></div></div>
    </body></html>`;
  }
  return null;
}

function buildHost(urlToHtml) {
  const requests = [];
  return {
    host: {
      source: "test",
      dramaId: (id) => "did:" + id,
      chapterId: (id, key) => "cid:" + id + ":" + key,
      fetchText: (req) => {
        requests.push(req.url);
        const html = urlToHtml(req.url);
        if (html === null) throw new Error("离线测试：没有 " + req.url + " 的样本");
        return { body: html, url: req.url };
      },
      parseHtml: (text) => convert(parse(text, { comment: false })),
      resolveUrl: (base, ref) => new URL(ref, base).toString(),
      log: (message) => console.log("   log:", message),
    },
    requests,
  };
}

function load(moduleDir, urlToHtml) {
  const code = fs.readFileSync(path.join(moduleDir, "main.js"), "utf8");
  const module = { exports: {} };
  const { host } = buildHost(urlToHtml);
  const wrapper = new vm.Script("(function(module, exports, host) {" + code + "\n})").runInThisContext();
  wrapper(module, module.exports, host);
  return module.exports;
}

const sample = fixtures;

let failures = 0;
function check(label, condition, detail) {
  if (condition) console.log("  ok  " + label);
  else {
    console.log("  FAIL " + label + (detail ? " :: " + detail : ""));
    failures += 1;
  }
}

console.log("== categories ==");
for (const dir of fs.readdirSync(path.join(ROOT, "modules"))) {
  const full = path.join(ROOT, "modules", dir);
  const api = load(full, () => null);
  const manifest = JSON.parse(fs.readFileSync(path.join(full, "manifest.json"), "utf8"));
  const cats = api.categories();
  check(`${manifest.name} 分类 ${cats.items.length} 个`, cats.items.length > 0);
  check(`${manifest.name} validCategory`, api.validCategory(cats.items[0].id) === true);
}

console.log("== 分隔符规则（X短剧） ==");
{
  const api = load(path.join(ROOT, "modules", "xduanju"), sample);
  const page = api.catalogPage(1, "xiao-yuan");
  check("列表 3 条", page.items.length === 3, JSON.stringify(page).slice(0, 200));
  if (page.items.length) {
    check("标题", page.items[0].title === "测试一", page.items[0].title);
    check("链接绝对化", page.items[0].sourceId === "https://x-duanju.com/detail/1.html", page.items[0].sourceId);
    check("封面替换规则", page.items[0].cover === "https://x-duanju.com/tu/1.jpg", page.items[0].cover);
  }
  const detail = api.detail("https://x-duanju.com/detail/1.html");
  check("分集 2 条", detail.chapters.length === 2, String(detail.chapters.length));
  check("分集标题", detail.chapters[0].title === "第1集", detail.chapters[0].title);
  check("详情标题", detail.drama.title === "详情标题", detail.drama.title);
  const media = api.resolveMedia({ chapter: detail.chapters[0] });
  check("播放地址", media.url === "https://cdn.example.com/play/1.m3u8", media.url);
}

console.log("== 选择器规则（Jable） ==");
{
  const api = load(path.join(ROOT, "modules", "jable"), sample);
  const page = api.catalogPage(1, "latest-updates");
  check("列表 2 条", page.items.length === 2, JSON.stringify(page).slice(0, 300));
  if (page.items.length) {
    check("标题", page.items[0].title === "Jable 标题", page.items[0].title);
    check("链接", page.items[0].sourceId === "https://fs1.app/en/abc-123/", page.items[0].sourceId);
    check("封面", page.items[0].cover === "https://img.example.com/a.jpg", page.items[0].cover);
  }
}

console.log("== 无网络容错 ==");
{
  const api = load(path.join(ROOT, "modules", "missav"), () => null);
  const page = api.catalogPage(1, "");
  check("返回 warning 不崩", page.items.length === 0 && !!page.warning, JSON.stringify(page));
}

console.log(failures === 0 ? "全部通过" : `${failures} 项失败`);
process.exit(failures === 0 ? 0 : 1);
