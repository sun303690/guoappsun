"use strict";

var CONFIG = {"id": "guo91porna", "name": "91porna", "homepage": "https://91porna.com", "rule": {"主页url": "https://91porna.com", "分类": "最近更新$new_update#当前最热$now_hot#本月最热$now_month_hot#每月最热$month_hot#91原创$original#高清$hd#10分钟以上$ten_minutes#20分钟以上$twenty_minutes#本月收藏$now_month_collect#本月讨论$now_month_comment#收藏最多$max_collect", "分类url": "https://91porna.com/comic/index/video?category={cateId}&page={catePg}", "图片": "data-src=\"&&\"", "封面": "\"poster\":\"&&\"[替换:\\/>>/]||og:image\" content=\"&&\"[替换:expose.eisees.com>>pic.drleao.cn]", "影片名称": "og:title\" content=\"&&\"[替换: A片>>]", "搜索url": "https://91porna.com/comic/index/search?keyword={wd}", "播放数组": "data-video=\"&&\"", "播放标题": "正片", "播放链接": "'https://91porna.com/api/videos/'+&&+'/playback;post;'", "数组": "class=\"video-item\"&&</li>", "标题": "alt=\"&&\"", "简介": "og:description\" content=\"&&\"", "请求头": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "跳转播放链接": "j:data.streams.main", "链接": "href=\"&&\""}};
var RULE = CONFIG.rule || {};
var UA = RULE["请求头"] || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var HOME = RULE["主页url"] || CONFIG.homepage || "";
var PAGE_LIMIT = 200;

function textOf(url) {
  if (!url) return "";
  try {
    var res = host.fetchText({ url: url, referer: HOME, userAgent: UA });
    return (res && res.body) || "";
  } catch (e) {
    host.log("抓取失败 " + url + "：" + e);
    return "";
  }
}

function absolute(ref) {
  if (!ref) return "";
  if (/^https?:\/\//i.test(ref)) return ref;
  if (ref.indexOf("//") === 0) return "https:" + ref;
  try {
    return host.resolveUrl(HOME || CONFIG.homepage, ref);
  } catch (e) {
    return ref;
  }
}

function unescapeRule(value) {
  return String(value).replace(/\\\//g, "/").replace(/\\u0026/g, "&");
}

function tokenized(rule) {
  var replaces = [];
  var cleaned = String(rule || "").replace(/\[替换:([^\]]*)\]/g, function (all, inner) {
    var parts = inner.split(">>");
    var from = unescapeRule(parts[0]);
    var to = unescapeRule(parts.slice(1).join(">>"));
    replaces.push([from, to]);
    return "";
  });
  return { text: cleaned.trim(), replaces: replaces };
}

function applyReplaces(value, replaces) {
  var out = value;
  for (var i = 0; i < replaces.length; i++) {
    out = out.split(replaces[i][0]).join(replaces[i][1]);
  }
  return out;
}

function between(source, start, end) {
  var from = start ? source.indexOf(start) : 0;
  if (from < 0) return "";
  from += start ? start.length : 0;
  var to = end ? source.indexOf(end, from) : source.length;
  if (to < 0) return "";
  return source.slice(from, to);
}

function flatten(node, out) {
  if (!node) return out;
  if (node.tag) out.push(node);
  var kids = (node && node.children) || [];
  for (var i = 0; i < kids.length; i++) flatten(kids[i], out);
  return out;
}

function nodeText(node) {
  if (!node) return "";
  var out = node.text || "";
  var kids = (node && node.children) || [];
  for (var i = 0; i < kids.length; i++) out += nodeText(kids[i]);
  return out;
}

function parseSelector(selector) {
  var steps = selector.trim().split(/\s+/);
  var parsed = [];
  for (var i = 0; i < steps.length; i++) {
    var m = /^([a-zA-Z0-9*]*)((?:\.[\w-]+)*)(?:\[([\w:-]+)\])?$/.exec(steps[i]);
    if (!m) return null;
    parsed.push({
      tag: (m[1] || "*").toLowerCase(),
      classes: m[2] ? m[2].slice(1).split(".") : [],
      attr: m[3] || "",
    });
  }
  return parsed;
}

function matchStep(node, step) {
  if (!node || !node.tag) return false;
  if (step.tag !== "*" && String(node.tag).toLowerCase() !== step.tag) return false;
  var attrs = node.attrs || {};
  if (step.classes.length) {
    var list = String(attrs["class"] || "").split(/\s+/);
    for (var i = 0; i < step.classes.length; i++) {
      if (list.indexOf(step.classes[i]) < 0) return false;
    }
  }
  if (step.attr && attrs[step.attr] === undefined) return false;
  return true;
}

function descend(node, steps, index, out) {
  var kids = (node && node.children) || [];
  for (var i = 0; i < kids.length; i++) {
    var kid = kids[i];
    if (matchStep(kid, steps[index])) {
      if (index === steps.length - 1) out.push(kid);
      else descend(kid, steps, index + 1, out);
    }
    descend(kid, steps, index, out);
  }
  return out;
}

function selectNodes(source, selector) {
  var steps = parseSelector(selector);
  if (!steps) return [];
  var root;
  try {
    root = host.parseHtml(source);
  } catch (e) {
    return [];
  }
  return descend(root, steps, 0, []);
}

function nodeValue(node, step) {
  if (!node) return "";
  if (step && step.attr) return String((node.attrs || {})[step.attr] || "");
  return nodeText(node).replace(/\s+/g, " ").trim();
}

function pickSelector(source, selector) {
  var steps = parseSelector(selector);
  if (!steps) return "";
  var nodes = selectNodes(source, selector);
  if (!nodes.length) return "";
  return nodeValue(nodes[0], steps[steps.length - 1]);
}

function extractOnce(source, rule) {
  var t = tokenized(rule);
  if (!t.text) return "";
  if (t.text.indexOf("p:") === 0) {
    return applyReplaces(pickSelector(source, t.text.slice(2).trim()), t.replaces);
  }
  var parts = t.text.split("&&");
  if (parts.length < 2) return "";
  var value = "";
  if (parts.length === 2) {
    value = between(source, parts[0], parts[1]);
  } else {
    for (var i = 0; i + 1 < parts.length; i += 2) value += between(source, parts[i], parts[i + 1]);
  }
  return applyReplaces(value, t.replaces).trim();
}

function extract(source, rule) {
  if (!rule) return "";
  var options = String(rule).split("||");
  for (var i = 0; i < options.length; i++) {
    var value = extractOnce(source, options[i]);
    if (value) return value;
  }
  return "";
}

function nodeToHtml(node) {
  if (!node) return "";
  if (!node.tag) return node.text || "";
  var attrs = "";
  var map = node.attrs || {};
  for (var key in map) {
    if (Object.prototype.hasOwnProperty.call(map, key)) attrs += " " + key + '="' + map[key] + '"';
  }
  var inner = node.text || "";
  var kids = node.children || [];
  for (var i = 0; i < kids.length; i++) inner += nodeToHtml(kids[i]);
  return "<" + node.tag + attrs + ">" + inner + "</" + node.tag + ">";
}

function collectBlocks(source, rule) {
  if (!rule) return [];
  var t = tokenized(rule);
  if (t.text.indexOf("p:") === 0) {
    var nodes = selectNodes(source, t.text.slice(2).trim());
    var rendered = [];
    for (var n = 0; n < nodes.length; n++) rendered.push(nodeToHtml(nodes[n]));
    return rendered;
  }
  var parts = t.text.split("&&");
  if (parts.length < 2) return [];
  var blocks = [];
  var start = parts[0];
  var end = parts[1];
  var cursor = 0;
  while (blocks.length < 400) {
    var from = source.indexOf(start, cursor);
    if (from < 0) break;
    var body = from + start.length;
    var to = source.indexOf(end, body);
    if (to < 0) break;
    blocks.push(source.slice(from, to + end.length));
    cursor = to + end.length;
  }
  return blocks;
}

function pieceOf(block, rule) {
  return extract(block, rule).trim();
}

function extractAll(source, rule) {
  if (!rule) return [];
  var t = tokenized(rule);
  if (!t.text) return [];
  if (t.text.indexOf("p:") === 0) {
    var selector = t.text.slice(2).trim();
    var steps = parseSelector(selector);
    if (!steps) return [];
    var nodes = selectNodes(source, selector);
    var listed = [];
    for (var n = 0; n < nodes.length; n++) listed.push(applyReplaces(nodeValue(nodes[n], steps[steps.length - 1]), t.replaces).trim());
    return listed;
  }
  var parts = t.text.split("&&");
  if (parts.length < 2) return [];
  var values = [];
  var cursor = 0;
  while (values.length < 300) {
    var from = source.indexOf(parts[0], cursor);
    if (from < 0) break;
    var body = from + parts[0].length;
    var to = source.indexOf(parts[1], body);
    if (to < 0) break;
    values.push(applyReplaces(source.slice(body, to), t.replaces).trim());
    cursor = to + parts[1].length;
  }
  return values;
}

function firstOf(block, candidates) {
  for (var i = 0; i < candidates.length; i++) {
    var value = pieceOf(block, candidates[i]);
    if (value) return value;
  }
  return "";
}

function firstRegex(source, patterns) {
  for (var i = 0; i < patterns.length; i++) {
    var m = patterns[i].exec(source);
    if (m) return m[1] !== undefined ? m[1] : m[0];
  }
  return "";
}

var TITLE_HINTS = [/(?:title|alt)="([^"]{1,120})"/, />([^<>]{2,120})</];
var PIC_HINTS = [/data-src="([^"]+)"/, /data-cover="([^"]+)"/, /data-original="([^"]+)"/, /src="([^"]+\.(?:jpe?g|png|webp)[^"]*)"/, /url\(['"]?([^'")]+)['"]?\)/];
var LINK_HINTS = [/href="([^"]+)"/, /data-video="([^"]+)"/, /href='([^']+)'/];

function cleanText(value) {
  return String(value || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

function categoryList() {
  var raw = RULE["分类"] || "";
  var items = [];
  var entries = String(raw).split("#");
  for (var i = 0; i < entries.length; i++) {
    var entry = entries[i].trim();
    if (!entry) continue;
    var cut = entry.indexOf("$");
    var name = cut < 0 ? entry : entry.slice(0, cut).trim();
    var id = cut < 0 ? entry : entry.slice(cut + 1).trim();
    if (!name) continue;
    items.push({ id: id || name, name: name });
  }
  return items;
}

function dramaFrom(block, category) {
  var title = firstOf(block, [RULE["标题"], RULE["影片名称"]]);
  if (!title) title = cleanText(firstRegex(block, TITLE_HINTS));
  var link = firstOf(block, [RULE["链接"]]);
  if (!link) link = firstRegex(block, LINK_HINTS);
  if (!title || !link) return null;
  var href = absolute(link);
  if (!/^https?:\/\//i.test(href)) return null;
  var pic = firstOf(block, [RULE["图片"], RULE["封面"]]);
  if (!pic) pic = firstRegex(block, PIC_HINTS);
  return {
    id: host.dramaId(href),
    source: host.source,
    sourceId: href,
    title: cleanText(title),
    name: cleanText(title),
    desc: cleanText(firstOf(block, [RULE["简介"]]) || ""),
    intro: cleanText(firstOf(block, [RULE["简介"]]) || ""),
    cover: pic ? absolute(pic) : "",
    category: category || "",
  };
}

function pageOf(url) {
  var html = textOf(url);
  if (!html) return { items: [], hasMore: false, warning: "站点没有返回内容" };
  var blocks = collectBlocks(html, RULE["数组"]);
  var items = [];
  var seen = {};
  for (var i = 0; i < blocks.length; i++) {
    var drama = dramaFrom(blocks[i], "");
    if (!drama || seen[drama.sourceId]) continue;
    seen[drama.sourceId] = true;
    items.push(drama);
  }
  return { items: items, hasMore: items.length > 0, warning: items.length ? "" : "没有解析到剧集，站点规则可能已失效" };
}

function fill(template, values) {
  var out = String(template || "");
  for (var key in values) {
    if (!Object.prototype.hasOwnProperty.call(values, key)) continue;
    out = out.split("{" + key + "}").join(String(values[key]));
  }
  return out;
}

function detailPage(sourceId) {
  var url = absolute(sourceId);
  var html = textOf(url);
  if (!html) throw new Error("没有取到详情页");
  var title = cleanText(firstOf(html, [RULE["影片名称"]]) || firstRegex(html, [/(?:og:title|og:title")[^>]*content="([^"]+)"/, /<title>([^<]+)</]));
  var cover = firstOf(html, [RULE["封面"], RULE["图片"]]);
  if (!cover) cover = firstRegex(html, [/og:image[^>]*content="([^"]+)"/]);
  var intro = cleanText(firstOf(html, [RULE["简介"]]) || firstRegex(html, [/og:description[^>]*content="([^"]+)"/]));
  var blocks = collectBlocks(html, RULE["播放数组"]);
  var chapters = [];
  var titles = [];
  var links = [];
  for (var i = 0; i < blocks.length; i++) {
    var block = blocks[i];
    var blockLinks = extractAll(block, RULE["播放链接"]);
    if (!blockLinks.length) {
      var guessed = firstRegex(block, LINK_HINTS);
      if (guessed) blockLinks = [guessed];
    }
    var blockTitle = cleanText(firstOf(block, [RULE["播放标题"]])) || "正片";
    for (var k = 0; k < blockLinks.length; k++) {
      links.push(blockLinks[k]);
      titles.push(blockLinks.length > 1 ? cleanText(blockTitle + " " + (k + 1)) : blockTitle);
    }
  }
  if (!links.length) {
    var wholeLinks = extractAll(html, RULE["播放链接"]);
    for (var w = 0; w < wholeLinks.length; w++) {
      links.push(wholeLinks[w]);
      titles.push("正片 " + (w + 1));
    }
  }
  for (var j = 0; j < links.length; j++) {
    var pageUrl = absolute(links[j]);
    if (!/^https?:\/\//i.test(pageUrl)) continue;
    var label = titles[j] || "正片";
    if (links.length > 1 && label === (titles[0] || "正片")) label = "第" + (chapters.length + 1) + "集";
    chapters.push({
      id: host.chapterId(url, String(chapters.length + 1)),
      source: host.source,
      title: label,
      currentEpisode: chapters.length + 1,
      pageUrl: pageUrl,
    });
  }
  if (!chapters.length) {
    chapters.push({
      id: host.chapterId(url, "1"),
      source: host.source,
      title: "正片",
      currentEpisode: 1,
      pageUrl: url,
    });
  }
  return {
    drama: {
      id: host.dramaId(url),
      source: host.source,
      sourceId: url,
      title: title || "未命名",
      name: title || "未命名",
      desc: intro,
      intro: intro,
      cover: cover ? absolute(cover) : "",
      totalEpisode: chapters.length,
    },
    chapters: chapters,
  };
}

function pickPlayAddress(html, pageUrl) {
  var direct = firstOf(html, [RULE["跳转播放链接"], RULE["播放链接"]]);
  if (!direct) direct = firstRegex(html, [/https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/, /https?:\/\/[^"'\s]+\.mp4[^"'\s]*/]);
  if (!direct) return "";
  var address = absolute(direct);
  if (/\.(m3u8|mp4)(\?|$)/i.test(address)) return address;
  return "";
}

function resolvePlay(pageUrl, depth) {
  if (!pageUrl || depth > 2) return "";
  var html = textOf(pageUrl);
  if (!html) return "";
  var direct = pickPlayAddress(html, pageUrl);
  if (direct) return direct;
  var next = firstOf(html, [RULE["跳转播放链接"], RULE["播放链接"]]);
  if (!next) return "";
  var address = absolute(next);
  if (/\.(m3u8|mp4)/i.test(address)) return address;
  if (/^https?:/i.test(address) && address !== pageUrl) return resolvePlay(address, depth + 1);
  return "";
}

var exportsObject = {
  validCategory: function (category) {
    if (!category) return true;
    var items = categoryList();
    for (var i = 0; i < items.length; i++) if (items[i].id === category) return true;
    return false;
  },

  categories: function () {
    var items = categoryList();
    if (!items.length) items = [{ id: "", name: "全部" }];
    return { items: items };
  },

  catalogPage: function (page, category) {
    var items = categoryList();
    var current = category || (items.length ? items[0].id : "");
    if (page > PAGE_LIMIT) return { items: [], hasMore: false };
    var url = fill(RULE["分类url"] || RULE["主页url"] || HOME, { cateId: current, catePg: page });
    return pageOf(absolute(url));
  },

  search: function (page, query) {
    if (!query || !String(query).trim()) return { items: [], hasMore: false };
    var url = fill(RULE["搜索url"] || "", { wd: String(query).trim(), catePg: page });
    if (!url) return { items: [], hasMore: false, warning: "该站源不支持搜索" };
    return pageOf(absolute(url));
  },

  detail: function (sourceId) {
    if (!sourceId) throw new Error("剧集地址为空");
    return detailPage(sourceId);
  },

  resolveMedia: function (task) {
    var chapter = (task && task.chapter) || {};
    var pageUrl = absolute(chapter.pageUrl || "");
    var address = resolvePlay(pageUrl, 0);
    if (!address && chapter.videoUrl) address = chapter.videoUrl;
    if (!address) {
      throw new Error("没有解析到播放地址，站点规则可能已失效");
    }
    return { url: address, referer: pageUrl || HOME };
  },
};

module.exports = exportsObject;
