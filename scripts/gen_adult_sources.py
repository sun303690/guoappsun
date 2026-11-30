import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "sources" / "adult-sources.json"
ENGINE = ROOT / "scripts" / "adult_sources" / "engine.js"
OUTPUT = ROOT / "modules"

SLUGS = {
    "91md传媒": "guo91md",
    "91porna": "guo91porna",
    "Jable": "jable",
    "MissAV": "missav",
    "Porn87": "porn87",
    "QinAV": "qinav",
    "supjav": "supjav",
    "xvideos": "xvideos",
    "X短剧": "xduanju",
    "九色": "jiuse",
    "夜社AI": "yeshe",
    "正妹AV": "zhengmei",
    "麻豆": "madou",
    "麻豆视频": "madouvideo",
}

HOST_PATTERN = re.compile(r"https?://([a-zA-Z0-9.-]+)")


def slug_for(name, index):
    base = SLUGS.get(name)
    if base:
        return base
    cleaned = re.sub(r"[^a-z0-9]+", "", name.lower())
    return cleaned or "site%d" % index


def hosts_for(site):
    text = json.dumps(site, ensure_ascii=False)
    found = set()
    for host in HOST_PATTERN.findall(text):
        host = host.lower().strip(".")
        if not host or "." not in host:
            continue
        found.add(host)
        if host.startswith("www."):
            found.add(host[4:])
    allowed = set()
    for host in found:
        if host.startswith("www."):
            continue
        allowed.add(host)
        allowed.add("*." + host)
    allowed.add("*.wsrv.nl")
    allowed.add("wsrv.nl")
    return sorted(allowed)


def main():
    engine = ENGINE.read_text(encoding="utf-8")
    data = json.loads(SOURCE.read_text(encoding="utf-8"))
    OUTPUT.mkdir(exist_ok=True)
    count = 0
    for index, site in enumerate(data["sites"], start=1):
        name = str(site.get("name") or "").strip()
        if not name:
            continue
        slug = slug_for(name, index)
        rule = site.get("rule") or {}
        config = {"id": slug, "name": name, "homepage": site.get("url") or rule.get("主页url") or "", "rule": rule}
        manifest = {
            "id": slug,
            "name": name,
            "version": "1.0.0",
            "description": "自定义站源规则（%s）" % (rule.get("规则名") or name),
            "runtime": "js",
            "api": 1,
            "adult": True,
            "hosts": hosts_for(site),
            "capabilities": ["search"],
            "allowEmptyCatalog": True,
        }
        directory = OUTPUT / slug
        directory.mkdir(parents=True, exist_ok=True)
        (directory / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        body = engine.replace("__CONFIG__", json.dumps(config, ensure_ascii=False))
        (directory / "main.js").write_text(body, encoding="utf-8")
        count += 1
        print("生成", slug, name, len(manifest["hosts"]), "个域名")
    print("共", count, "个模块")


if __name__ == "__main__":
    main()
