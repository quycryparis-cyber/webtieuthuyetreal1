/**
 * ============================================================================
 * 🌐 GIỌNG ĐĂNG — BỘ TÁCH TRỘN ĐA NGÔN NGỮ 6 THỨ TIẾNG PURE-JS (< 15 KB)
 * (modules/giongdang/giongDangCodeSwitchSplitter.js)
 * ============================================================================
 * Đồng thuận Vòng 2 & 4 /PhanBienGemini (Gemini Neon · Cao):
 *  - Tầng 1 (Unicode cứng): Hangul -> ko | Kana -> ja | dấu Việt/đ -> vi | CJK -> cjk
 *  - Tầng 2 (Phân giải CJK): Kana/々/ヶ trong <= 6 ký tự -> ja; bảng cặp Giản/Phồn -> zh-CN / zh-TW
 *  - Tầng 3 (Tiếng Anh không dấu): Phonotactics + danh sách đen từ Việt không dấu
 *    + danh sách trắng từ Anh phổ biến + gộp cụm liền kề + giữ từ vay mượn đơn cho VieNeu!
 * ============================================================================
 */
(function initGiongDangCodeSwitchSplitter(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const SIMP_CHARS = new Set(
    '这个们谢说时来对国为学实发经见长问现动样开后从会里无义气电车东门风书马鸟鱼龙' +
    '爱听写读话语请让给进过还远边运连选通达钟钱银铁铜钢镜关单双万亿两与专业丛丝丢' +
    '临举么乌乐习乡买乱争亏云亚产亲仅仆仓仪价众优伙伞伟传伤伦伪体余佣佩佳侠侣侦侧' +
    '侨侵便促俄俊俗俘保信修俯俱倍倒倔候借倡倦债值倾假偏做停健偶偷偿储催傲傻像僚僧' +
    '僵僻儿允元充兄先光克免党兰兴养兽内冈册再军农冠冬冰冲决况冷净凄准凉凌减凑凝几凤' +
    '凭凯击函凿划刘则刚创删别判利刮到制刷券刹刺刻剂剑剥剧劝办务励劲劳势勤匀包化北医区' +
    '升午半华协卖卫印危即却卷厂厅历厉压厌厕厘厚原厢去县参反叔取受变叙叠另只叫召叮台史' +
    '右叶号司叹吃各合吉吊同名吐向吓吕吗君吝吞吟否吧含启吴吵吸吹吻吼呀呆呈告呐员呜呗呢'
  );

  const TRAD_CHARS = new Set(
    '這個們謝說時來對國為學實發經見長問現動樣開後從會裡無義氣電車東門風書馬鳥魚龍' +
    '愛聽寫讀話語請讓給進過還遠邊運連選通達鐘錢銀鐵銅鋼鏡關單雙萬億兩與專業叢絲丟' +
    '臨舉麼烏樂習鄉買亂爭虧雲亞產親僅僕倉儀價眾優夥傘偉傳傷倫偽體餘傭佩佳俠侶偵側' +
    '僑侵便促俄俊俗俘保信修俯俱倍倒倔候借倡倦債值傾假偏做停健偶偷償儲催傲傻像僚僧' +
    '僵僻兒允元充兄先光克免黨蘭興養獸內岡冊再軍農冠冬冰衝決況冷淨淒準涼凌減湊凝幾鳳' +
    '憑凱擊函鑿劃劉則剛創刪別判利刮到制刷券剎刺刻劑劍剝劇勸辦務勵勁勞勢勤勻包化北醫區' +
    '升午半華協賣衛印危即卻捲廠廳歷厲壓厭廁釐厚原廂去縣參反叔取受變敘疊另只叫召叮台史' +
    '右葉號司嘆吃各合吉吊同名吐向嚇呂嗎君吝吞吟否吧含啟吳吵吸吹吻吼呀呆呈告吶員嗚唄呢'
  );

  const VI_NON_ACCENT_BLACKLIST = new Set(
    ('a ai an anh ao ba bac bai ban bang bao bat bay be ben bi bia biet binh bo bon bong bu bua bui bun bung buoc buoi buon but ' +
     'ca cac cach cai cam can canh cao cap cat cau cay cha chai cham chan chang chao chat chau chay che chen chet chi chia chiec chieu chim chin chinh cho choi chon chong chu chua chuc chui chung chuong chut chuyen co coi com con cong cu cua cuc cui cung cuoc cuoi cuon ' +
     'da dai dam dan dang dao dap dat dau day de dem den dep di dia diem dien dieu dinh do doc doi don dong du dua duc dui dung duoc duoi duong ' +
     'em ga gai gam gan gang gao gap gat gau gay ghe ghi gia giai giam gian giang giao giap giat giau giay gio gioi giong giu giua giup go goc goi gom gon gop gui ' +
     'ha hai ham han hang hao hat hau hay he hen het hi hien hieu hinh ho hoa hoac hoai hoan hoc hoi hom hon hong hop hu hua hung huong huy im in it ' +
     'ke kem ken keo kep ket keu kha khac khach khai kham khan khang khao khat khau khe khen kheo khi khien khinh kho khoa khoan khoang khoe khoi khong khu khua khuc khung khuyen kia kiem kien kiet kieu kim kin kinh ' +
     'la lac lai lam lan lang lao lap lat lau lay le len leo let li lien lieu linh lo loa loai loan loc loi lom lon long lop lot lu lua luc lui lun lung luoc luoi luon luong luot lut ly ' +
     'ma mac mai man mang manh mao mat mau may me mem men meo met mi mia mien mieng min minh mo moc moi mom mon mong mot mu mua muc mui mun mung muoi muon muot mut my ' +
     'na nai nam nan nang nao nap nat nau nay ne nem nen neo nep net neu nga ngac ngai ngam ngan ngang ngao ngat ngay nghe nghi nghia nghiem nghin ngo ngoa ngoai ngoc ngoi ngon ngong ngot ngu ngua nguc ngui ngung nguoc nguoi nguon ' +
     'nha nhac nhai nham nhan nhang nhanh nhao nhap nhat nhau nhay nhe nhet nhi nhieu nhim nhin nhip nho nhom nhon nhong nhot nhu nhua nhuc nhun nhung nhuong nhut niem nien nin ninh no noc noi nom non nong nop not nu nua nuc nui nung nuoc nuoi nuot nut ' +
     'o oc oi om on ong op ot pha phac phai pham phan phang phao phap phat phay phe phen phep phi phia phien phim pho phoi phong phu phuc phui phun phung phuoc phuong phut ' +
     'qua quac quai quan quang quanh quao quat quay que quen quet qui quoc quy quyen quyet ' +
     'ra rac rai ram ran rang ranh rao rap rat rau ray re ren reo ret ri ria rieng ro roc roi rom ron rong rop rot ru rua ruc rui run rung ruoc ruoi ruong ruot ruou rut ' +
     'sa sac sach sai sam san sang sanh sao sap sat sau say se sen seo sep set si sieu sinh so soa soan soat soc soi som son song sot su sua suc sui sum sun sung suoi suon suong suot sut suy ' +
     'ta tac tach tai tam tan tang tanh tao tap tat tau tay te tem ten teo tep tet tha thac thach thai tham than thang thanh thao thap that thau thay the them then theo thep thet thi thia thich thiec thien thiep thiet thieu thinh thit tho thoa thoai thoang thoat thoc thoi thom thon thong thot thu thua thuan thuat thuc thue thui thung thuoc thuong thuy thuyen ' +
     'ti tia tich tiec tiem tien tieng tiep tiet tieu tim tin tinh tip tit to toa toan toang toc toi tom ton tong top tot tra trac trach trai tram tran trang tranh trao trap trat trau tray tre treo tret tri trien trieu trinh tro troc troi trom tron trong trot tru trua truc trui trum trung truoc truong truot truy truyen ' +
     'tu tua tuan tuc tue tui tum tun tung tuoc tuoi tuon tuong tuot tut tuy tuyen tuyet ty ua uc ui um un ung uoc uon uong uot up ut uy ' +
     'va vac vach vai vam van vang vanh vao vap vat vay ve ven veo vet vi via vich viec vien viet vinh vit vo voc voi vom von vong vot vu vua vuc vui vun vung vuon vuong vuot vut vy ' +
     'xa xac xach xai xam xan xang xanh xao xap xat xau xay xe xem xen xeo xep xet xi xia xich xien xiet xin xinh xit xo xoa xoan xoay xoc xoi xom xon xong xop xot xu xua xuan xuat xuc xui xum xung xuoi xuong xup xut xuyen y yeu yen').split(' ')
  );

  const VIENEU_NATIVE_LOANWORDS = new Set([
    'ok', 'okay', 'fan', 'game', 'team', 'app', 'file', 'web', 'wifi', 'video', 'clip',
    'chat', 'mail', 'email', 'link', 'top', 'hot', 'vip', 'pro', 'max', 'mini', 'combo',
    'shop', 'sale', 'ship', 'idol', 'live', 'post', 'like', 'share', 'boss', 'tank', 'buff',
  ]);

  const EN_COMMON_WHITELIST = new Set(
    ('novel light github pages studio code coding bug fix build server client cloud model audio voice sound music track podcast ' +
     'system engine worker thread memory cache buffer stream script python javascript html css json api sdk gpu cpu ram vram ' +
     'android iphone ipad macos windows linux chrome safari browser offline online update download upload export import backup sync ' +
     'design layout canvas layer brush eraser color filter zoom crop paint sketch pixel vector shadow glow effect render frame ' +
     'hello world sorry please thank thanks welcome goodbye morning evening night today tomorrow forever always never maybe really ' +
     'actually seriously perfect awesome amazing cool nice good great story chapter hero villain magic sword knight princess queen king ' +
     'dragon demon angel guild quest level skill mana status rank dungeon portal isekai fantasy action drama romance comedy ' +
     'school class club coffee cafe hotel office meeting project report deadline budget market stock gold crypto bitcoin dollar profit ' +
     'smart fast speed turbo ultra super hyper cyber neon noir dark mode theme style font text note book page cover title ' +
     'check test debug error warning alert popup modal button menu tab card grid list table chart graph formula matrix physics ' +
     'english chinese japanese korean vietnamese language flashcard study youtube google gemini openai claude microsoft apple facebook tiktok ' +
     'mood vibe chill relax focus flow mindset energy power boost review feedback plan goal task step wave batch queue').split(' ')
  );

  const RE_VI_ACCENT = /[À-ỹđĐ]/;
  const RE_HANGUL = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/;
  const RE_KANA = /[\u3040-\u30FF\u31F0-\u31FF々ヶ]/;
  const RE_CJK = /[\u4E00-\u9FFF\u3400-\u4DBF]/;
  const RE_EN_PHONO = /(?:[fjwz]|(?:bb|dd|ff|gg|ll|pp|rr|ss|tt|zz)|^(?:str|spr|spl|scr|shr|thr|pr|pl|br|bl|cr|cl|dr|fl|fr|gl|gr|sk|sl|sm|sn|sp|st|sw|tw|sh|wh|kn|wr)|(?:tion|sion|ment|ness|able|ible|ship|hood|ward|less|ous|ive|ing|ght|ck|sh|tch|dge|x)$)/i;
  const RE_TOKEN = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]+|[\u3040-\u30FF\u31F0-\u31FF\u4E00-\u9FFF\u3400-\u4DBF々ヶ]+|[A-Za-zÀ-ỹđĐ]+(?:['’-][A-Za-zÀ-ỹđĐ]+)*|[^\sA-Za-zÀ-ỹđĐ\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF]+|\s+/g;

  function classifyCjkBlock(block, fullText, start, end, defaultCjk = 'zh-CN') {
    if (RE_KANA.test(block)) return 'ja';
    const ctx = fullText.slice(Math.max(0, start - 6), Math.min(fullText.length, end + 6));
    if (RE_KANA.test(ctx)) return 'ja';
    let sScore = 0, tScore = 0;
    for (const ch of block) {
      if (SIMP_CHARS.has(ch)) sScore += 1;
      if (TRAD_CHARS.has(ch)) tScore += 1;
    }
    if (sScore > tScore) return 'zh-CN';
    if (tScore > sScore) return 'zh-TW';
    return defaultCjk === 'zh-TW' || defaultCjk === 'ja' ? defaultCjk : 'zh-CN';
  }

  function isEnglishToken(word) {
    if (!word || RE_VI_ACCENT.test(word)) return false;
    const low = word.toLowerCase().replace(/^['’-]+|['’-]+$/g, '');
    if (low.length <= 1 || VI_NON_ACCENT_BLACKLIST.has(low)) return false;
    if (EN_COMMON_WHITELIST.has(low)) return true;
    if (RE_EN_PHONO.test(low)) return true;
    if (word === word.toUpperCase() && word.length >= 2 && word.length <= 6 && !VI_NON_ACCENT_BLACKLIST.has(low)) return true;
    return false;
  }

  function splitMixedLanguageSpans(text, opts = {}) {
    const s = String(text || '').trim();
    if (!s) return [];
    const primaryLang = opts.primaryLang || 'vi';
    const defaultCjk = opts.defaultCjk || 'zh-CN';
    const keepSimpleEnInVi = opts.keepSimpleEnInVi !== false;
    const rawTokens = [];

    RE_TOKEN.lastIndex = 0;
    let m;
    while ((m = RE_TOKEN.exec(s)) !== null) {
      const tok = m[0];
      const st = m.index;
      const en = st + tok.length;
      if (/^\s+$/.test(tok) || !/[A-Za-zÀ-ỹđĐ\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF]/.test(tok)) {
        rawTokens.push({ lang: '_neutral', text: tok });
      } else if (RE_HANGUL.test(tok)) {
        rawTokens.push({ lang: 'ko', text: tok });
      } else if (RE_KANA.test(tok) || RE_CJK.test(tok)) {
        rawTokens.push({ lang: classifyCjkBlock(tok, s, st, en, defaultCjk), text: tok });
      } else if (RE_VI_ACCENT.test(tok)) {
        rawTokens.push({ lang: 'vi', text: tok });
      } else if (primaryLang === 'vi' && isEnglishToken(tok)) {
        rawTokens.push({ lang: 'en', text: tok });
      } else {
        rawTokens.push({ lang: primaryLang, text: tok });
      }
    }

    let merged = [];
    for (let i = 0; i < rawTokens.length; ) {
      const cur = rawTokens[i];
      if (cur.lang === '_neutral') {
        if (merged.length) merged[merged.length - 1].text += cur.text;
        else merged.push({ lang: primaryLang, text: cur.text });
        i += 1;
        continue;
      }
      const lang = cur.lang;
      let buf = cur.text;
      let j = i + 1;
      while (j < rawTokens.length) {
        const nxt = rawTokens[j];
        if (nxt.lang === lang) {
          buf += nxt.text;
          j += 1;
        } else if (nxt.lang === '_neutral' && j + 1 < rawTokens.length && rawTokens[j + 1].lang === lang && /^[\s\-/]+$/.test(nxt.text)) {
          buf += nxt.text + rawTokens[j + 1].text;
          j += 2;
        } else {
          break;
        }
      }
      if (merged.length && merged[merged.length - 1].lang === lang) merged[merged.length - 1].text += buf;
      else merged.push({ lang, text: buf });
      i = j;
    }

    if (primaryLang === 'vi' && keepSimpleEnInVi && merged.length > 1) {
      const refined = [];
      for (let sp of merged) {
        const words = sp.text.match(/[A-Za-z]+/g) || [];
        if (sp.lang === 'en' && words.length === 1 && VIENEU_NATIVE_LOANWORDS.has(words[0].toLowerCase())) {
          sp = { lang: 'vi', text: sp.text };
        }
        if (refined.length && refined[refined.length - 1].lang === sp.lang) refined[refined.length - 1].text += sp.text;
        else refined.push(sp);
      }
      merged = refined;
    }

    return merged.filter((sp) => sp.text.trim().length > 0);
  }

  const api = Object.freeze({
    VERSION: 'v225_code_switch_6lang',
    splitMixedLanguageSpans,
    isEnglishToken,
    classifyCjkBlock,
  });

  NS.giongDangCodeSwitch = api;
  global.NoirGiongDangCodeSwitch = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window));
