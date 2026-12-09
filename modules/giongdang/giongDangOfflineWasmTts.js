/**
 * ============================================================================
 * 🧩 GIỌNG ĐĂNG — LÕI OSS NEURAL TTS TIẾNG VIỆT OFFLINE TRÊN TRÌNH DUYỆT (v192)
 * (modules/giongdang/giongDangOfflineWasmTts.js)
 * ============================================================================
 * 100% Mã nguồn mở · 0 API Key · 0 cần .BAT · Đọc bài dài vô hạn trên Web & Mobile!
 * Kiến trúc 2 tầng WASM/ONNX (tải 1 lần lưu bền vào OPFS / Cache trình duyệt):
 *   - Tầng A: Piper VITS WebAssembly (`@diffusionstudio/vits-web@1.0.3`,
 *             mô hình Tiếng Việt `vi_VN-vais1000-medium`, chuẩn 6 thanh điệu).
 *   - Tầng B: Transformers.js ONNX (`@huggingface/transformers@3`,
 *             Meta `Xenova/mms-tts-vie` q8 ~38MB, thuần WASM dự phòng).
 * Sau khi sinh sóng giọng Tiếng Việt sạch 100% Offline, đưa thẳng qua bộ
 * `giongDangBrowserVoiceTransfer` (TD-PSOLA + 10-Band Formant EQ + Breath)
 * để áp chính thông số giọng của người dùng từ gói `.giongdang.zip`!
 * ============================================================================
 */
(function initGiongDangOfflineWasmTts(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const PIPER_ESM_URL = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/vits-web@1.0.3/+esm';
  const ORT_WASM_PATHS = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/';
  const TRANSFORMERS_ESM_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3/+esm';
  const KOKORO_ESM_URL = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm';
  const DEFAULT_PIPER_VOICES = Object.freeze({
    vi: 'vi_VN-vais1000-medium',
    en: 'en_US-lessac-medium',
    'zh-CN': 'zh_CN-huayan-medium',
    'zh-TW': 'zh_CN-huayan-medium',
    ja: '', // v208: Tiếng Nhật dùng Kokoro-82M ONNX (jf_alpha / jm_kumo), KHÔNG bao giờ map sang tiếng Anh!
    ko: '', // v208: Tiếng Hàn dùng trực tiếp Xenova/mms-tts-kor, KHÔNG bao giờ map sang tiếng Anh!
  });
  const MALE_PIPER_VOICES = Object.freeze({
    vi: 'vi_VN-25hours_single-low',
    en: 'en_US-ryan-medium',
  });
  const VOICE_BASE_F0_HZ = Object.freeze({
    'vi_VN-25hours_single-low': 124,
    'vi_VN-vais1000-medium': 195,
    'en_US-ryan-medium': 120,
    'en_US-lessac-medium': 190,
    'zh_CN-huayan-medium': 200,
    'kokoro:jm_kumo': 128,
    'kokoro:jf_alpha': 205,
    'Xenova/mms-tts-kor': 170,
  });
  const LANG_DISPLAY_VI = Object.freeze({
    vi: 'tiếng Việt',
    en: 'tiếng Anh',
    'zh-CN': 'tiếng Trung (Giản Thể)',
    'zh-TW': 'tiếng Trung (Đài Loan)',
    ko: 'tiếng Hàn',
    ja: 'tiếng Nhật',
  });
  // Bảng ánh xạ gọn ký tự Phồn Thể Đài Loan phổ biến -> Giản Thể để bộ đọc zh_CN đọc tròn chữ không bỏ sót
  const TRAD_TO_SIMP_PAIRS = [
    ['體','体'],['國','国'],['學','学'],['會','会'],['說','说'],['話','话'],['這','这'],['個','个'],['們','们'],['來','来'],
    ['時','时'],['間','间'],['發','发'],['現','现'],['經','经'],['過','过'],['對','对'],['於','于'],['與','与'],['為','为'],
    ['無','无'],['開','开'],['關','关'],['點','点'],['頭','头'],['見','见'],['長','长'],['門','门'],['問','问'],['題','题'],
    ['動','动'],['機','机'],['電','电'],['話','话'],['書','书'],['寫','写'],['讀','读'],['聽','听'],['語','语'],['聲','声'],
    ['臺','台'],['灣','湾'],['愛','爱'],['氣','气'],['讓','让'],['給','给'],['還','还'],['進','进'],['遠','远'],['運','运'],
    ['選','选'],['邊','边'],['達','达'],['過','过'],['道','道'],['裡','里'],['裏','里'],['麼','么'],['為','为'],['實','实'],
    ['際','际'],['處','处'],['備','备'],['從','从'],['當','当'],['應','应'],['該','该'],['樣','样'],['樂','乐'],['歡','欢'],
    ['業','业'],['東','东'],['兩','两'],['嚴','严'],['喪','丧'],['豐','丰'],['臨','临'],['麗','丽'],['舉','举'],['義','义'],
    ['烏','乌'],['喬','乔'],['習','习'],['鄉','乡'],['買','买'],['亂','乱'],['爭','争'],['亞','亚'],['產','产'],['親','亲'],
    ['億','亿'],['僅','仅'],['僕','仆'],['儀','仪'],['價','价'],['優','优'],['傳','传'],['傷','伤'],['倫','伦'],['偽','伪'],
    ['體','体'],['兒','儿'],['黨','党'],['蘭','兰'],['興','兴'],['養','养'],['獸','兽'],['內','内'],['冊','册'],['決','决'],
    ['況','况'],['凍','冻'],['淨','净'],['淒','凄'],['準','准'],['涼','凉'],['減','减'],['湊','凑'],['凜','凛'],['凝','凝'],
    ['幾','几'],['鳳','凤'],['憑','凭'],['凱','凯'],['擊','击'],['劃','划'],['劉','刘'],['則','则'],['剛','刚'],['創','创'],
    ['刪','删'],['別','别'],['剮','剐'],['劍','剑'],['劑','剂'],['剝','剥'],['劇','剧'],['勸','劝'],['辦','办'],['務','务'],
    ['勞','劳'],['勝','胜'],['勢','势'],['匯','汇'],['區','区'],['醫','医'],['華','华'],['協','协'],['單','单'],['賣','卖'],
    ['衛','卫'],['卻','却'],['廠','厂'],['廳','厅'],['歷','历'],['厲','厉'],['壓','压'],['厭','厌'],['參','参'],['雙','双'],
    ['變','变'],['敘','叙'],['葉','叶'],['號','号'],['嘆','叹'],['後','后'],['嚇','吓'],['呂','吕'],['嗎','吗'],['員','员'],
    ['響','响'],['團','团'],['園','园'],['圍','围'],['圖','图'],['圓','圆'],['聖','圣'],['場','场'],['壞','坏'],['塊','块'],
    ['堅','坚'],['執','执'],['報','报'],['塵','尘'],['境','境'],['增','增'],['壓','压'],['壘','垒'],['壯','壮'],['壺','壶'],
    ['壽','寿'],['夠','够'],['夢','梦'],['夥','伙'],['夾','夹'],['奪','夺'],['奮','奋'],['獎','奖'],['婦','妇'],['媽','妈'],
    ['孫','孙'],['寧','宁'],['寶','宝'],['審','审'],['寫','写'],['寬','宽'],['寵','宠'],['專','专'],['將','将'],['尋','寻'],
    ['導','导'],['層','层'],['屆','届'],['屬','属'],['崗','岗'],['島','岛'],['嶺','岭'],['幣','币'],['帥','帅'],['師','师'],
    ['帳','帐'],['帶','带'],['幫','帮'],['幹','干'],['廣','广'],['莊','庄'],['慶','庆'],['應','应'],['廢','废'],['張','张'],
    ['強','强'],['彈','弹'],['歸','归'],['錄','录'],['彙','汇'],['當','当'],['復','复'],['徹','彻'],['態','态'],['懷','怀'],
    ['憐','怜'],['總','总'],['戀','恋'],['懇','恳'],['惡','恶'],['惱','恼'],['慶','庆'],['憂','忧'],['憑','凭'],['憲','宪'],
    ['憶','忆'],['應','应'],['戰','战'],['戲','戏'],['戶','户'],['拋','抛'],['擁','拥'],['據','据'],['換','换'],['損','损'],
    ['搖','摇'],['攝','摄'],['擺','摆'],['擴','扩'],['擾','扰'],['數','数'],['敵','敌'],['斂','敛'],['斷','断'],['舊','旧'],
    ['暫','暂'],['暢','畅'],['會','会'],['術','术'],['殺','杀'],['雜','杂'],['權','权'],['條','条'],['來','来'],['楊','杨'],
    ['極','极'],['構','构'],['標','标'],['樞','枢'],['樣','样'],['樹','树'],['橋','桥'],['檢','检'],['檔','档'],['欄','栏'],
    ['歐','欧'],['歲','岁'],['殘','残'],['氣','气'],['決','决'],['沒','没'],['澤','泽'],['濟','济'],['濁','浊'],['濃','浓'],
    ['溫','温'],['漢','汉'],['滿','满'],['漸','渐'],['潔','洁'],['潛','潜'],['潤','润'],['漲','涨'],['演','演'],['靈','灵'],
    ['點','点'],['熱','热'],['燈','灯'],['燒','烧'],['營','营'],['愛','爱'],['爺','爷'],['爾','尔'],['牆','墙'],['獨','独'],
    ['獲','获'],['獵','猎'],['獻','献'],['現','现'],['環','环'],['產','产'],['異','异'],['畫','画'],['當','当'],['疊','叠'],
    ['發','发'],['盤','盘'],['監','监'],['盡','尽'],['眾','众'],['睜','睁'],['確','确'],['碼','码'],['禮','礼'],['萬','万'],
    ['離','离'],['種','种'],['稱','称'],['積','积'],['穩','稳'],['窮','穷'],['競','竞'],['筆','笔'],['簡','简'],['籌','筹'],
    ['簽','签'],['純','纯'],['紙','纸'],['級','级'],['細','细'],['終','终'],['組','组'],['結','结'],['絕','绝'],['統','统'],
    ['絲','丝'],['經','经'],['綜','综'],['綠','绿'],['維','维'],['網','网'],['緊','紧'],['線','线'],['練','练'],['編','编'],
    ['緣','缘'],['縣','县'],['縫','缝'],['縮','缩'],['總','总'],['績','绩'],['繁','繁'],['織','织'],['繞','绕'],['繪','绘'],
    ['繼','继'],['續','续'],['羅','罗'],['罰','罚'],['罵','骂'],['罷','罢'],['義','义'],['習','习'],['聯','联'],['聰','聪'],
    ['聲','声'],['職','职'],['聽','听'],['肅','肃'],['勝','胜'],['臉','脸'],['腳','脚'],['脫','脱'],['腦','脑'],['膠','胶'],
    ['膽','胆'],['興','兴'],['舉','举'],['舊','旧'],['艦','舰'],['艱','艰'],['藝','艺'],['節','节'],['範','范'],['草','草'],
    ['萬','万'],['落','落'],['葉','叶'],['著','着'],['蓋','盖'],['蓮','莲'],['藍','蓝'],['藏','藏'],['藥','药'],['蘇','苏'],
    ['處','处'],['虛','虚'],['號','号'],['虧','亏'],['蟲','虫'],['雖','虽'],['蠻','蛮'],['補','补'],['裝','装'],['製','制'],
    ['複','复'],['襲','袭'],['見','见'],['規','规'],['視','视'],['覺','觉'],['覽','览'],['觀','观'],['觸','触'],['計','计'],
    ['訂','订'],['認','认'],['討','讨'],['讓','让'],['議','议'],['記','记'],['講','讲'],['許','许'],['論','论'],['設','设'],
    ['訪','访'],['證','证'],['評','评'],['識','识'],['訴','诉'],['詞','词'],['試','试'],['詩','诗'],['誠','诚'],['話','话'],
    ['誕','诞'],['詢','询'],['該','该'],['詳','详'],['語','语'],['誤','误'],['說','说'],['請','请'],['諸','诸'],['諾','诺'],
    ['讀','读'],['課','课'],['誰','谁'],['調','调'],['談','谈'],['謀','谋'],['謝','谢'],['謹','谨'],['證','证'],['識','识'],
    ['譜','谱'],['警','警'],['譯','译'],['議','议'],['護','护'],['變','变'],['讓','让'],['讚','赞'],['貝','贝'],['貞','贞'],
    ['負','负'],['財','财'],['貢','贡'],['貧','贫'],['貨','货'],['販','贩'],['貪','贪'],['貫','贯'],['責','责'],['貯','贮'],
    ['貴','贵'],['買','买'],['貸','贷'],['費','费'],['貼','贴'],['賀','贺'],['資','资'],['賈','贾'],['賞','赏'],['賢','贤'],
    ['賣','卖'],['質','质'],['賴','赖'],['賺','赚'],['購','购'],['賽','赛'],['贊','赞'],['贈','赠'],['贏','赢'],['趕','赶'],
    ['趙','赵'],['趣','趣'],['躍','跃'],['車','车'],['軌','轨'],['軍','军'],['軒','轩'],['軟','软'],['較','较'],['輔','辅'],
    ['輕','轻'],['輛','辆'],['輝','辉'],['輩','辈'],['輪','轮'],['輯','辑'],['輸','输'],['轉','转'],['轟','轰'],['辭','辞'],
    ['農','农'],['這','这'],['進','进'],['遠','远'],['違','违'],['連','连'],['遲','迟'],['適','适'],['選','选'],['遺','遗'],
    ['還','还'],['邊','边'],['邏','逻'],['郵','邮'],['鄰','邻'],['鄭','郑'],['醫','医'],['釋','释'],['裡','里'],['重','重'],
    ['野','野'],['量','量'],['金','金'],['針','针'],['釣','钓'],['鈔','钞'],['鈕','钮'],['錢','钱'],['錯','错'],['錄','录'],
    ['錦','锦'],['鍋','锅'],['鍵','键'],['鍾','钟'],['鎖','锁'],['鎮','镇'],['鏡','镜'],['鐵','铁'],['鑒','鉴'],['長','长'],
    ['門','门'],['閃','闪'],['閉','闭'],['問','问'],['閒','闲'],['間','间'],['悶','闷'],['閘','闸'],['鬧','闹'],['聞','闻'],
    ['閣','阁'],['閱','阅'],['隊','队'],['陽','阳'],['陰','阴'],['陣','阵'],['階','阶'],['際','际'],['陸','陆'],['陳','陈'],
    ['險','险'],['隨','随'],['隱','隐'],['隻','只'],['雄','雄'],['雅','雅'],['集','集'],['雙','双'],['雜','杂'],['雞','鸡'],
    ['離','离'],['難','难'],['雲','云'],['電','电'],['霧','雾'],['露','露'],['靈','灵'],['靜','静'],['響','响'],['頁','页'],
    ['頂','顶'],['項','项'],['順','顺'],['須','须'],['預','预'],['頑','顽'],['頓','顿'],['領','领'],['頭','头'],['題','题'],
    ['額','额'],['顏','颜'],['願','愿'],['類','类'],['顧','顾'],['顯','显'],['風','风'],['飄','飘'],['飛','飞'],['食','食'],
    ['飯','饭'],['飲','饮'],['飾','饰'],['飽','饱'],['餅','饼'],['養','养'],['餐','餐'],['館','馆'],['馬','马'],['駐','驻'],
    ['駕','驾'],['駛','驶'],['騎','骑'],['騙','骗'],['騷','骚'],['驗','验'],['驚','惊'],['體','体'],['髮','发'],['鬧','闹'],
    ['鬱','郁'],['鬼','鬼'],['魂','魂'],['魅','魅'],['魔','魔'],['魚','鱼'],['魯','鲁'],['鮮','鲜'],['鳥','鸟'],['鳴','鸣'],
    ['鴨','鸭'],['鴻','鸿'],['鵝','鹅'],['鷹','鹰'],['鹽','盐'],['麗','丽'],['麥','麦'],['麵','面'],['黃','黄'],['點','点'],
    ['黨','党'],['齊','齐'],['齒','齿'],['齡','龄'],['龍','龙'],['龜','龟'],
  ];
  const TRAD_TO_SIMP_MAP = new Map(TRAD_TO_SIMP_PAIRS);
  function convertTradToSimpForTts(text) {
    let out = '';
    const s = String(text || '');
    for (let i = 0; i < s.length; i += 1) {
      out += TRAD_TO_SIMP_MAP.get(s[i]) || s[i];
    }
    return out;
  }

  function resolvePiperVoiceForProfile(lang = 'vi', timbreProfile = null, voiceIdOverride = '') {
    const cleanLang = String(lang || 'vi');
    if (cleanLang === 'ko') {
      return { voiceId: 'Xenova/mms-tts-kor', fallbackVoiceId: 'Xenova/mms-tts-kor', baseVoiceF0Hz: 170, engineHint: 'mms_tts_wasm' };
    }
    if (cleanLang === 'ja') {
      const f0Ja = Number(timbreProfile?.medianF0Hz || 0);
      const gJa = String(timbreProfile?.genderRegister || timbreProfile?.gender || '').toLowerCase();
      const wantsMaleJa = (f0Ja >= 65 && f0Ja < 162) || (!f0Ja && (gJa.includes('male') && !gJa.includes('female') || gJa.includes('nam')));
      const kVoice = wantsMaleJa ? 'jm_kumo' : 'jf_alpha';
      return { voiceId: `kokoro:${kVoice}`, fallbackVoiceId: 'kokoro:jf_alpha', baseVoiceF0Hz: wantsMaleJa ? 128 : 205, engineHint: 'kokoro_wasm', kokoroVoice: kVoice };
    }
    const defaultVoice = DEFAULT_PIPER_VOICES[cleanLang] || DEFAULT_PIPER_VOICES.vi;
    if (voiceIdOverride) {
      return {
        voiceId: voiceIdOverride,
        fallbackVoiceId: defaultVoice,
        baseVoiceF0Hz: VOICE_BASE_F0_HZ[voiceIdOverride] || 180,
        engineHint: 'piper_wasm',
      };
    }
    const f0 = Number(timbreProfile?.medianF0Hz || 0);
    const genderHint = String(timbreProfile?.genderRegister || timbreProfile?.gender || '').toLowerCase();
    const wantsMale =
      (f0 >= 65 && f0 < 162) ||
      (!f0 && (genderHint.includes('male') && !genderHint.includes('female') || genderHint.includes('nam')));
    if (wantsMale && MALE_PIPER_VOICES[cleanLang]) {
      const maleId = MALE_PIPER_VOICES[cleanLang];
      return {
        voiceId: maleId,
        fallbackVoiceId: defaultVoice,
        baseVoiceF0Hz: VOICE_BASE_F0_HZ[maleId] || 124,
        engineHint: 'piper_wasm',
      };
    }
    return {
      voiceId: defaultVoice,
      fallbackVoiceId: defaultVoice,
      baseVoiceF0Hz: VOICE_BASE_F0_HZ[defaultVoice] || 195,
      engineHint: 'piper_wasm',
    };
  }
  const DEFAULT_MMS_MODELS = Object.freeze({
    vi: 'Xenova/mms-tts-vie',
    en: 'Xenova/mms-tts-eng',
    ko: 'Xenova/mms-tts-kor',
  });

  let _piperMod = null;
  let _piperLoading = null;
  const _downloadedPiperVoices = new Set();

  let _transformersMod = null;
  const _mmsPipelines = new Map();
  let _lastStatus = { ready: false, engine: 'none', voiceId: '', downloadedPct: 0 };
  // v203: Khóa FIFO tuần tự tuyệt đối cho Piper/MMS WASM trên Main Thread -> chấm dứt vĩnh viễn lỗi treo câu số 2!
  let _predictFifoMutex = Promise.resolve();

  function withOpfsLock(fn) {
    if (global.navigator?.locks?.request) {
      return global.navigator.locks.request('gd_piper_opfs_lock', fn);
    }
    return fn();
  }

  function normalizeTextForOfflineTts(rawText) {
    return String(rawText || '')
      .normalize('NFC')
      .replace(/[!！]{2,}/g, '!')
      .replace(/[?？]{2,}/g, '?')
      .replace(/\.{3,}/g, '…')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function decodeWavBlobToFloat32(blob) {
    const ab = await blob.arrayBuffer();
    if (NS.giongDangBrowserTransfer?.decodeAudioBlobToMono) {
      const dec = await NS.giongDangBrowserTransfer.decodeAudioBlobToMono(blob);
      if (dec?.samples?.length) return { samples: dec.samples, sampleRate: dec.sampleRate || 22050 };
    }
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return { samples: new Float32Array(0), sampleRate: 22050 };
    const ctx = new AudioCtx();
    try {
      const buf = await ctx.decodeAudioData(ab.slice(0));
      const ch = buf.getChannelData(0);
      const copy = new Float32Array(ch.length);
      copy.set(ch);
      return { samples: copy, sampleRate: buf.sampleRate || 22050 };
    } finally {
      try { await ctx.close(); } catch (_eC) {}
    }
  }

  async function loadPiperModule() {
    if (_piperMod) return _piperMod;
    if (_piperLoading) return _piperLoading;
    try {
      global.ort = global.ort || { env: { wasm: { numThreads: 1, simd: true, proxy: false, wasmPaths: ORT_WASM_PATHS } } };
      if (global.ort?.env?.wasm) {
        global.ort.env.wasm.numThreads = 1;
        global.ort.env.wasm.simd = true;
        global.ort.env.wasm.proxy = false;
        global.ort.env.wasm.wasmPaths = ORT_WASM_PATHS;
      }
    } catch (_eOrt) {}
    _piperLoading = import(PIPER_ESM_URL)
      .then((mod) => {
        _piperMod = mod?.default && typeof mod.default.predict === 'function' ? mod.default : mod;
        try {
          const ortObj = _piperMod?.ort || mod?.ort;
          if (ortObj?.env?.wasm) {
            ortObj.env.wasm.numThreads = 1;
            ortObj.env.wasm.simd = true;
            ortObj.env.wasm.proxy = false;
            ortObj.env.wasm.wasmPaths = ORT_WASM_PATHS;
          }
        } catch (_eO2) {}
        return _piperMod;
      })
      .catch((err) => {
        _piperLoading = null;
        throw err;
      });
    return _piperLoading;
  }

  async function ensurePiperVoiceDownloaded(lang = 'vi', onProgress = null, voiceIdOverride = '', timbreProfile = null) {
    const resolved = resolvePiperVoiceForProfile(lang, timbreProfile, voiceIdOverride);
    const voiceId = resolved.voiceId;
    const mod = await loadPiperModule();
    if (!mod || typeof mod.predict !== 'function') {
      throw new Error('Không nạp được thư viện đọc tiếng Việt trên máy.');
    }

    if (!_downloadedPiperVoices.has(voiceId)) {
      await withOpfsLock(async () => {
        let alreadyStored = false;
        try {
          if (typeof mod.stored === 'function') {
            const list = await mod.stored();
            if (Array.isArray(list) && list.includes(voiceId)) alreadyStored = true;
          }
        } catch (_eSt) {}

        if (!alreadyStored && typeof mod.download === 'function') {
          await mod.download(voiceId, (prog) => {
            const loaded = Number(prog?.loaded || 0);
            const total = Number(prog?.total || 0);
            const pct = total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 50;
            _lastStatus = { ready: false, engine: 'piper_wasm', voiceId, downloadedPct: pct };
            if (typeof onProgress === 'function') {
              const langName = LANG_DISPLAY_VI[lang] || 'đa ngôn ngữ';
              onProgress({
                pct,
                label: `📥 Đang tải gói đọc ${langName} ngoại tuyến — ${pct}% (chỉ tải 1 lần, dùng mãi mãi không cần mạng)...`,
              });
            }
          });
        }
        _downloadedPiperVoices.add(voiceId);
      });
    }
    _lastStatus = { ready: true, engine: 'piper_wasm', voiceId, downloadedPct: 100 };
    return { mod, voiceId, baseVoiceF0Hz: resolved.baseVoiceF0Hz, fallbackVoiceId: resolved.fallbackVoiceId };
  }

  let _kokoroTts = null;
  let _kokoroLoading = null;

  async function ensureKokoroReady(onProgress = null) {
    if (_kokoroTts) return _kokoroTts;
    if (_kokoroLoading) return _kokoroLoading;
    _kokoroLoading = (async () => {
      const mod = await import(KOKORO_ESM_URL);
      const KokoroTTS = mod?.KokoroTTS || mod?.default?.KokoroTTS;
      if (!KokoroTTS) throw new Error('Không nạp được gói đọc tiếng Nhật Kokoro ONNX.');
      _kokoroTts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (info) => {
          if (typeof onProgress === 'function' && info?.status === 'progress') {
            const pct = Math.min(99, Math.round(Number(info.progress || 0)));
            onProgress({ pct, label: `📥 Đang tải gói đọc tiếng Nhật ngoại tuyến (${pct}%) — chỉ tải 1 lần...` });
          }
        },
      });
      return _kokoroTts;
    })().catch((e) => {
      _kokoroLoading = null;
      throw e;
    });
    return _kokoroLoading;
  }

  async function ensureMmsPipeline(lang = 'vi', onProgress = null) {
    const modelId = DEFAULT_MMS_MODELS[lang];
    if (!modelId) {
      throw new Error(`Không có gói MMS dự phòng cho ngôn ngữ ${lang}.`);
    }
    if (_mmsPipelines.has(modelId)) return { pipe: _mmsPipelines.get(modelId), modelId };
    if (!_transformersMod) {
      _transformersMod = await import(TRANSFORMERS_ESM_URL);
      if (_transformersMod?.env) {
        _transformersMod.env.allowLocalModels = false;
        _transformersMod.env.useBrowserCache = true;
      }
    }
    const pipe = await _transformersMod.pipeline('text-to-speech', modelId, {
      dtype: 'q8',
      progress_callback: (info) => {
        if (typeof onProgress === 'function' && info?.status === 'progress') {
          const pct = Math.min(99, Math.round(Number(info.progress || 0)));
          _lastStatus = { ready: false, engine: 'mms_tts_wasm', voiceId: modelId, downloadedPct: pct };
          onProgress({
            pct,
            label: `📥 Đang tải gói đọc dự phòng (${pct}%) — chỉ tải 1 lần...`,
          });
        }
      },
    });
    _mmsPipelines.set(modelId, pipe);
    _lastStatus = { ready: true, engine: 'mms_tts_wasm', voiceId: modelId, downloadedPct: 100 };
    return { pipe, modelId };
  }

  async function predownloadOfflineModel(lang = 'vi', onProgress = null, timbreProfile = null) {
    try {
      const res = await ensurePiperVoiceDownloaded(lang, onProgress, '', timbreProfile);
      return { ok: true, engine: 'piper_wasm', voiceId: res.voiceId, baseVoiceF0Hz: res.baseVoiceF0Hz };
    } catch (errPiper) {
      try {
        const fallback = resolvePiperVoiceForProfile(lang, null, '').voiceId;
        const resFb = await ensurePiperVoiceDownloaded(lang, onProgress, fallback, null);
        return { ok: true, engine: 'piper_wasm', voiceId: resFb.voiceId, baseVoiceF0Hz: resFb.baseVoiceF0Hz };
      } catch (_eFb) {}
      try {
        const mms = await ensureMmsPipeline(lang, onProgress);
        return { ok: true, engine: 'mms_tts_wasm', voiceId: mms.modelId, baseVoiceF0Hz: 165 };
      } catch (errMms) {
        return {
          ok: false,
          reason: `Chưa tải được gói đọc ngoại tuyến (${errPiper?.message || errMms?.message || 'Lỗi mạng'}).`,
        };
      }
    }
  }

  /**
   * Tổng hợp 1 câu/đoạn văn bằng OSS Neural TTS 100% Offline trên trình duyệt (0 API Key!)
   * v207: Tự chọn giọng gốc Nam (vi_VN-25hours_single-low) hoặc Nữ (vi_VN-vais1000-medium) theo medianF0Hz!
   */
  function synthesizeSentenceOffline({ text, lang = 'vi', timbreProfile = null, voiceId: voiceIdOverride = '', targetSpeakerEmbedding = null, onProgress = null } = {}) {
    const runTask = async () => {
      const cleanLang = String(lang || 'vi');
      let cleanText = normalizeTextForOfflineTts(text);
      if (!cleanText) return { ok: false, errorCode: 'EMPTY_TEXT', reason: 'Đoạn văn trống.' };
      if (cleanLang === 'zh-TW') cleanText = convertTradToSimpForTts(cleanText);

      const resolved = resolvePiperVoiceForProfile(cleanLang, timbreProfile, voiceIdOverride);
      let synthOut = null;

      // Nhánh riêng cho Tiếng Nhật (`ja`): Kokoro-82M ONNX (jf_alpha / jm_kumo)
      if (resolved.engineHint === 'kokoro_wasm') {
        try {
          const tts = await ensureKokoroReady(onProgress);
          const audioObj = await tts.generate(cleanText, { voice: resolved.kokoroVoice || 'jf_alpha' });
          const arr = audioObj?.audio;
          const sr = Number(audioObj?.sampling_rate || 24000);
          if (arr && arr.length > 100) {
            synthOut = {
              ok: true,
              samples: arr instanceof Float32Array ? arr : new Float32Array(arr),
              sampleRate: sr,
              engine: 'kokoro_wasm',
              voiceId: resolved.voiceId,
              baseVoiceF0Hz: resolved.baseVoiceF0Hz,
            };
          }
        } catch (errJa) {
          return {
            ok: false,
            errorCode: 'JA_OFFLINE_UNAVAILABLE',
            reason: `Chưa nạp được gói đọc tiếng Nhật trên thiết bị (${errJa?.message || errJa}). Hãy nối Trạm PC QR hoặc Google Colab miễn phí để đọc tiếng Nhật giọng thật!`,
          };
        }
      }

      // Nhánh riêng cho Tiếng Hàn (`ko`): trực tiếp Xenova/mms-tts-kor (q8 ONNX)
      if (!synthOut && resolved.engineHint === 'mms_tts_wasm') {
        try {
          const { pipe, modelId } = await ensureMmsPipeline(cleanLang, onProgress);
          const out = await pipe(cleanText);
          const audioArr = out?.audio;
          const sr = Number(out?.sampling_rate || 16000);
          if (audioArr && audioArr.length > 100) {
            synthOut = {
              ok: true,
              samples: audioArr instanceof Float32Array ? audioArr : new Float32Array(audioArr),
              sampleRate: sr,
              engine: 'mms_tts_wasm',
              voiceId: modelId,
              baseVoiceF0Hz: resolved.baseVoiceF0Hz,
            };
          }
        } catch (errKo) {
          return {
            ok: false,
            errorCode: 'KO_OFFLINE_UNAVAILABLE',
            reason: `Chưa nạp được gói đọc tiếng Hàn trên thiết bị (${errKo?.message || errKo}).`,
          };
        }
      }

      // Tầng A: Piper VITS WASM (`vi`, `en`, `zh-CN`, `zh-TW`)
      if (!synthOut && resolved.engineHint === 'piper_wasm') {
        const tryVoices = resolved.voiceId !== resolved.fallbackVoiceId
          ? [resolved.voiceId, resolved.fallbackVoiceId]
          : [resolved.voiceId];
        for (let vIdx = 0; vIdx < tryVoices.length; vIdx += 1) {
          const candId = tryVoices[vIdx];
          try {
            const { mod, voiceId, baseVoiceF0Hz } = await ensurePiperVoiceDownloaded(cleanLang, onProgress, candId, timbreProfile);
            const wavBlob = await mod.predict({ text: cleanText, voiceId });
            if (wavBlob && wavBlob.size > 200) {
              const dec = await decodeWavBlobToFloat32(wavBlob);
              if (dec.samples && dec.samples.length > 100) {
                synthOut = { ok: true, samples: dec.samples, sampleRate: dec.sampleRate, engine: 'piper_wasm', voiceId, baseVoiceF0Hz };
                break;
              }
            }
          } catch (_ePiper) {
            // Thử giọng dự phòng tiếp theo hoặc rơi sang Tầng B (MMS nếu ngôn ngữ hỗ trợ)
          }
        }
      }

      // Tầng B: Transformers.js MMS-TTS (chỉ chạy đúng ngôn ngữ được hỗ trợ: vi / en / ko)
      if (!synthOut && DEFAULT_MMS_MODELS[cleanLang]) {
        try {
          const { pipe, modelId } = await ensureMmsPipeline(cleanLang, onProgress);
          const out = await pipe(cleanText);
          const audioArr = out?.audio;
          const sr = Number(out?.sampling_rate || 16000);
          if (audioArr && audioArr.length > 100) {
            const f32 = audioArr instanceof Float32Array ? audioArr : new Float32Array(audioArr);
            synthOut = { ok: true, samples: f32, sampleRate: sr, engine: 'mms_tts_wasm', voiceId: modelId, baseVoiceF0Hz: 165 };
          }
        } catch (errMms) {
          return {
            ok: false,
            errorCode: 'OFFLINE_WASM_ERROR',
            reason: `Trình duyệt này chưa hỗ trợ đọc ngoại tuyến: ${errMms?.message || errMms}`,
          };
        }
      }

      if (!synthOut) {
        return { ok: false, errorCode: 'EMPTY_AUDIO', reason: 'Gói đọc ngoại tuyến không tạo ra âm thanh.' };
      }

      // v211: Tiền đồng bộ cao độ F0 (WSOLA) về đúng giọng thật của người dùng TRƯỚC khi đưa vào OpenVoice v2 `dest_tone`!
      if (targetSpeakerEmbedding && targetSpeakerEmbedding.length >= 256 && NS.giongDangOpenVoiceOnnx?.convertToneColor) {
        try {
          let vcInput = synthOut.samples;
          let pitchKey = 'p0';
          const dsp = NS.giongDangPureDsp;
          const targetF0 = Number(timbreProfile?.medianF0Hz || 0);
          const baseF0 = Number(synthOut.baseVoiceF0Hz || 195);
          if (targetF0 >= 75 && targetF0 <= 330 && baseF0 >= 75 && typeof dsp?.pitchShiftWsola === 'function') {
            const preShiftSt = Math.max(-5.5, Math.min(5.5, (12 * Math.log2(targetF0 / baseF0)) * 0.88));
            if (Math.abs(preShiftSt) >= 0.45) {
              vcInput = dsp.pitchShiftWsola(synthOut.samples, synthOut.sampleRate, preShiftSt, { maxSemitones: 5.5 });
              pitchKey = `p${Math.round(preShiftSt * 10)}`;
            }
          }
          const vc = await NS.giongDangOpenVoiceOnnx.convertToneColor(
            vcInput,
            synthOut.sampleRate,
            targetSpeakerEmbedding,
            {
              sourceVoiceId: synthOut.voiceId ? `${synthOut.voiceId}_${pitchKey}` : '',
              tau: 0.30,
              onProgress,
            }
          );
          if (vc?.ok && vc.samples?.length > 100) {
            return {
              ...synthOut,
              samples: vc.samples,
              sampleRate: vc.sampleRate,
              engine: `${synthOut.engine}+openvoice_v2_onnx`,
              isCloned: true,
              neuralToneConverted: true,
            };
          }
        } catch (eVc) {
          try { console.warn('[GiongDang MainThread] OpenVoice v2 fallback:', eVc?.message || eVc); } catch (_eL) {}
        }
      }

      return { ...synthOut, isCloned: false, neuralToneConverted: false };
    };

    const queued = _predictFifoMutex.then(runTask, runTask);
    _predictFifoMutex = queued.catch(() => {});
    return queued;
  }

  async function isVoiceCached(lang = 'vi') {
    const voiceId = DEFAULT_PIPER_VOICES[lang] || DEFAULT_PIPER_VOICES.vi;
    if (_downloadedPiperVoices.has(voiceId)) return true;
    try {
      const mod = await loadPiperModule();
      if (typeof mod?.stored === 'function') {
        const list = await mod.stored();
        if (Array.isArray(list) && list.includes(voiceId)) {
          _downloadedPiperVoices.add(voiceId);
          return true;
        }
      }
    } catch (_e) {}
    return false;
  }

  const api = Object.freeze({
    PIPER_ESM_URL,
    TRANSFORMERS_ESM_URL,
    DEFAULT_PIPER_VOICES,
    MALE_PIPER_VOICES,
    VOICE_BASE_F0_HZ,
    DEFAULT_MMS_MODELS,
    resolvePiperVoiceForProfile,
    normalizeTextForOfflineTts,
    predownloadOfflineModel,
    synthesizeSentenceOffline,
    isVoiceCached,
    getStatus: () => ({ ..._lastStatus }),
  });

  NS.giongDangOfflineWasm = api;
  global.NoirGiongDangOfflineWasm = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
