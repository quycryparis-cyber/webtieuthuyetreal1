"""
===============================================================================
🌐 GIỌNG ĐĂNG — BỘ TÁCH PHÂN ĐOẠN TRỘN ĐA NGÔN NGỮ 6 THỨ TIẾNG (< 15 KB)
(scripts/giong-dang-server/code_switch_splitter.py)
===============================================================================
Đồng thuận Vòng 2 & 4 /PhanBienGemini (Gemini Neon · Cao):
  - 100% Pure Python + Regex (0 thư viện NLP nặng, 0 MB RAM thêm).
  - Tầng 1 (Unicode cứng): Hangul -> ko | Hiragana/Katakana -> ja | dấu Việt/đ -> vi | CJK -> cjk.
  - Tầng 2 (Phân giải CJK): có Kana/々/ヶ trong khoảng <= 6 ký tự -> ja; ngược lại chấm điểm
    bảng ký tự đặc trưng Giản Thể vs Phồn Thể Đài Loan (`zh-CN` vs `zh-TW`).
  - Tầng 3 (Tiếng Anh không dấu trong câu Việt):
      + Phonotactics (f, j, w, z, phụ âm đôi, cụm str/pr/pl/ck/sh, đuôi -tion/-ing/-ment)
      + Danh sách đen ~300 từ Việt không dấu chống nhầm lẫn
      + Danh sách trắng từ Anh phổ biến (công nghệ, tiểu thuyết, đời sống)
      + Giữ nguyên từ Anh đơn giản vay mượn cho VieNeu song ngữ nội sinh, chỉ tách cụm >= 2 từ
        hoặc từ kỹ thuật/phức tạp và 100% cụm zh-CN / zh-TW / ja / ko!
===============================================================================
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Dict, List, Optional, Tuple

_LOANWORD_CACHE: Optional[Tuple[List[Tuple[re.Pattern, str]], Optional[re.Pattern], Dict[str, str]]] = None


def _load_vi_loanword_rules() -> Tuple[List[Tuple[re.Pattern, str]], Optional[re.Pattern], Dict[str, str]]:
    global _LOANWORD_CACHE
    if _LOANWORD_CACHE is not None:
        return _LOANWORD_CACHE
    phrase_rules: List[Tuple[re.Pattern, str]] = []
    word_map: Dict[str, str] = {}
    word_re: Optional[re.Pattern] = None
    try:
        json_path = Path(__file__).resolve().parent / "vi_loanword_phonetics.json"
        if json_path.exists():
            data = json.loads(json_path.read_text(encoding="utf-8"))
            phrases = data.get("phrases") if isinstance(data, dict) else {}
            words = data.get("words") if isinstance(data, dict) else {}
            if isinstance(phrases, dict):
                # Ưu tiên cụm dài hơn trước để khớp trọn cụm (VD: "Wave Alpha" trước "wave")
                for k in sorted(phrases.keys(), key=lambda x: len(str(x)), reverse=True):
                    v = str(phrases[k] or "").strip()
                    if k and v:
                        pat = re.compile(r"(?<![A-Za-zÀ-ỹđĐ])" + re.escape(str(k)) + r"(?![A-Za-zÀ-ỹđĐ])", re.IGNORECASE)
                        phrase_rules.append((pat, v))
            if isinstance(words, dict) and words:
                word_map = {str(k).lower(): str(v) for k, v in words.items() if k and v}
                keys_sorted = sorted(word_map.keys(), key=len, reverse=True)
                word_re = re.compile(
                    r"(?<![A-Za-zÀ-ỹđĐ])(" + "|".join(re.escape(k) for k in keys_sorted) + r")(?![A-Za-zÀ-ỹđĐ])",
                    re.IGNORECASE,
                )
    except Exception:
        pass
    _LOANWORD_CACHE = (phrase_rules, word_re, word_map)
    return _LOANWORD_CACHE


def apply_vi_loanword_phonetics(text: str) -> str:
    """
    v230: Phiên âm trước các từ mượn quen thuộc (decal -> đề can, Wave Alpha -> Uây An pha, sofa -> sô pha...)
    để câu tiếng Việt không bị chẻ khúc bởi split_mixed_language_spans()!
    """
    s = str(text or "")
    if not s.strip():
        return s
    phrase_rules, word_re, word_map = _load_vi_loanword_rules()
    out = s
    for pat, repl in phrase_rules:
        out = pat.sub(repl, out)
    if word_re is not None and word_map:
        out = word_re.sub(lambda m: word_map.get(m.group(1).lower(), m.group(0)), out)
    return out

# Ký tự đặc trưng phân biệt Giản Thể (zh-CN) vs Phồn Thể (zh-TW)
SIMP_CHARS = set(
    "这个们谢说时来对国为学实发经见长问现动样开后从会里无义气电车东门风书马鸟鱼龙"
    "爱听写读话语请让给进过还远边运连选通达钟钱银铁铜钢镜关单双万亿两与专业丛丝丢"
    "临举么乌乐习乡买乱争亏云亚产亲亵仅仆从仓仪价众优伙伞伟传伤伦伪伫体余佣佩佳"
    "侠侣侥侦侧侨侪依侯侵便促俄俊俏俗俘保信修俯俱倍倒倔倘候借倡倦债值倾假伟偏做"
    "停健偶偷偿储催傲傻像僚僧僵僻儿允元充兄先光克免党兰兴养兽内冈册再写军农冠冬冰"
    "冲决况冷净凄准凉凌减凑凝几凤凭凯击函凿划刘则刚创删别判利刮到制刷券刹刺刻剂"
    "剑剥剧劝办务动励劲劳势勤匀包化北医区十千升午半华协单卖卫印危即却卷厂厅历厉"
    "压厌厕厘厚原厢去县参双反发叔取受变叙叠口另只叫召叮可台史右叶号司叹吃各合吉"
    "吊同名后吐向吓吕吗君吝吞吟否吧含听启吴吵吸吹吻吼呀呆呈告呐员呜呗呢周味呵呼"
    "命和咏咨咬咯咱咳咸咽哀品哄哇哈响哑哗哟哥哦哪哭哲哺哼唇唉唐唤唬售唯唱唾啃啄"
    "商啊啤啥啦啪啬啮啸啼善喇喉喊喘喜喝喧喻丧吃单喳喵喷喻嘘嘛嘴嘻嘿器噩噪噬噱"
)

TRAD_CHARS = set(
    "這個們謝說時來對國為學實發經見長問現動樣開後從會裡無義氣電車東門風書馬鳥魚龍"
    "愛聽寫讀話語請讓給進過還遠邊運連選通達鐘錢銀鐵銅鋼鏡關單雙萬億兩與專業叢絲丟"
    "臨舉麼烏樂習鄉買亂爭虧雲亞產親褻僅僕從倉儀價眾優夥傘偉傳傷倫偽佇體餘傭佩佳"
    "俠侶僥偵側僑儕依侯侵便促俄俊俏俗俘保信修俯俱倍倒倔倘候借倡倦債值傾假偉偏做"
    "停健偶偷償儲催傲傻像僚僧僵僻兒允元充兄先光克免黨蘭興養獸內岡冊再寫軍農冠冬冰"
    "衝決況冷淨淒準涼凌減湊凝幾鳳憑凱擊函鑿劃劉則剛創刪別判利刮到製刷券剎刺刻劑"
    "劍剝劇勸辦務動勵勁勞勢勤勻包化北醫區十千升午半華協單賣衛印危即卻卷廠廳歷厲"
    "壓厭廁釐厚原廂去縣參雙反發叔取受變敘疊口另只叫召叮可台史右葉號司嘆吃各合吉"
    "吊同名後吐向嚇呂嗎君吝吞吟否吧含聽啟吳吵吸吹吻吼呀呆呈告吶員嗚唄呢周味呵呼"
    "命和詠咨咬咯咱咳鹹咽哀品哄哇哈響啞嘩喲哥哦哪哭哲哺哼唇唉唐喚唬售唯唱唾啃啄"
    "商啊啤啥啦啪嗇嚙嘯啼善喇喉喊喘喜喝喧喻喪吃單喳喵噴喻噓嘛嘴嘻嘿器噩噪噬噱"
)

# Danh sách đen ~260 từ tiếng Việt không dấu phổ biến (chặn nhận diện nhầm sang tiếng Anh)
VI_NON_ACCENT_BLACKLIST = frozenset({
    "a", "ai", "an", "anh", "ao", "ba", "bac", "bai", "ban", "bang", "bao", "bat", "bay", "be",
    "ben", "bi", "bia", "biet", "binh", "bo", "bon", "bong", "bu", "bua", "bui", "bun", "bung",
    "buoc", "buoi", "buon", "but", "ca", "cac", "cach", "cai", "cam", "can", "canh", "cao", "cap",
    "cat", "cau", "cay", "cha", "chai", "cham", "chan", "chang", "chao", "chat", "chau", "chay",
    "che", "chen", "chet", "chi", "chia", "chiec", "chieu", "chim", "chin", "chinh", "cho", "choi",
    "chon", "chong", "chu", "chua", "chuc", "chui", "chung", "chuong", "chut", "chuyen", "co",
    "coi", "com", "con", "cong", "cu", "cua", "cuc", "cui", "cung", "cuoc", "cuoi", "cuon", "da",
    "dai", "dam", "dan", "dang", "dao", "dap", "dat", "dau", "day", "de", "dem", "den", "dep",
    "di", "dia", "diem", "dien", "dieu", "dinh", "do", "doc", "doi", "don", "dong", "du", "dua",
    "duc", "dui", "dung", "duoc", "duoi", "duong", "em", "ga", "gai", "gam", "gan", "gang", "gao",
    "gap", "gat", "gau", "gay", "ghe", "ghi", "gia", "giai", "giam", "gian", "giang", "giao",
    "giap", "giat", "giau", "giay", "gio", "gioi", "giong", "giu", "giua", "giup", "go", "goc",
    "goi", "gom", "gon", "gop", "gui", "ha", "hai", "ham", "han", "hang", "hao", "hat", "hau",
    "hay", "he", "hen", "het", "hi", "hien", "hieu", "hinh", "ho", "hoa", "hoac", "hoai", "hoan",
    "hoc", "hoi", "hom", "hon", "hong", "hop", "hu", "hua", "hung", "huong", "huy", "im", "in",
    "it", "ke", "kem", "ken", "keo", "kep", "ket", "keu", "kha", "khac", "khach", "khai", "kham",
    "khan", "khang", "khao", "khat", "khau", "khe", "khen", "kheo", "khi", "khien", "khinh", "kho",
    "khoa", "khoan", "khoang", "khoe", "khoi", "khong", "khu", "khua", "khuc", "khung", "khuyen",
    "kia", "kiem", "kien", "kiet", "kieu", "kim", "kin", "kinh", "la", "lac", "lai", "lam", "lan",
    "lang", "lao", "lap", "lat", "lau", "lay", "le", "len", "leo", "let", "li", "lien", "lieu",
    "linh", "lo", "loa", "loai", "loan", "loc", "loi", "lom", "lon", "long", "lop", "lot", "lu",
    "lua", "luc", "lui", "lun", "lung", "luoc", "luoi", "luon", "luong", "luot", "lut", "ly",
    "ma", "mac", "mai", "man", "mang", "manh", "mao", "mat", "mau", "may", "me", "mem", "men",
    "meo", "met", "mi", "mia", "mien", "mieng", "min", "minh", "mo", "moc", "moi", "mom", "mon",
    "mong", "mot", "mu", "mua", "muc", "mui", "mun", "mung", "muoi", "muon", "muot", "mut", "my",
    "na", "nai", "nam", "nan", "nang", "nao", "nap", "nat", "nau", "nay", "ne", "nem", "nen",
    "neo", "nep", "net", "neu", "nga", "ngac", "ngai", "ngam", "ngan", "ngang", "ngao", "ngat",
    "ngay", "nghe", "nghi", "nghia", "nghiem", "nghin", "ngo", "ngoa", "ngoai", "ngoc", "ngoi",
    "ngon", "ngong", "ngot", "ngu", "ngua", "nguc", "ngui", "ngung", "nguoc", "nguoi", "nguon",
    "nha", "nhac", "nhai", "nham", "nhan", "nhang", "nhanh", "nhao", "nhap", "nhat", "nhau",
    "nhay", "nhe", "nhet", "nhi", "nhieu", "nhim", "nhin", "nhip", "nho", "nhom", "nhon", "nhong",
    "nhot", "nhu", "nhua", "nhuc", "nhun", "nhung", "nhuong", "nhut", "niem", "nien", "nin", "ninh",
    "no", "noc", "noi", "nom", "non", "nong", "nop", "not", "nu", "nua", "nuc", "nui", "nung",
    "nuoc", "nuoi", "nuot", "nut", "o", "oc", "oi", "om", "on", "ong", "op", "ot", "pha", "phac",
    "phai", "pham", "phan", "phang", "phao", "phap", "phat", "phay", "phe", "phen", "phep", "phi",
    "phia", "phien", "phim", "pho", "phoi", "phong", "phu", "phuc", "phui", "phun", "phung",
    "phuoc", "phuong", "phut", "qua", "quac", "quai", "quan", "quang", "quanh", "quao", "quat",
    "quay", "que", "quen", "quet", "qui", "quoc", "quy", "quyen", "quyet", "ra", "rac", "rai",
    "ram", "ran", "rang", "ranh", "rao", "rap", "rat", "rau", "ray", "re", "ren", "reo", "ret",
    "ri", "ria", "rieng", "ro", "roc", "roi", "rom", "ron", "rong", "rop", "rot", "ru", "rua",
    "ruc", "rui", "run", "rung", "ruoc", "ruoi", "ruong", "ruot", "ruou", "rut", "sa", "sac",
    "sach", "sai", "sam", "san", "sang", "sanh", "sao", "sap", "sat", "sau", "say", "se", "sen",
    "seo", "sep", "set", "si", "sieu", "sinh", "so", "soa", "soan", "soat", "soc", "soi", "som",
    "son", "song", "sot", "su", "sua", "suc", "sui", "sum", "sun", "sung", "suoi", "suon", "suong",
    "suot", "sut", "suy", "ta", "tac", "tach", "tai", "tam", "tan", "tang", "tanh", "tao", "tap",
    "tat", "tau", "tay", "te", "tem", "ten", "teo", "tep", "tet", "tha", "thac", "thach", "thai",
    "tham", "than", "thang", "thanh", "thao", "thap", "that", "thau", "thay", "the", "them",
    "then", "theo", "thep", "thet", "thi", "thia", "thich", "thiec", "thien", "thiep", "thiet",
    "thieu", "thinh", "thit", "tho", "thoa", "thoai", "thoang", "thoat", "thoc", "thoi", "thom",
    "thon", "thong", "thot", "thu", "thua", "thuan", "thuat", "thuc", "thue", "thui", "thung",
    "thuoc", "thuong", "thuy", "thuyen", "ti", "tia", "tich", "tiec", "tiem", "tien", "tieng",
    "tiep", "tiet", "tieu", "tim", "tin", "tinh", "tip", "tit", "to", "toa", "toan", "toang",
    "toc", "toi", "tom", "ton", "tong", "top", "tot", "tra", "trac", "trach", "trai", "tram",
    "tran", "trang", "tranh", "trao", "trap", "trat", "trau", "tray", "tre", "treo", "tret",
    "tri", "trien", "trieu", "trinh", "tro", "troc", "troi", "trom", "tron", "trong", "trot",
    "tru", "trua", "truc", "trui", "trum", "trung", "truoc", "truong", "truot", "truy", "truyen",
    "tu", "tua", "tuan", "tuc", "tue", "tui", "tum", "tun", "tung", "tuoc", "tuoi", "tuon",
    "tuong", "tuot", "tut", "tuy", "tuyen", "tuyet", "ty", "ua", "uc", "ui", "um", "un", "ung",
    "uoc", "uon", "uong", "uot", "up", "ut", "uy", "va", "vac", "vach", "vai", "vam", "van",
    "vang", "vanh", "vao", "vap", "vat", "vay", "ve", "ven", "veo", "vet", "vi", "via", "vich",
    "viec", "vien", "viet", "vinh", "vit", "vo", "voc", "voi", "vom", "von", "vong", "vot", "vu",
    "vua", "vuc", "vui", "vun", "vung", "vuon", "vuong", "vuot", "vut", "vy", "xa", "xac", "xach",
    "xai", "xam", "xan", "xang", "xanh", "xao", "xap", "xat", "xau", "xay", "xe", "xem", "xen",
    "xeo", "xep", "xet", "xi", "xia", "xich", "xien", "xiet", "xin", "xinh", "xit", "xo", "xoa",
    "xoan", "xoay", "xoc", "xoi", "xom", "xon", "xong", "xop", "xot", "xu", "xua", "xuan", "xuat",
    "xuc", "xui", "xum", "xung", "xuoi", "xuong", "xup", "xut", "xuyen", "y", "yeu", "yen",
})

# Từ vay mượn tiếng Anh đơn giản VieNeu đọc sẵn song ngữ tự nhiên (giữ nguyên trong luồng VI)
VIENEU_NATIVE_LOANWORDS = frozenset({
    "ok", "okay", "fan", "game", "team", "app", "file", "web", "wifi", "video", "clip",
    "chat", "mail", "email", "link", "top", "hot", "vip", "pro", "max", "mini", "combo",
    "shop", "sale", "ship", "idol", "live", "post", "like", "share", "boss", "tank", "buff",
})

# Danh sách trắng từ tiếng Anh thường gặp trong tiểu thuyết, công nghệ, học tập
EN_COMMON_WHITELIST = frozenset({
    "novel", "light", "github", "pages", "studio", "code", "coding", "bug", "fix", "build",
    "server", "client", "cloud", "model", "audio", "voice", "sound", "music", "track", "podcast",
    "system", "engine", "worker", "thread", "memory", "cache", "buffer", "stream", "script",
    "python", "javascript", "html", "css", "json", "api", "sdk", "gpu", "cpu", "ram", "vram",
    "android", "iphone", "ipad", "macos", "windows", "linux", "chrome", "safari", "browser",
    "offline", "online", "update", "download", "upload", "export", "import", "backup", "sync",
    "design", "layout", "canvas", "layer", "brush", "eraser", "color", "filter", "zoom", "crop",
    "paint", "sketch", "pixel", "vector", "shadow", "glow", "effect", "render", "frame",
    "hello", "world", "sorry", "please", "thank", "thanks", "welcome", "goodbye", "morning",
    "evening", "night", "today", "tomorrow", "forever", "always", "never", "maybe", "really",
    "actually", "seriously", "perfect", "awesome", "amazing", "cool", "nice", "good", "great",
    "story", "chapter", "hero", "villain", "magic", "sword", "knight", "princess", "queen", "king",
    "dragon", "demon", "angel", "guild", "quest", "level", "skill", "mana", "status", "rank",
    "dungeon", "portal", "world", "isekai", "fantasy", "action", "drama", "romance", "comedy",
    "school", "class", "club", "coffee", "cafe", "hotel", "office", "meeting", "project", "report",
    "deadline", "budget", "market", "stock", "gold", "crypto", "bitcoin", "dollar", "profit",
    "smart", "fast", "speed", "turbo", "ultra", "super", "hyper", "cyber", "neon", "noir",
    "dark", "mode", "theme", "style", "font", "text", "note", "book", "page", "cover", "title",
    "check", "test", "debug", "error", "warning", "alert", "popup", "modal", "button", "menu",
    "tab", "card", "grid", "list", "table", "chart", "graph", "formula", "matrix", "physics",
    "english", "chinese", "japanese", "korean", "vietnamese", "language", "flashcard", "study",
    "youtube", "google", "gemini", "openai", "claude", "microsoft", "apple", "facebook", "tiktok",
    "mood", "vibe", "chill", "relax", "focus", "flow", "mindset", "energy", "power", "boost",
    "check", "review", "feedback", "plan", "goal", "task", "step", "wave", "batch", "queue",
})

_RE_VI_ACCENT = re.compile(r"[À-ỹđĐ]")
_RE_HANGUL = re.compile(r"[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]")
_RE_KANA = re.compile(r"[\u3040-\u30FF\u31F0-\u31FF々ヶ]")
_RE_CJK = re.compile(r"[\u4E00-\u9FFF\u3400-\u4DBF]")
_RE_EN_PHONOTACTICS = re.compile(
    r"(?:[fjwz]"
    r"|(?:bb|dd|ff|gg|ll|pp|rr|ss|tt|zz)"
    r"|^(?:str|spr|spl|scr|shr|thr|pr|pl|br|bl|cr|cl|dr|fl|fr|gl|gr|sk|sl|sm|sn|sp|st|sw|tw|sh|wh|kn|wr)"
    r"|(?:tion|sion|ment|ness|able|ible|ship|hood|ward|less|ous|ive|ing|ght|ck|sh|tch|dge|x)$)",
    re.IGNORECASE,
)
_RE_TOKEN = re.compile(
    r"[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]+"
    r"|[\u3040-\u30FF\u31F0-\u31FF\u4E00-\u9FFF\u3400-\u4DBF々ヶ]+"
    r"|[A-Za-zÀ-ỹđĐ]+(?:['’-][A-Za-zÀ-ỹđĐ]+)*"
    r"|[^\sA-Za-zÀ-ỹđĐ\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF]+"
    r"|\s+"
)


def _classify_cjk_block(block: str, full_text: str, start: int, end: int, default_cjk: str = "zh-CN") -> str:
    if _RE_KANA.search(block):
        return "ja"
    ctx_lo = max(0, start - 6)
    ctx_hi = min(len(full_text), end + 6)
    if _RE_KANA.search(full_text[ctx_lo:ctx_hi]):
        return "ja"
    s_score = sum(1 for c in block if c in SIMP_CHARS)
    t_score = sum(1 for c in block if c in TRAD_CHARS)
    if s_score > t_score:
        return "zh-CN"
    if t_score > s_score:
        return "zh-TW"
    return default_cjk if default_cjk in ("zh-CN", "zh-TW", "ja") else "zh-CN"


def _is_english_token(word: str) -> bool:
    if not word or _RE_VI_ACCENT.search(word):
        return False
    low = word.lower().strip("'-’")
    if len(low) <= 1 or low in VI_NON_ACCENT_BLACKLIST:
        return False
    if low in EN_COMMON_WHITELIST:
        return True
    if _RE_EN_PHONOTACTICS.search(low):
        return True
    # Viết hoa toàn bộ dạng viết tắt kỹ thuật >= 2 ký tự (AI, PDF, OSS, GPU, URL, API...)
    if word.isupper() and 2 <= len(word) <= 6 and low not in ("la", "va", "co", "khong", "em", "anh"):
        return True
    return False


def split_mixed_language_spans(
    text: str,
    primary_lang: str = "vi",
    default_cjk: str = "zh-CN",
    keep_simple_en_in_vi: bool = True,
) -> List[Dict[str, str]]:
    """
    Tách 1 câu trộn đa ngôn ngữ thành các span liên tiếp `[{ "lang": "vi"|"en"|"zh-CN"|"zh-TW"|"ja"|"ko", "text": "..." }]`.
    Gộp cụm liên tiếp cùng ngôn ngữ, giữ từ Anh đơn giản vay mượn cho VieNeu nếu `keep_simple_en_in_vi=True`.
    """
    s = str(text or "").strip()
    if not s:
        return []
    prim = primary_lang or "vi"
    if prim == "vi":
        s = apply_vi_loanword_phonetics(s)
    raw_tokens: List[Dict[str, str]] = []

    for m in _RE_TOKEN.finditer(s):
        tok = m.group(0)
        st, en = m.start(), m.end()
        if not tok:
            continue
        if tok.isspace() or not re.search(r"[A-Za-zÀ-ỹđĐ\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF]", tok):
            raw_tokens.append({"lang": "_neutral", "text": tok})
            continue
        if _RE_HANGUL.search(tok):
            raw_tokens.append({"lang": "ko", "text": tok})
        elif _RE_KANA.search(tok) or _RE_CJK.search(tok):
            raw_tokens.append({"lang": _classify_cjk_block(tok, s, st, en, default_cjk), "text": tok})
        elif _RE_VI_ACCENT.search(tok):
            raw_tokens.append({"lang": "vi", "text": tok})
        elif prim == "vi" and _is_english_token(tok):
            raw_tokens.append({"lang": "en", "text": tok})
        else:
            raw_tokens.append({"lang": prim, "text": tok})

    # Gộp cụm liên tiếp cùng ngôn ngữ (cho phép khoảng trắng/gạch nối ở giữa 2 từ cùng ngôn ngữ)
    merged: List[Dict[str, str]] = []
    i = 0
    n = len(raw_tokens)
    while i < n:
        cur = raw_tokens[i]
        if cur["lang"] == "_neutral":
            if merged:
                merged[-1]["text"] += cur["text"]
            else:
                merged.append({"lang": prim, "text": cur["text"]})
            i += 1
            continue
        lang = cur["lang"]
        buf = cur["text"]
        j = i + 1
        while j < n:
            nxt = raw_tokens[j]
            if nxt["lang"] == lang:
                buf += nxt["text"]
                j += 1
            elif nxt["lang"] == "_neutral" and j + 1 < n and raw_tokens[j + 1]["lang"] == lang and re.fullmatch(r"[\s\-/]+", nxt["text"]):
                buf += nxt["text"] + raw_tokens[j + 1]["text"]
                j += 2
            else:
                break
        if merged and merged[-1]["lang"] == lang:
            merged[-1]["text"] += buf
        else:
            merged.append({"lang": lang, "text": buf})
        i = j

    # Nếu bật `keep_simple_en_in_vi`, gộp từ vay mượn đơn âm tiết quen thuộc (ok, fan, game, app...) vào VI
    if prim == "vi" and keep_simple_en_in_vi and len(merged) > 1:
        refined: List[Dict[str, str]] = []
        for sp in merged:
            t_clean = sp["text"].strip()
            words = re.findall(r"[A-Za-z]+", t_clean)
            if sp["lang"] == "en" and len(words) == 1 and words[0].lower() in VIENEU_NATIVE_LOANWORDS:
                sp = {"lang": "vi", "text": sp["text"]}
            if refined and refined[-1]["lang"] == sp["lang"]:
                refined[-1]["text"] += sp["text"]
            else:
                refined.append(sp)
        merged = refined

    return [sp for sp in merged if sp["text"].strip()]
