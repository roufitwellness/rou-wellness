#!/usr/bin/env python3
"""Rou Wellness 部落格產生器：讀 content/ 的文章與 assets/images/ 的照片，輸出可直接上傳的 site/ 資料夾。"""
import html
import json
import os
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).parent
OUT = ROOT / "site"
IMG_DIR = ROOT / "assets" / "images"

# ---------- 這一區是網站設定，要改名字、連結、服務項目都在這裡 ----------
SITE_URL = "https://rou-wellness.roufitwellness.workers.dev"  # 若網址被用走，改這一行再重新產生
SITE_NAME = "Rou Wellness 柔柔老師"
NAME = "柔柔老師"
SLOGAN = "Be as you are, Glow as you heal."
ROLE_LINE = "台中｜具醫療專業背景的皮拉提斯與重訓教練"
HOME_TITLE = "Rou Wellness 柔柔老師｜台中皮拉提斯與重訓教練"
HOME_DESC = "柔柔老師是台中的皮拉提斯與重訓教練，具醫療專業背景。分享重訓與皮拉提斯的動作要點，以及營養、代謝健康與復健相關知識。"
IG = "https://www.instagram.com/rou_wellness/"
FB = "https://www.facebook.com/share/1CLFqLeUiY/?mibextid=wwXIfr"
LINE = ""  # LINE 官方帳號加入好友網址（https://lin.ee/RPa9rku），填上按鈕就會出現；圖文選單設定好再填
HERO_IMAGE = "hero.jpg"  # 放在 assets/images/ 裡，沒有這張就顯示柔和的粉色拱形
NOTICE = "目前時間比較有限，2027 年 3 月前暫不接新學員。有任何問題，還是歡迎傳訊息給我，我會回覆你。"

SERVICES = [
    {"name": "客製一對一器械式皮拉提斯", "desc": "依你的身體狀況與目標，一對一設計與調整動作。", "image": "service-1.png"},
    {"name": "一對二器械式皮拉提斯", "desc": "和朋友一起報名的兩人課，一起練習、互相督促。", "image": "service-2.png"},
    {"name": "線上墊上皮拉提斯", "desc": "視訊一對一或一對二，在家就能跟著練習。", "image": "service-4.jpg", "pos": "62% 50%"},  # pos：圖片在框裡要往哪邊對齊（讓筆電露出來）
    {"name": "淋巴引流", "desc": "一種輕柔的手技，幫助身體放鬆。", "image": "service-3.png"},
]
DISCLAIMER = "本站內容為一般運動與健康促進資訊，不能取代醫療專業的評估與建議。"
# 文章分類（對應粉專的五大知識系列與配色）。文章檔的 category 要寫跟 name 一樣的名稱。
CATEGORIES = [
    {"slug": "concepts", "name": "運動觀念", "desc": "重訓與皮拉提斯的基本觀念、怎麼開始，以及練習時常見的疑問。", "color": "#7A6A4F", "bg": "#F3ECDD"},
    {"slug": "strength", "name": "重訓動作要點", "desc": "重量訓練的動作重點、常見代償與安全注意事項。", "color": "#2F6F5E", "bg": "#EEF2EE"},
    {"slug": "pilates", "name": "皮拉提斯動作要點", "desc": "皮拉提斯的動作控制、呼吸，以及骨盆與脊椎的排列。", "color": "#4F7396", "bg": "#EDF1F5"},
    {"slug": "metabolic", "name": "代謝健康", "desc": "血糖、胰島素、能量代謝、睡眠與壓力的相關知識。", "color": "#9B4022", "bg": "#F0DFC8"},
    {"slug": "nutrition", "name": "營養學", "desc": "巨量與微量營養素、食物來源與日常飲食的營養知識。", "color": "#8E4B58", "bg": "#F8E5E9"},
    {"slug": "rehab", "name": "復健相關知識", "desc": "關節力學、動作控制與身體功能的相關知識。", "color": "#514B35", "bg": "#FAF7E9"},
    {"slug": "care", "name": "身體照顧", "desc": "淋巴引流與日常身體照顧的相關知識。", "color": "#6B5B53", "bg": "#F5F0E8"},
]
# 連載系列。文章檔用 series 與 episode 兩個欄位指定。
SERIES = [
    {"slug": "lower-body-squat", "name": "下肢蹲系列", "desc": "一集一個蹲類動作，整理動作重點與注意事項。"},
    {"slug": "pilates-breathing", "name": "皮拉提斯呼吸系列", "desc": "皮拉提斯呼吸的觀念與在家練習方法。"},
    {"slug": "hip-hinge", "name": "髖鉸鏈系列", "desc": "從髖鉸鏈的觀念開始，一集一個動作，練臀部和大腿後側。"},
]
# ----------------------------------------------------------------------


def v(name):
    """網站用的 CSS／JS 網址加上版本號：檔案一改，瀏覽器就會重新下載，不會卡在舊版。"""
    import hashlib
    return f"/{name}?v=" + hashlib.sha1((ROOT / "assets" / name).read_bytes()).hexdigest()[:8]


def esc(s):
    return html.escape(s, quote=True)


def has_img(name):
    return bool(name) and (IMG_DIR / name).exists()


def img(name, alt, eager=False):
    return f'<img src="/images/{esc(name)}" alt="{esc(alt)}" decoding="async"' + ("" if eager else ' loading="lazy"') + ">"


def site_link(m):
    """站內連結；連到還沒發布（排程中）的文章時，先只顯示文字，等那篇發布後才變成連結。"""
    text, href = m.group(1), m.group(2)
    slug = re.match(r"/posts/([^/]+)/", href)
    if slug and LIVE is not None and slug.group(1) not in LIVE:
        return text
    return f'<a href="{href}">{text}</a>'


def inline(text):
    t = esc(text)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"\[([^\]]+)\]\((https?://[^)\s]+)\)", r'<a href="\2" rel="noopener" target="_blank">\1</a>', t)
    t = re.sub(r"\[([^\]]+)\]\((/[^)\s]*)\)", site_link, t)  # 站內連結，同一個分頁打開
    return t


MISSING_FIGS = set()
LIVE = None  # 這次產生的網站裡已經發布的文章（slug）


def md_to_html(body):
    out, para, items, kind = [], [], [], None

    def flush_para():
        if para:
            out.append("<p>" + inline(" ".join(para)) + "</p>")
            para.clear()

    def flush_list():
        nonlocal kind
        if items:
            tag = "ul" if kind == "ul" else "ol"
            out.append(f"<{tag}>" + "".join(f"<li>{inline(i)}</li>" for i in items) + f"</{tag}>")
            items.clear()
        kind = None

    for line in body.splitlines():
        s = line.strip()
        if not s:
            flush_para(); flush_list(); continue
        fig = re.match(r"!\[(.*?)\]\(([^)\s]+)\)$", s)
        if fig:
            # 文章內圖片：![圖說](檔名.jpg)，檔案放 assets/images/。還沒有這張圖就先不顯示
            flush_para(); flush_list()
            if has_img(fig.group(2)):
                cap = f"<figcaption>{inline(fig.group(1))}</figcaption>" if fig.group(1) else ""
                out.append(f'<figure>{img(fig.group(2), plain(fig.group(1)))}{cap}</figure>')
            else:
                MISSING_FIGS.add(fig.group(2))
        elif s.startswith("### "):
            flush_para(); flush_list(); out.append(f"<h3>{inline(s[4:])}</h3>")
        elif s.startswith("## "):
            flush_para(); flush_list(); out.append(f"<h2>{inline(s[3:])}</h2>")
        elif s.startswith("- "):
            flush_para()
            if kind != "ul": flush_list(); kind = "ul"
            items.append(s[2:])
        elif re.match(r"\d+\.\s", s):
            flush_para()
            if kind != "ol": flush_list(); kind = "ol"
            items.append(re.sub(r"^\d+\.\s", "", s))
        else:
            flush_list(); para.append(s)
    flush_para(); flush_list()
    return "\n".join(out)


def load(path):
    raw = path.read_text(encoding="utf8")
    head, body = raw.split("\n---\n", 1)
    meta = {}
    for line in head.splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            meta[k.strip()] = v.strip()
    meta["body"] = body.strip()
    return meta


def zh_date(d):
    y, m, dd = d.split("-")
    return f"{int(y)}年{int(m)}月{int(dd)}日"


def cat_by_name(name):
    for c in CATEGORIES:
        if c["name"] == name:
            return c
    return None


def cat_style(c):
    return f'--c:{c["color"]};--b:{c["bg"]}' if c else ""


def chip(c, link=True):
    if not c:
        return ""
    if link:
        return f'<a class="chip" href="/category/{c["slug"]}/" style="{cat_style(c)}">{esc(c["name"])}</a>'
    return f'<span class="chip" style="{cat_style(c)}">{esc(c["name"])}</span>'


ICON_IG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r="1" fill="currentColor" stroke="none"/></svg>'
ICON_FB = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.6 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.5-1.5h1.6V4.3c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H8v3h2.6V21z"/></svg>'
ICON_LINE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3.5c-5 0-9 3.2-9 7.2 0 3.5 3.1 6.4 7.3 7 .3.1.7.3.8.6l.1 1c0 .3-.2 1 .9.6 1.1-.5 5.8-3.4 7.9-5.9 1.3-1.5 2-3 2-4.3 0-4-4-7.2-9-7.2z"/></svg>'


def social():
    links = [(IG, "Instagram", "IG", ICON_IG), (FB, "Facebook", "FB", ICON_FB), (LINE, "LINE 官方帳號", "LINE", ICON_LINE)]
    items = "".join(
        f'<a href="{esc(u)}" rel="noopener" target="_blank" aria-label="{esc(label)}">{icon}<span>{short}</span></a>'
        for u, label, short, icon in links if u
    )
    return f'<aside class="social" aria-label="社群連結">{items}</aside>'


def closing():
    btns = "".join(
        f'<a class="btn" href="{esc(u)}" rel="noopener" target="_blank">{label}</a>'
        for u, label in [(IG, "Instagram"), (FB, "Facebook"), (LINE, "LINE 官方帳號")] if u
    )
    return (
        '<section class="closing"><div class="closing-in">'
        f'<p class="slogan">{esc(SLOGAN)}</p>'
        '<h2>想了解適合你的課程？</h2>'
        '<p>Instagram 有不一樣的內容，歡迎追蹤。</p>'
        f'<div class="closing-btns">{btns}</div>'
        '<nav class="closing-nav" aria-label="網站連結"><a href="/posts/">文章</a><a href="/#services">服務</a><a href="/faq/">常見問題</a><a href="/about/">關於</a><a href="/feedback/">學員回饋</a></nav>'
        '</div></section>'
    )


def crumbs(*items):
    """麵包屑結構化資料：讓 Google 搜尋結果顯示「首頁 › 文章 › 標題」這樣的路徑。items 是 (名稱, 路徑)。"""
    trail = [(SITE_NAME, "/")] + list(items)
    return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": SITE_URL + u} for i, (n, u) in enumerate(trail)]}


def page(title, desc, path, main, kind="website", ld=None, full_title=None, noindex=False, image=None):
    url = SITE_URL + path
    t = full_title or f"{title}｜{SITE_NAME}"
    # 分享到 LINE、FB 時顯示的圖片：有指定就用指定的，沒有就用首頁大圖
    share = image if has_img(image) else (HERO_IMAGE if has_img(HERO_IMAGE) else None)
    og_img = (f'<meta property="og:image" content="{SITE_URL}/images/{esc(share)}">\n'
              f'<meta property="og:image:alt" content="{esc(title)}">\n'
              f'<meta name="twitter:image" content="{SITE_URL}/images/{esc(share)}">') if share else ""
    lds = ld if isinstance(ld, list) else ([ld] if ld else [])
    ld_tag = "".join('<script type="application/ld+json">' + json.dumps(x, ensure_ascii=False).replace("</", "<\\/") + "</script>" for x in lds)
    return f"""<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{esc(t)}</title>
<meta name="description" content="{esc(desc)}">
{'<meta name="robots" content="noindex,nofollow">' if noindex else ""}
<link rel="canonical" href="{url}">
<meta property="og:type" content="{kind}">
<meta property="og:site_name" content="{esc(SITE_NAME)}">
<meta property="og:title" content="{esc(t)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:locale" content="zh_TW">
{og_img}
<meta name="twitter:card" content="{"summary_large_image" if share else "summary"}">
<meta name="twitter:title" content="{esc(t)}">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="theme-color" content="#FBF4F2">
<meta name="google-site-verification" content="rgBamp5bB5_OIsSn6_DsuY9uL47e_mf1MT2KMcageq4" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@1,500&family=Noto+Sans+TC:wght@300;400;500&family=Noto+Serif+TC:wght@500;600&display=swap">
<link rel="stylesheet" href="{v("style.css")}">
{ld_tag}
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="brand" href="/">Rou Wellness</a>
  <nav aria-label="主選單"><a href="/posts/">文章</a><a href="/#services">服務</a><a href="/faq/">常見問題</a><a href="/about/">關於</a></nav>
</header>
<main>
{main}
</main>
{closing()}
<footer class="site-footer">
  <p>{esc(DISCLAIMER)}</p>
  <p>Copyright © 2026 rou_wellness</p>
</footer>
</div>
{social()}
</body>
</html>
"""


def card(p):
    c = cat_by_name(p.get("category"))
    thumb = img(p["image"], p["title"]) if has_img(p.get("image")) else f'<span class="thumb-ph">{esc(p.get("category", ""))}</span>'
    ser = f'<span class="ser">{esc(p["series"])} EP{esc(p["episode"])}</span>' if p.get("series") and p.get("episode") else ""
    return (
        f'<a class="card" href="/posts/{p["slug"]}/" data-slug="{esc(p["slug"])}"><div class="thumb" style="{cat_style(c)}">{thumb}</div>'
        f'<div class="tags">{chip(c, link=False)}{ser}</div>'
        f'<div class="meta">{zh_date(p["date"])}</div><h3>{esc(p["title"])}</h3>'
        f'<p>{esc(p["description"])}</p><span class="more">閱讀全文 →</span></a>'
    )


def write(rel, content):
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content, encoding="utf8")


def copy_images():
    if not IMG_DIR.exists():
        return
    dest = OUT / "images"
    dest.mkdir(exist_ok=True)
    try:
        from PIL import Image  # 有安裝就順便縮小照片，網站才會快
    except Exception:
        Image = None
    for f in sorted(IMG_DIR.iterdir()):
        if not f.is_file():
            continue
        if Image and f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"):
            try:
                im = Image.open(f)
                im.thumbnail((1600, 1600))
                if f.suffix.lower() in (".jpg", ".jpeg"):
                    im.convert("RGB").save(dest / f.name, quality=82, optimize=True)
                else:
                    im.save(dest / f.name, optimize=True)
                continue
            except Exception:
                pass
        shutil.copy(f, dest / f.name)


HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.1 4.5c2 0 3.6 1.1 4.9 2.9 1.3-1.8 2.9-2.9 4.9-2.9 3.5 0 5.7 3.5 4.4 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/></svg>'


def engage(p):
    """文章最下面的按讚、分享和留言區（動作在 assets/post.js，資料存在 worker 的資料庫）。"""
    from urllib.parse import quote
    url = f'{SITE_URL}/posts/{p["slug"]}/'
    u = quote(url, safe="")
    return f"""<div class="engage" data-post="{esc(p["slug"])}" data-title="{esc(p["title"])}">
  <button type="button" class="eng-btn like" aria-pressed="false" aria-label="喜歡這篇文章">{HEART}<span>喜歡</span><span class="like-n"></span></button>
  <div class="share-group"><span class="lbl">分享</span>
    <button type="button" class="eng-btn share-native" hidden>分享給朋友</button>
    <a class="eng-btn share-line" href="https://social-plugins.line.me/lineit/share?url={u}" target="_blank" rel="noopener">LINE</a>
    <a class="eng-btn share-fb" href="https://www.facebook.com/sharer/sharer.php?u={u}" target="_blank" rel="noopener">Facebook</a>
    <button type="button" class="eng-btn share-copy">複製連結</button>
  </div>
</div>
<section id="comments" class="comments" aria-labelledby="cm-title">
  <h2 id="cm-title">留言 <span class="cm-n"></span></h2>
  <ol class="cm-list"></ol>
  <p class="cm-empty">還沒有留言，歡迎留下第一則。</p>
  <form id="cm-form" class="fb-form" novalidate>
    <label>暱稱<span>（不填會顯示「訪客」）</span><input name="name" maxlength="20" autocomplete="nickname"></label>
    <label>留言<textarea name="message" rows="4" maxlength="500" required></textarea></label>
    <input name="hp" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div id="cm-ts"></div>
    <p class="fb-note">留言會直接公開顯示。請不要留下電話、病歷等個人資料；個別的身體狀況，歡迎私訊詢問。</p>
    <button type="submit" class="btn">送出留言</button><p id="cm-msg" class="fb-err" role="status"></p>
  </form>
</section>
<script src="{v("post.js")}" defer></script>"""


def faq_groups(body):
    """content/faq.md：「## 分類」底下放「### 問題」，問題下面的段落就是回答。"""
    groups = []
    for line in body.splitlines():
        s = line.strip()
        if s.startswith("## "):
            groups.append({"name": s[3:], "items": []})
        elif s.startswith("### "):
            groups[-1]["items"].append({"q": s[4:], "a": []})
        elif groups and groups[-1]["items"]:
            groups[-1]["items"][-1]["a"].append(line)
    for g in groups:
        for it in g["items"]:
            it["a"] = "\n".join(it["a"]).strip()
    return groups


def plain(md):
    """把回答裡的 Markdown 變成純文字，給搜尋引擎的結構化資料用。"""
    t = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", md)
    return re.sub(r"\s*\n\s*", " ", t.replace("**", "")).strip()


def search_text(p):
    """搜尋用的全文：標題、說明、分類、系列和內文（去掉 Markdown 符號），一律小寫。"""
    body = re.sub(r"^!\[(.*?)\]\([^)]*\)$", r"\1", p["body"], flags=re.M)
    body = re.sub(r"^#+\s*|^[-*]\s+|^\d+\.\s+", "", body, flags=re.M)
    body = re.sub(r"https?://\S+", " ", plain(body))
    return " ".join([p["title"], p["description"], p.get("category", ""), p.get("series", ""), body]).lower()


STOP_BIGRAMS = set("什麼 怎麼 一個 可以 我們 你的 自己 這篇 這個 如果 時候 還是 就是 比較 常見 為什麼 不是 不要 一下 知道 需要 整理 文章".split())


def bigrams(text):
    """中文兩字詞組，用來判斷兩篇文章主題像不像。"""
    out = set()
    for run in re.findall(r"[\u4e00-\u9fff]+", text):
        out.update(run[i:i + 2] for i in range(len(run) - 1))
    return out - STOP_BIGRAMS


def related_posts(p, posts, n=3):
    """相關文章：同系列最優先，再來是同分類和標題、說明裡共同的詞，分數一樣時新的文章在前。
    文章檔也可以手動指定：related: slug1, slug2"""
    manual = [x.strip() for x in p.get("related", "").split(",") if x.strip()]
    by_slug = {o["slug"]: o for o in posts}
    picked = [by_slug[x] for x in manual if x in by_slug and x != p["slug"]]
    mine = bigrams(p["title"] + p["description"])
    scored = []
    for o in posts:
        if o["slug"] == p["slug"] or o in picked:
            continue
        score = 0
        if p.get("series") and o.get("series") == p.get("series"):
            score += 6
        if o.get("category") == p.get("category"):
            score += 3
        score += min(4, len(mine & bigrams(o["title"] + o["description"])))
        scored.append((score, o["date"], o))
    scored.sort(key=lambda x: (x[0], x[1]), reverse=True)
    return (picked + [o for _, _, o in scored])[:n]


def search_form(value_attr=""):
    return ('<form class="search" role="search" action="/posts/" method="get">'
            '<input type="search" name="q" id="post-search" placeholder="搜尋文章，例如：膝蓋、呼吸、蛋白質" aria-label="搜尋文章" autocomplete="off" enterkeyhint="search">'
            '<button type="submit" class="btn">搜尋</button></form>')


def build_site(as_of, out, images=True):
    """產生「as_of 這一天」看到的網站：日期在 as_of 之後的文章還不會出現。"""
    global OUT, LIVE
    OUT = out
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    shutil.copy(ROOT / "assets" / "style.css", OUT / "style.css")
    shutil.copy(ROOT / "assets" / "favicon.svg", OUT / "favicon.svg")
    shutil.copy(ROOT / "assets" / "feedback.js", OUT / "feedback.js")
    shutil.copy(ROOT / "assets" / "booking.js", OUT / "booking.js")
    shutil.copy(ROOT / "assets" / "post.js", OUT / "post.js")
    shutil.copy(ROOT / "assets" / "search.js", OUT / "search.js")
    if images:
        copy_images()

    # 文章檔加一行「draft: true」就是草稿：不會出現在網站上，拿掉那一行才會發布
    posts = [p for p in (load(f) for f in sorted((ROOT / "content" / "posts").glob("*.md"))) if p.get("draft") != "true" and p["date"] <= as_of]
    LIVE = {p["slug"] for p in posts}
    posts.sort(key=lambda p: p["date"], reverse=True)
    about = load(ROOT / "content" / "about.md")

    # 只顯示已經有文章的分類，空的分類不會出現
    used = [c for c in CATEGORIES if any(p.get("category") == c["name"] for p in posts)]

    def filter_bar(active=None):
        links = [f'<a class="fchip{" on" if active is None else ""}" href="/posts/">全部</a>']
        for c in used:
            on = " on" if active == c["slug"] else ""
            links.append(f'<a class="fchip{on}" href="/category/{c["slug"]}/" style="{cat_style(c)}">{esc(c["name"])}</a>')
        return '<nav class="filters" aria-label="文章分類">' + "".join(links) + "</nav>"

    # 首頁
    hero_media = img(HERO_IMAGE, NAME, eager=True) if has_img(HERO_IMAGE) else ""
    svcs = "".join(
        f'<div class="svc"><div class="svc-img"{f' style="--pos:{s["pos"]}"' if s.get("pos") else ""}>{img(s["image"], s["name"]) if has_img(s.get("image")) else ""}</div>'
        f'<h3>{esc(s["name"])}</h3><p>{esc(s["desc"])}</p></div>'
        for s in SERVICES
    )
    home = f"""<section class="hero">
  <div class="hero-text">
    <h1>{NAME}</h1>
    <p class="slogan">{esc(SLOGAN)}</p>
    <p class="role">{esc(ROLE_LINE)}</p>
    <a class="btn" href="/posts/">看最新文章</a>
  </div>
  <div class="arch">{hero_media}</div>
</section>
<p class="notice">{esc(NOTICE)}</p>
<section class="sec">
  <h2>最新文章</h2><div class="sub">LATEST</div>
  {filter_bar()}
  <div class="cards">{"".join(card(p) for p in posts[:4])}</div>
  <p class="all"><a href="/posts/">看全部文章 →</a></p>
  {search_form()}
</section>
<section class="sec" id="services">
  <h2>服務項目</h2><div class="sub">SERVICES</div>
  <div class="svcs">{svcs}</div>
</section>
<section class="sec fb" data-feedback hidden>
  <h2>學員回饋</h2><div class="sub">FEEDBACK</div>
  <div class="fb-list"></div>
  <p class="all"><a href="/feedback/">我也想留下回饋 →</a></p>
</section>
<script src="{v("feedback.js")}" defer></script>"""
    person = {"@context": "https://schema.org", "@type": "Person", "@id": SITE_URL + "/#person", "name": NAME,
              "alternateName": "Rou Wellness", "url": SITE_URL + "/", "description": HOME_DESC,
              "jobTitle": "皮拉提斯與重訓教練",
              "image": SITE_URL + "/images/" + (about.get("image") or HERO_IMAGE),
              "address": {"@type": "PostalAddress", "addressLocality": "台中市", "addressCountry": "TW"},
              "areaServed": {"@type": "City", "name": "台中市"},
              "knowsAbout": ["器械式皮拉提斯", "重量訓練", "淋巴引流", "職能治療", "營養", "代謝健康"],
              "makesOffer": [{"@type": "Offer", "itemOffered": {"@type": "Service", "name": s["name"], "description": s["desc"],
                              "areaServed": "台灣" if "線上" in s["name"] else "台中市"}} for s in SERVICES],
              "sameAs": [u for u in (IG, FB, LINE) if u]}
    website = {"@context": "https://schema.org", "@type": "WebSite", "name": SITE_NAME, "url": SITE_URL + "/",
               "inLanguage": "zh-Hant-TW", "publisher": {"@id": SITE_URL + "/#person"}}
    write("index.html", page(SITE_NAME, HOME_DESC, "/", home, ld=[person, website], full_title=HOME_TITLE))

    # 文章列表
    series_links = "".join(f'<a href="/series/{s["slug"]}/">{esc(s["name"])}</a>' for s in SERIES if any(p.get("series") == s["name"] for p in posts))
    series_line = f'<p class="series-line"><span>系列文章：</span>{series_links}</p>' if series_links else ""
    write("posts/index.html", page("全部文章", "重訓、皮拉提斯、營養、代謝健康與復健相關知識，所有文章列表。", "/posts/",
          f'<section class="sec first"><h1 class="page-title">全部文章</h1>{search_form()}<p id="search-msg" class="lead search-msg" role="status" hidden></p>{filter_bar()}{series_line}<div class="cards" id="post-cards">{"".join(card(p) for p in posts)}</div></section><script src="{v("search.js")}" defer></script>',
          ld=crumbs(("全部文章", "/posts/"))))

    # 分類頁
    for c in used:
        ps = [p for p in posts if p.get("category") == c["name"]]
        write(f'category/{c["slug"]}/index.html', page(c["name"], c["desc"], f'/category/{c["slug"]}/',
              f'<section class="sec first"><h1 class="page-title">{esc(c["name"])}</h1><p class="lead">{esc(c["desc"])}</p>{filter_bar(c["slug"])}<div class="cards">{"".join(card(p) for p in ps)}</div></section>',
              ld=crumbs(("全部文章", "/posts/"), (c["name"], f'/category/{c["slug"]}/')), image=ps[0].get("image")))

    # 系列頁
    used_series = []
    for s in SERIES:
        ps = sorted([p for p in posts if p.get("series") == s["name"]], key=lambda p: int(p.get("episode") or 0))
        if ps:
            used_series.append(s)
            write(f'series/{s["slug"]}/index.html', page(s["name"], s["desc"], f'/series/{s["slug"]}/',
                  f'<section class="sec first"><h1 class="page-title">{esc(s["name"])}</h1><p class="lead">{esc(s["desc"])}</p><div class="cards">{"".join(card(p) for p in ps)}</div></section>',
                  ld=crumbs(("全部文章", "/posts/"), (s["name"], f'/series/{s["slug"]}/')), image=ps[0].get("image")))

    # 文章清單（給 worker 確認留言和按讚的文章存在，也用在留言管理頁顯示標題）
    write("posts.json", json.dumps({p["slug"]: p["title"] for p in posts}, ensure_ascii=False))
    # 文章搜尋用的全文索引（全部文章頁的搜尋框會讀）
    write("search-index.json", json.dumps({p["slug"]: search_text(p) for p in posts}, ensure_ascii=False))

    # 單篇文章
    for p in posts:
        others = related_posts(p, posts)
        more = f'<section class="sec"><h2>你可能也會想看</h2><div class="cards">{"".join(card(o) for o in others)}</div></section>' if others else ""
        cover = f'<div class="cover">{img(p["image"], p["title"], eager=True)}</div>' if has_img(p.get("image")) else ""
        c = cat_by_name(p.get("category"))
        ser = next((s for s in SERIES if s["name"] == p.get("series")), None)
        ser_html = f'<a class="ser" href="/series/{ser["slug"]}/">{esc(ser["name"])} EP{esc(p.get("episode", ""))}</a>' if ser else ""
        # 系列文章：列出這個系列的每一集，加上上一集／下一集
        series_box = ""
        if ser:
            eps = sorted([o for o in posts if o.get("series") == ser["name"]], key=lambda o: int(o.get("episode") or 0))
            if len(eps) > 1:
                i = next(k for k, o in enumerate(eps) if o["slug"] == p["slug"])
                items = "".join(
                    f'<li class="on"><span>EP{esc(o.get("episode", ""))}</span><div>{esc(o["title"])}<small>（這一篇）</small></div></li>' if o["slug"] == p["slug"]
                    else f'<li><span>EP{esc(o.get("episode", ""))}</span><div><a href="/posts/{o["slug"]}/">{esc(o["title"])}</a></div></li>' for o in eps)
                prev_a = f'<a href="/posts/{eps[i - 1]["slug"]}/">← 上一集</a>' if i > 0 else "<span></span>"
                next_a = f'<a href="/posts/{eps[i + 1]["slug"]}/">下一集 →</a>' if i < len(eps) - 1 else "<span></span>"
                series_box = (f'<aside class="series-box" aria-label="{esc(ser["name"])}"><p class="series-head"><a href="/series/{ser["slug"]}/">{esc(ser["name"])}</a>'
                              f'<span>共 {len(eps)} 集</span></p><ol>{items}</ol><div class="series-nav">{prev_a}{next_a}</div></aside>')
        main_html = f"""<article class="post">
  <p class="crumb"><a href="/posts/">← 全部文章</a></p>
  <div class="tags">{chip(c)}{ser_html}</div>
  <h1 class="page-title">{esc(p["title"])}</h1>
  <p class="meta">{zh_date(p["date"])}・{NAME}</p>
  {cover}
  <div class="prose">
{md_to_html(p["body"])}
  </div>
{series_box}
{engage(p)}
</article>
{more}"""
        # 文章有大幅修改時，可以在文章檔加一行「updated: 2026-12-01」，搜尋引擎會知道內容更新過
        art = {"@context": "https://schema.org", "@type": "Article", "headline": p["title"], "description": p["description"],
               "datePublished": p["date"], "dateModified": p.get("updated") or p["date"], "inLanguage": "zh-Hant-TW",
               "author": {"@type": "Person", "@id": SITE_URL + "/#person", "name": NAME, "url": SITE_URL + "/about/"},
               "publisher": {"@type": "Person", "@id": SITE_URL + "/#person", "name": NAME},
               "mainEntityOfPage": f'{SITE_URL}/posts/{p["slug"]}/'}
        if has_img(p.get("image")):
            art["image"] = f'{SITE_URL}/images/{p["image"]}'
        if c:
            art["articleSection"] = c["name"]
        trail = [("全部文章", "/posts/")] + ([(c["name"], f'/category/{c["slug"]}/')] if c else []) + [(p["title"], f'/posts/{p["slug"]}/')]
        write(f'posts/{p["slug"]}/index.html', page(p["title"], p["description"], f'/posts/{p["slug"]}/', main_html, kind="article",
              ld=[art, crumbs(*trail)], image=p.get("image")))

    # 關於
    cover = f'<div class="cover">{img(about["image"], about["title"], eager=True)}</div>' if has_img(about.get("image")) else ""
    write("about/index.html", page(about["title"], about["description"], "/about/",
          f'<article class="post"><h1 class="page-title">{esc(about["title"])}</h1>{cover}<div class="prose">{md_to_html(about["body"])}</div></article>',
          ld=[{"@context": "https://schema.org", "@type": "ProfilePage", "mainEntity": {"@id": SITE_URL + "/#person"}},
              crumbs((about["title"], "/about/"))], image=about.get("image")))

    # 常見問題：內容在 content/faq.md。每一題都會變成可以點開的問答，並告訴 Google 這是 FAQ。
    faq = load(ROOT / "content" / "faq.md")
    groups = faq_groups(faq["body"])
    faq_html = "".join(
        f'<section class="faq-group"><h2>{esc(g["name"])}</h2>' + "".join(
            f'<details class="faq-item"><summary>{esc(it["q"])}</summary><div class="faq-a">{md_to_html(it["a"])}</div></details>'
            for it in g["items"]) + "</section>"
        for g in groups)
    faq_ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": it["q"], "acceptedAnswer": {"@type": "Answer", "text": plain(it["a"])}}
        for g in groups for it in g["items"]]}
    write("faq/index.html", page(faq["title"], faq["description"], "/faq/",
          f'<article class="post"><h1 class="page-title">{esc(faq["title"])}</h1>'
          '<p class="lead">課程、預約、請假與上課安全的常見問題。沒有找到你想問的，歡迎直接傳訊息給我。</p>'
          f'<div class="faq">{faq_html}</div></article>',
          ld=[faq_ld, crumbs((faq["title"], "/faq/"))]))

    # 學員回饋
    fb_main = ('<article class="post"><h1 class="page-title">學員回饋</h1>'
        '<p class="lead">如果你上過我的課，很歡迎留下幾句話。</p>'
        '<div class="fb" data-feedback hidden><div class="fb-list"></div></div>'
        '<form id="fb-form" class="fb-form" novalidate>'
        '<label>稱呼<span>（例如 L 同學，不填會顯示「學員」）</span><input name="name" maxlength="20" autocomplete="off"></label>'
        '<label>想對老師說的話<textarea name="message" rows="6" maxlength="600" required></textarea></label>'
        '<input name="hp" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">'
        '<p class="fb-note">送出即表示你同意將這段文字公開顯示在這個網站上。</p>'
        '<button type="submit" class="btn">送出回饋</button><p id="fb-msg" class="fb-err" role="alert"></p></form>'
        '<p id="fb-thanks" class="lead" hidden>謝謝你的回饋！</p>'
        f'<script src="{v("feedback.js")}" defer></script></article>')
    write("feedback/index.html", page("學員回饋", "上過柔柔老師課程的學員，歡迎在這裡留下回饋。", "/feedback/", fb_main))

    # 預約條款：內容在 content/booking-terms.md，改那個檔案就好。版本號用內容算出來，預約時會記錄學員同意的是哪一版。
    import hashlib
    terms = load(ROOT / "content" / "booking-terms.md")
    terms_html = md_to_html(terms["body"])
    terms_ver = hashlib.sha1(terms["body"].encode("utf8")).hexdigest()[:10]
    write("booking/terms/index.html", page(terms["title"], terms["description"], "/booking/terms/",
          f'<article class="post"><p class="crumb"><a href="/faq/">← 常見問題</a></p><h1 class="page-title">{esc(terms["title"])}</h1><div class="prose">{terms_html}</div></article>', noindex=True))

    # 學員預約：老師在 /admin/booking 開時段，學員登入（Google 或 Email 連結）後選時段，預約後寄確認信。
    # 這頁不放在選單、不給搜尋引擎收錄，網址由老師自己傳給學員。
    bk_main = ('<article class="post"><h1 class="page-title">學員預約</h1>'
        '<div id="bk-main">'
        '<section id="bk-login" class="bk-box bk-card" hidden><h2>登入後預約</h2>'
        '<p class="lead">第一次使用也是直接登入就好，不用另外註冊。</p>'
        '<p id="bk-login-msg" class="fb-err" role="alert"></p>'
        '<a id="bk-google" class="btn bk-google" href="/auth/google" hidden>'
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>'
        '用 Google 登入</a>'
        '<p id="bk-or" class="bk-or" hidden><span>或用 Email 收登入連結</span></p>'
        '<form id="bk-email-form" class="bk-form bk-plain" novalidate hidden>'
        '<label>Email<input name="email" type="email" maxlength="100" autocomplete="email" inputmode="email" required></label>'
        '<div id="bk-ts"></div>'
        '<button type="submit" class="btn ghost">寄登入連結給我</button></form>'
        '<div id="bk-sent" hidden role="status"><p>登入連結已經寄到 <b id="bk-sent-to"></b>，15 分鐘內有效。請到信箱點連結登入，沒收到的話看一下垃圾郵件匣。</p>'
        '<button type="button" id="bk-sent-again" class="linkish">換一個 Email 或重寄</button></div>'
        '</section>'
        '<section id="bk-account" class="bk-box" hidden>'
        '<div class="bk-bar"><p class="bk-rule">已登入：<span id="bk-who"></span></p><button type="button" id="bk-logout" class="linkish">登出</button></div>'
        '<div id="bk-mine" class="bk-card bk-mine" hidden><h2>我的預約</h2><ul id="bk-mine-list"></ul></div>'
        '</section>'
        '<section class="bk-box"><h2 class="bk-h">可以預約的時段</h2><p id="bk-rule" class="bk-rule"></p>'
        '<nav id="bk-filter" class="filters" aria-label="服務篩選"></nav>'
        '<div id="bk-slots" aria-live="polite"><p class="lead">讀取中…</p></div>'
        '<form id="bk-form" class="bk-form" novalidate hidden><h3>填寫預約資料</h3><p id="bk-chosen" class="bk-chosen"></p>'
        '<label>姓名<input name="name" maxlength="30" autocomplete="name" required></label>'
        '<label>電話或 LINE<span id="bk-contact-hint">（選填，臨時有變動時方便聯絡你）</span><input name="contact" maxlength="60" autocomplete="tel"></label>'
        '<fieldset id="bk-partners" class="bk-partners" hidden><legend>一起上課的朋友</legend>'
        '<p class="bk-rule">一對二課程是兩人課，請自己找一位朋友一起來，並填上朋友的姓名和電話，方便臨時有變動時聯絡。有填 Email 的話，朋友也會收到確認信和上課前一天的提醒。</p>'
        '<div id="bk-partner-rows" class="bk-prows"></div>'
        '<button type="button" id="bk-add-partner" class="linkish" hidden>＋ 再加一位朋友</button></fieldset>'
        '<fieldset id="bk-health" class="bk-partners bk-health" hidden><legend>第一次上課・健康問卷</legend>'
        '<p class="bk-rule">為了你的上課安全，第一次預約請填這份問卷，只有老師看得到。沒有的項目寫「無」就好。</p>'
        '<label>目前有沒有哪裡在痛？<span>（部位、痛多久）</span><textarea name="h_pain" rows="2" maxlength="300"></textarea></label>'
        '<label>過去的受傷或手術<span>（部位、大約時間）</span><textarea name="h_injury" rows="2" maxlength="300"></textarea></label>'
        '<div class="bk-q"><p>有沒有以下狀況？<span>（可複選）</span></p><div class="bk-chks"><label class="bk-chk"><input type="checkbox" name="h_cond" value="高血壓"><span>高血壓</span></label><label class="bk-chk"><input type="checkbox" name="h_cond" value="心臟疾病"><span>心臟疾病</span></label><label class="bk-chk"><input type="checkbox" name="h_cond" value="糖尿病"><span>糖尿病</span></label><label class="bk-chk"><input type="checkbox" name="h_cond" value="骨質疏鬆"><span>骨質疏鬆</span></label><label class="bk-chk"><input type="checkbox" name="h_cond" value="青光眼"><span>青光眼</span></label><label class="bk-chk"><input type="checkbox" name="h_cond" value="容易頭暈"><span>容易頭暈</span></label><label class="bk-chk"><input type="checkbox" name="h_cond" value="呼吸容易喘"><span>呼吸容易喘</span></label><label class="bk-chk"><input type="checkbox" name="h_cond" value="懷孕中"><span>懷孕中</span></label><label class="bk-chk"><input type="checkbox" name="h_cond" value="產後一年內"><span>產後一年內</span></label></div>'
        '<label>其他狀況<input name="h_cond_other" maxlength="100"></label></div>'
        '<label>目前有沒有在吃藥？<span>（特別是會讓人想睡的藥）</span><textarea name="h_meds" rows="2" maxlength="300"></textarea></label>'
        '<label>醫師有沒有說過你不適合運動，或要避免哪些動作？<textarea name="h_doctor" rows="2" maxlength="300"></textarea></label>'
        '<label>平常的生活型態<select name="h_life"><option value="">請選擇</option><option>大多久坐</option><option>大多久站</option><option>常常走動</option><option>坐站都有</option></select></label>'
        '<label>運動經驗<span>（做過哪些運動、多久一次）</span><textarea name="h_exercise" rows="2" maxlength="300"></textarea></label>'
        '<label>想達成的目標<textarea name="h_goals" rows="2" maxlength="300"></textarea></label>'
        '</fieldset>'
        '<label>想讓老師知道的事<span>（選填，例如最近哪裡不舒服、想加強的地方）</span><textarea name="note" rows="3" maxlength="300"></textarea></label>'
        f'<div class="bk-terms" data-version="{terms_ver}"><p class="bk-terms-head"><b>預約須知與條款</b><a href="/booking/terms/" target="_blank" rel="noopener">在新分頁開啟</a></p>'
        f'<div class="bk-terms-box prose" tabindex="0" aria-label="預約須知與條款">{terms_html}</div>'
        '<label class="bk-agree"><input type="checkbox" name="agree" required><span>我已詳閱並同意以上課程條款與個人資料與隱私保護政策</span></label></div>'
        '<button type="submit" class="btn">確認預約</button><p id="bk-msg" class="fb-err" role="alert"></p></form>'
        '</section></div>'
        '<div id="bk-done" class="bk-box bk-done" hidden role="status"><h2>預約完成，期待見到你！</h2>'
        '<p id="bk-done-what" class="bk-chosen"></p><div id="bk-done-place" class="bk-place"></div><p id="bk-done-mail" class="lead"></p>'
        '<p class="lead">上課前一天晚上 8 點，會再寄一封提醒信給你。之後要取消，可以回到這一頁的「我的預約」，或用確認信裡的取消連結。</p>'
        '<div class="btns"><button type="button" id="bk-again" class="btn ghost">回到預約頁</button></div></div>'
        '<div id="bk-cancel" class="bk-box bk-done" hidden><h2>取消預約</h2><p id="bk-cancel-info">讀取中…</p>'
        '<p id="bk-cancel-msg" class="lead" role="status"></p><button type="button" id="bk-cancel-btn" class="btn" hidden>確定取消這堂課</button></div>'
        '<noscript><p class="lead">預約功能需要開啟 JavaScript。</p></noscript>'
        f'<script src="{v("booking.js")}" defer></script></article>')
    write("booking/index.html", page("學員預約", "柔柔老師的課程預約。", "/booking/", bk_main, noindex=True))

    # 404
    write("404.html", page("找不到頁面", "找不到這個頁面。", "/404.html", noindex=True, main=
          '<section class="sec first"><h1 class="page-title">找不到這個頁面</h1><p>網址可能打錯了，或文章已經移動。<a href="/">回首頁</a></p></section>'))

    # 搜尋引擎檔案
    newest = posts[0]["date"] if posts else None
    urls = [("/", newest), ("/posts/", newest), ("/faq/", None), ("/about/", None), ("/feedback/", None)]
    urls += [(f'/category/{c["slug"]}/', None) for c in used]
    urls += [(f'/series/{s["slug"]}/', None) for s in used_series]
    urls += [(f'/posts/{p["slug"]}/', p.get("updated") or p["date"]) for p in posts]
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for path, d in urls:
        sm.append(f"<url><loc>{SITE_URL}{path}</loc>" + (f"<lastmod>{d}</lastmod>" if d else "") + "</url>")
    sm.append("</urlset>")
    write("sitemap.xml", "\n".join(sm) + "\n")
    # 靜態網頁的安全標頭（Cloudflare 讀 _headers）：不准被別的網站用 iframe 嵌入、瀏覽器不要猜檔案類型
    write("_headers", "/*\n  X-Frame-Options: DENY\n  Content-Security-Policy: frame-ancestors 'none'\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n")
    write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITE_URL}/sitemap.xml\n")
    return posts


# ---------------------------------------------------------------- 排程發文
# 文章的 date 寫未來的日期，就是排程：到了那一天（台灣時間）才會出現在網站上。
# 做法：先產生「今天」的網站放在 site/，再替每個排程日產生一份，和今天不一樣的檔案放到 site/_v/日期/。
# worker.js 會依照台灣的日期，拿對應那天的版本給讀者（排程表寫在 schedule.js，不會公開）。
# 只要 worker 先處理的網址（wrangler.jsonc 的 run_worker_first）才能排程，所以檔案要在這些範圍內：
SCHEDULED_PATHS = ("index.html", "posts/", "category/", "series/", "sitemap.xml", "search-index.json", "posts.json")


def tw_today():
    import datetime
    if os.environ.get("BUILD_TODAY"):  # 測試用：假裝今天是某一天
        return os.environ["BUILD_TODAY"]
    return (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8)).date().isoformat()


def url_path(rel):
    rel = rel.replace(os.sep, "/")
    if rel == "index.html":
        return "/"
    if rel.endswith("/index.html"):
        return "/" + rel[: -len("index.html")]
    return "/" + rel


def main():
    import filecmp, tempfile
    today = tw_today()
    root = ROOT / "site"
    posts = build_site(today, root)
    all_posts = [p for p in (load(f) for f in sorted((ROOT / "content" / "posts").glob("*.md"))) if p.get("draft") != "true"]
    upcoming = sorted((p for p in all_posts if p["date"] > today), key=lambda p: (p["date"], p["slug"]))
    schedule = []
    with tempfile.TemporaryDirectory() as tmp:
        for day in sorted({p["date"] for p in upcoming}):
            snap = Path(tmp) / day
            build_site(day, snap, images=False)
            files = []
            for f in sorted(snap.rglob("*")):
                if not f.is_file():
                    continue
                rel = str(f.relative_to(snap)).replace(os.sep, "/")
                base = root / rel
                if base.exists() and filecmp.cmp(f, base, shallow=False):
                    continue
                if not rel.startswith(SCHEDULED_PATHS):
                    raise SystemExit(f"排程版本的 {rel} 和今天不一樣，但它不在 worker 會處理的網址範圍內，請更新 SCHEDULED_PATHS 和 wrangler.jsonc")
                dest = root / "_v" / day / rel
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(f, dest)
                files.append(url_path(rel))
            schedule.append({"date": day, "titles": [p["title"] for p in upcoming if p["date"] == day], "files": files})
    (ROOT / "schedule.js").write_text(
        "// 由 build.py 自動產生，不要手動修改：排程發文的日期、標題，以及每一天要換成新版本的網址\n"
        "export const SCHEDULE = " + json.dumps(schedule, ensure_ascii=False, indent=1) + ";\n", encoding="utf8")
    print(f"完成：今天（{today}）網站上有 {len(posts)} 篇文章，輸出到 {root}")
    if upcoming:
        print("排程中：" + "；".join(f'{p["date"]} {p["title"]}' for p in upcoming))
    else:
        print("沒有排程中的文章")
    if MISSING_FIGS:
        print("還沒有放進 assets/images/ 的文章內圖片（先不顯示）：" + "、".join(sorted(MISSING_FIGS)))


if __name__ == "__main__":
    main()
