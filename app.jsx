import { useState, useEffect, useLayoutEffect, useRef, memo } from 'react';
import { createRoot } from 'react-dom/client';

const baseFreqs = [
  261.63, 277.18, 293.66, 311.13, 329.63, 349.23,
  369.99, 392.00, 415.30, 440.00, 466.16, 493.88
];
const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const rootNames = ["C", "C# / Db", "D", "D# / Eb", "E", "F", "F# / Gb", "G", "G# / Ab", "A", "A# / Bb", "B"];
const currentLayout = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const EPSILON = 0.001;
// 最低八度相對於 C4 的位移：1、2 個八度時最低音為 C4，3 個八度時最低音為 C3
const getLowestOctaveOffset = (count) => (count >= 3 ? -1 : 0);
// 中心鍵：最高音的 C（比最內圈再高一個八度）。1 個八度為 C5，2、3 個八度為 C6
const CENTER_NOTE_ID = 100;
// 琴鍵編號 noteIndex = 圈數 * 12 + n，n 是琴鍵固定在木碗上的位置（0–11），琴鍵會隨整個碗一起轉動。
// root：根音的半音數（0–11）。第 n 號鍵的音高是「根音往上 n 個半音」，數字 n 就是這個音程。
// 超過 B 的位置升高一個八度，讓根音成為每一圈最低的音，音高沿圓周連續往上。
const getNoteFreq = (noteIndex, count, root = 0) => {
  const offset = getLowestOctaveOffset(count);
  // 中心鍵：根音的高八度
  if (noteIndex === CENTER_NOTE_ID) return baseFreqs[0] * Math.pow(2, count + offset) * Math.pow(2, root / 12);
  const n = noteIndex % 12;
  const j = (n + root) % 12;
  const wrapOctave = n + root >= 12 ? 1 : 0;
  return baseFreqs[j] * Math.pow(2, Math.floor(noteIndex / 12) + offset + wrapOctave);
};

const scaleData = {
  none: [],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  blues: [0, 3, 5, 6, 7, 10],
  pentatonic: [0, 2, 4, 7, 9],
  wholeTone: [0, 2, 4, 6, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11],     // 上行形式
  okinawan: [0, 4, 5, 7, 11],               // 沖繩（琉球）音階：C E F G B
  hirajoshi: [0, 2, 3, 7, 8],               // 平調子：C D Eb G Ab
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10]  // C Db E F G Ab Bb
};

// ── 介面語言：英文／中文二選一。所有介面文字都集中在這裡 ──
const STRINGS = {
  en: {
    learningTools: 'Appearance', octaves: 'Octaves', noteNames: 'Note Names', rotateView: 'Rotate & View',
    sustain: 'Sustain', scale: 'Scale', scaleMore: ' Markers', colon: ':',
    beta: 'Beta', betaTip: 'This feature is still being tested',
    rootAria: 'Root: long-press, then rotate the disc, or fine-tune with the arrow keys',
    language: 'Language',
    midiOut: 'MIDI Out', midiPort: 'Send to', midiInternal: 'Also play built-in sound',
    midiUnsupported: 'This browser can\u2019t send MIDI. Desktop Chrome or Edge can.',
    midiDenied: 'MIDI access was blocked. It may not be allowed on this page; the downloaded file opened in Chrome works.',
    midiNone: 'No MIDI destination found. On a Mac, turn on the IAC Driver in Audio MIDI Setup.',
    helpAria: 'How to play & about', introTitle: 'How to play', introStart: 'Start playing', introClose: 'Close',
    tabPlay: 'How to play', tabAbout: 'About',
    about: [
      { h: 'What is this', p: ['Modulo-12 is a circular instrument. The twelve notes of the octave are spaced evenly around a wheel, so the same interval is always the same distance apart. Instead of learning theory first, you can play by your sense of how far apart the notes are.'] },
      { h: 'Why it exists', p: ['It was made by someone who often hears music in their head but never found a way in. On a piano, every key change means learning new hand shapes. Here, a shape always sounds the same, wherever you start.'] },
      { h: 'A little theory (for teachers and the curious)', p: [
        'Each number is how many half steps a note is from the starting note. Neighbouring segments are one half step apart, and one full turn is an octave.',
        'The same shape always sounds like the same relationship. Pressing 0, 4 and 7 together gives a major chord; 0, 3 and 7 gives a minor chord. Change the starting note and the shape stays the same; only the overall pitch moves. This is what isomorphic means.',
        '0 and 7 are a perfect fifth, the most stable sound after the octave. Segments directly opposite each other, such as 0 and 6, are a tritone, often heard as the most restless interval.',
        'Turn on Scale Markers to see each scale as a shape.'] },
      { h: 'For people who want to build on it', p: ['This is a single web page: a React interface with every sound synthesized live in Web Audio, with no recorded samples. The source code is on GitHub. You are welcome to study it, modify it, or use it as a reference for a physical instrument. Please keep the SONORBIS credit; the LICENSE file in the repository has the details.', 'SONORBIS is designing a physical version of Modulo-12. The 3D models will be released as open source soon, and you are welcome to help build it. Stay tuned.'] }
    ],
    introLines: [
      'Tap any segment to hear it, or hold several at once for a chord. The number on each segment is how many half steps that note is from the starting note.',
      'To change the starting note (the root), press and hold the small dot at the top of the wheel, then drag around it. Let go, and the wheel turns itself back.',
      'The bar at the bottom adds sustain, marks a scale, or adds octaves. The panel on the left can show note names.',
      'No sound? Check that your device isn\u2019t on silent and the volume is up.'
    ],
    scales: {
      none: 'None', major: 'Major', minor: 'Natural Minor', blues: 'Blues', pentatonic: 'Pentatonic', wholeTone: 'Whole Tone',
      harmonicMinor: 'Harmonic Minor', melodicMinor: 'Melodic Minor', okinawan: 'Okinawan', hirajoshi: 'Hirajoshi', phrygianDominant: 'Phrygian Dominant'
    },
    groups: {
      majorMinor: 'Major & Minor', pentaBlues: 'Pentatonic & Blues',
      nonWestern: "Non-Western — I don't like this categorization, but I haven't found a fix yet", other: 'Other'
    }
  },
  zh: {
    learningTools: '外觀', octaves: '八度數', noteNames: '顯示音名', rotateView: '轉動與視角',
    sustain: '延音', scale: '音階', scaleMore: '標記', colon: '：',
    beta: '測試中', betaTip: '此功能仍在測試中',
    rootAria: '根音：長按後旋轉圓盤，或用方向鍵微調',
    language: '語言',
    midiOut: 'MIDI 輸出', midiPort: '輸出到', midiInternal: '同時播放內建聲音',
    midiUnsupported: '這個瀏覽器無法送出 MIDI，電腦版的 Chrome 或 Edge 可以。',
    midiDenied: '無法取得 MIDI 權限。這個頁面環境可能不允許，下載後用 Chrome 開啟的檔案可以使用。',
    midiNone: '找不到可以輸出的 MIDI 裝置。Mac 可以在「音訊 MIDI 設定」裡開啟 IAC 驅動程式。',
    helpAria: '怎麼玩與關於', introTitle: '怎麼玩', introStart: '開始演奏', introClose: '關閉',
    tabPlay: '怎麼玩', tabAbout: '關於',
    about: [
      { h: '這是什麼', p: ['Modulo-12 是一個環形的樂器。一個八度的十二個音平均排成一圈，同樣的音程，在圓上永遠是同樣的距離。不必先學樂理，靠著對音程遠近的感覺，就能更直覺地彈出來。'] },
      { h: '為什麼做這個', p: ['做這個樂器的人，自己就是腦中常有聲音、卻一直不得其門而入的人。在鋼琴上，每換一個調，手的形狀就要重新學；在這裡，同一個形狀從哪裡開始都是同樣的聲音。'] },
      { h: '一點樂理（給老師與好奇的人）', p: [
        '每一格的數字，是這個音和起始音相差幾個半音。相鄰兩格差一個半音，繞一圈是一個八度。',
        '同樣的形狀，永遠是同樣的關係：同時按 0、4、7 是大三和弦，0、3、7 是小三和弦。換了起始音，形狀不變，只是整體變高或變低，這就是「同構」。',
        '0 和 7 是完全五度，是八度之外最穩定的聲音；圓上正對面的兩格（例如 0 和 6）是三全音，常被聽成最不安定的聲音。',
        '打開「音階標記」，可以看到每個音階在圓上的形狀。'] },
      { h: '給想一起開發的人', p: ['這是一個單一網頁：介面用 React 寫成，所有聲音都用 Web Audio 即時合成，沒有任何錄好的音檔。原始碼放在 GitHub 上，歡迎研究、修改，或拿來當實體樂器的參考；使用與修改時請保留 SONORBIS 的署名，詳細條件見程式碼庫裡的 LICENSE 檔案。', 'SONORBIS 正在設計 Modulo-12 的實體版，不久後會開源 3D 模型，歡迎加入打造。敬請期待。'] }
    ],
    introLines: [
      '點任何一格就會發出聲音，也可以同時按住好幾格。格子上的數字，是這個音和起始音相差幾個半音。',
      '想換起始音（根音）：長按圓盤上方的小圓點，再沿著圓盤轉動。放開後，圓盤會自己轉回來。',
      '下方的控制列可以打開延音、標出音階、增加八度；左側面板可以顯示音名。',
      '沒有聲音？可以看看裝置是不是開了靜音，或音量太小。'
    ],
    scales: {
      none: '不顯示', major: '大調', minor: '自然小調', blues: '藍調', pentatonic: '五聲音階', wholeTone: '全音音階',
      harmonicMinor: '和聲小調', melodicMinor: '旋律小調', okinawan: '沖繩音階', hirajoshi: '平調子', phrygianDominant: '弗里幾亞屬音'
    },
    groups: {
      majorMinor: '大小調', pentaBlues: '五聲音階與藍調',
      nonWestern: '非西方音階——我不太喜歡這個分類方式，但還沒找到更好的辦法', other: '其他'
    }
  }
};
// 第一次開啟時依瀏覽器語言決定（中文系統 → 中文，其他 → 英文）；之後記住使用者自己的選擇
const LANG_KEY = 'sonorbis-lang';
const MIDI_OUT = false;                                   // 左側面板的「MIDI 輸出」：按下的音同時送出 MIDI（音符開始／結束，通道 1，力度 100）；true 顯示、false 隱藏
const MIDI_PORT_KEY = 'sonorbis-midi-port';              // 記住上次選的 MIDI 輸出裝置
const freqToMidi = (f) => Math.max(0, Math.min(127, Math.round(69 + 12 * Math.log2(f / 440))));
const INTRO_KEY = 'sonorbis-intro-seen';                 // 第一次開啟時顯示「怎麼玩」；看過（按開始或關閉）就記住，之後只在按右上角「?」時出現
const SHOW_INTRO = true;                                 // 改成 false 就不顯示「怎麼玩」說明卡與「?」按鈕
const detectLang = () => {
  try { const v = localStorage.getItem(LANG_KEY); if (v === 'en' || v === 'zh') return v; } catch (e) { /* 讀不到就依瀏覽器語言 */ }
  const nav = (typeof navigator !== 'undefined' && ((navigator.languages && navigator.languages[0]) || navigator.language)) || 'en';
  return /^zh/i.test(nav) ? 'zh' : 'en';
};

// 下拉選單的分組與順序
const scaleGroups = [
  { id: null, keys: ['none'] },
  { id: 'majorMinor', keys: ['major', 'minor', 'harmonicMinor', 'melodicMinor'] },
  { id: 'pentaBlues', keys: ['pentatonic', 'blues'] },
  { id: 'nonWestern', keys: ['okinawan', 'hirajoshi', 'phrygianDominant'] },
  { id: 'other', keys: ['wholeTone'] },
];

// 「仍在測試中」的 Beta 標籤
const BetaBadge = ({ t }) => (
  <span data-beta title={t.betaTip} className="px-1.5 py-0.5 rounded text-[9px] leading-none font-bold tracking-widest text-[#c9ab73] bg-[#8a6d3b]/25 border border-[#8a6d3b]/70">{t.beta}</span>
);

// 左右滑動的開關列：標籤在左、滑動開關在右（OFF 時圓鈕在左，ON 時圓鈕滑到右並變成銅色）
const ToggleRow = ({ label, checked, onChange }) => (
  <button type="button" role="switch" aria-checked={checked} onClick={onChange}
    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-[13px] font-normal font-['Jura'] transition-all mb-3 border bg-neutral-800/80 ${checked ? 'text-white border-[#8a6d3b]/70' : 'text-neutral-400 border-neutral-700/50 hover:text-white hover:border-neutral-500'}`}
  >
    <span className="text-left leading-tight">{label}</span>
    <span className={`relative shrink-0 w-11 h-6 rounded-full transition-colors duration-200 ${checked ? 'bg-[#8a6d3b]' : 'bg-neutral-600'}`}>
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-neutral-100 shadow transition-transform duration-200 ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
    </span>
  </button>
);

// 旋轉的時間與緩動（碗、數字、顯示音名共用同一組，所以永遠同步）
const ROOT_MS = (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 1 : 600;
const ROOT_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const OCTAVES_IN_BAR = true;                                 // 八度數的切換（1／2／3）放在畫面下方控制列、延音與音階旁邊；空間不夠時面板自動換成兩行（八度在上）；改成 false 就回到左側面板裡
const ALIGN_REVERSE = true;                                 // 轉回根音置頂的方向與拖曳的方向相反（順時針撥出去就逆時針轉回）；改成 false 就是走最短路徑
const ALIGN_LINEAR = true;                                  // 自動轉回根音置頂時用固定角速度（像轉盤電話的調速器）；改成 false 就回到先快後慢的緩動
// 旋轉選定根音後「自動轉回根音置頂」：角速度固定（平均每秒 40°），轉得越遠花的時間越久；加減速曲線不變，所以不同角度的速度變化完全一樣
const PULSE_DEG = 6;                                        // 轉回時每轉過幾度響一記脈衝：= 角速度 ÷ 10，維持每秒 10 次
const ALIGN_DEG_PER_S = 60, ALIGN_MIN_MS = 500;   // 轉回的角速度（°/s）；最短時間 = 30° ÷ 角速度，所以每個距離的角速度都一樣
const alignDuration = (deg) => ROOT_MS <= 1 ? 1 : Math.max(ALIGN_MIN_MS, Math.round(Math.abs(deg) / ALIGN_DEG_PER_S * 1000));
// 顯示音名：每個音名永遠貼在自己的音上（C 永遠是 C），不會重新標示、也沒有淡入淡出。
// 預設狀態下（根音置頂關閉）角度固定為 0：C 在 12 點，換根音時音名完全不動。
// 只有「根音置頂」開啟時，音名環才會跟整個碗一起剛體旋轉（angle 變動）；
// 此時角度直接讀取 driverRef（一個與碗共用同一組 CSS 動畫的空群組）目前的旋轉角，音名與碗永遠同步，
// 並依畫面上的角度重算每個名字的外推距離，轉動中也不會超出自動符合螢幕預留的邊界（文字保持正立）。
const NameRing = memo(function NameRing({ angle, visible, bowlRadius, tilted, driverRef, ms }) {
  const cur = useRef(angle);                            // 目前畫面上的音名環角度（動畫中逐格更新）
  const els = useRef([]);
  const [, settle] = useState(0);
  // 音名字級 15，與木碗外緣保持 5.5 單位間隙；依螢幕上的角度以文字外框的半寬／半高沿徑向外推，整體不超出自動符合螢幕留出的 30 單位邊界
  const fs = 15, gap = 5.5;
  const place = (pc, deg) => {
    const label = noteNames[pc];
    const a = ((pc * 30 + deg) - 90) * Math.PI / 180;
    const halfW = 0.31 * fs * label.length, halfH = 0.36 * fs;
    const R = bowlRadius + gap + Math.abs(Math.cos(a)) * halfW + Math.abs(Math.sin(a)) * halfH;
    return { label, x: R * Math.cos(a), y: R * Math.sin(a) + 0.35 * fs };
  };
  // 用 useLayoutEffect：與碗的旋轉在同一個提交內開始（計時器觸發的更新不會被延後到下一個畫面格，音名才不會慢半拍）
  useLayoutEffect(() => {
    if (cur.current === angle) return undefined;
    const from = cur.current;                           // 動畫被打斷時，從目前畫面上的位置接續
    const t0 = performance.now();
    let raf = 0;
    const readAngle = () => {
      const el = driverRef.current;
      if (!el) return angle;
      const m = new DOMMatrix(getComputedStyle(el).transform);
      const a = Math.atan2(m.b, m.a) * 180 / Math.PI;
      return a + 360 * Math.round(((from + angle) / 2 - a) / 360);   // 還原成累積角度（單次轉動不超過 180°）
    };
    const step = (now) => {
      let a = readAngle();
      if (now - t0 > ms + 400 || Math.abs(a - angle) < 0.02) a = angle;
      cur.current = a;
      // 直接寫入 DOM（不經過 React 重繪），音名與碗在同一個畫面格內更新，不會慢半拍
      for (let pc = 0; pc < 12; pc++) { const el = els.current[pc]; if (el) { const { x, y } = place(pc, a); el.setAttribute('x', x); el.setAttribute('y', y); } }
      if (a !== angle) raf = requestAnimationFrame(step); else settle(v => v + 1);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [angle]);

  return (
    <g className="pointer-events-none" data-name-ring={visible ? 'on' : 'off'}
       style={{ opacity: visible ? 0.9 : 0, visibility: visible ? 'visible' : 'hidden', transition: visible ? 'opacity 0.25s' : 'opacity 0.25s, visibility 0s linear 0.25s', transformStyle: tilted ? 'preserve-3d' : 'flat' }}>
      {Array.from({ length: 12 }, (_, pc) => {
        const { label, x, y } = place(pc, cur.current);
        return (
          <text key={pc} ref={(el) => { els.current[pc] = el; }} x={x} y={y} data-note-name={label} data-pc={pc}
            style={tilted ? { transform: 'translateZ(0.2px)' } : undefined}
            textAnchor="middle" fill="#8c3a1c" fontSize={fs} fontWeight="500"
            className="pointer-events-none select-none drop-shadow-[0_15px_12px_rgba(0,0,0,0.9)]">{label}</text>
        );
      })}
    </g>
  );
});

// DIALTONE-BEGIN
// 電話撥號音（北美標準 350 Hz + 440 Hz 兩個正弦波疊加）：長按觸發根音設定時開始持續發聲。回傳停止函式 stop(at?)；音量偏低，開頭結尾各有短漸變避免爆音
const DIALTONE_PHONE_BAND = false;                         // 撥號音加上電話聽筒的頻寬限制（約 300–3400 Hz）與一點點失真，聽起來像「話筒裡的聲音」；改成 false 就是乾淨的正弦波
const DIALTONE_STOP_ON_ROTATE = true;                     // 一開始轉動根音（轉過約 2°）撥號音就停止，不等放開手指；改成 false 就是持續到手指離開（再依下一項決定何時切掉）
const DIALTONE_UNTIL_PULSE = true;                        // 放開手指後，撥號音持續到轉盤轉回時的「第一個脈衝」才切掉（真實電話的行為）；改成 false 就是放開手指立刻停
const DIALTONE_LEVEL = 0.035;                              // 撥號音整體音量（刻意比經過各個音的正弦音小，轉動時才聽得清楚）
const DIALTONE_MAKEUP = 1.0;                              // 濾波後的音量補償（與乾淨正弦波的整體響度對齊）
const startDialTone = (ctx) => {
  const t = ctx.currentTime, g = ctx.createGain(), pre = ctx.createGain();
  const oscs = [350, 440].map((f) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(pre); o.start(t); return o; });
  const nodes = [pre];
  if (DIALTONE_PHONE_BAND) {
    pre.gain.value = 0.5;
    const sh = ctx.createWaveShaper(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(5 * x) / Math.tanh(5); } sh.curve = curve;   // 輕微的軟削波：產生泛音，像碳粒麥克風／小喇叭的質地
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300; hp.Q.value = 0.9;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400; lp.Q.value = 0.8;
    pre.connect(sh); sh.connect(hp); hp.connect(lp); lp.connect(g); nodes.push(sh, hp, lp);
  } else { pre.gain.value = 1; pre.connect(g); }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(DIALTONE_LEVEL * (DIALTONE_PHONE_BAND ? DIALTONE_MAKEUP : 1), t + 0.02); g.connect(ctx.destination);
  let stopped = false;
  return (at) => {                                          // at：預排的音訊時刻（例如第一個脈衝的時間）；沒給就是現在
    if (stopped) return; stopped = true;
    const n = at === undefined ? ctx.currentTime : Math.max(at, ctx.currentTime); g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value > 0.0001 ? DIALTONE_LEVEL * (DIALTONE_PHONE_BAND ? DIALTONE_MAKEUP : 1) : 0.0001, n); g.gain.linearRampToValueAtTime(0.0001, n + 0.03);
    oscs.forEach((o) => { try { o.stop(n + 0.04); } catch (e) { /* 已經停了 */ } });
    setTimeout(() => { try { g.disconnect(); nodes.forEach((x) => x.disconnect()); } catch (e) { /* 已經斷開 */ } }, Math.max(0, (n - ctx.currentTime) * 1000) + 120);
  };
};
// DIALTONE-END
// ROTARY-BEGIN
// 轉盤式電話（rotary dial）音效，要整個關掉只要把 ROTARY_SFX 改成 false：
//  1. 拖曳設定根音時，每經過一個半音（30°）響一聲：預設是那個音的純正弦波（ROTARY_STEP_SINE），也可以改回帶音高的「喀」
//  2. 放開後自動回到根音置頂的那段，像轉盤自己轉回去：調速器的嗡嗡聲 + 每 PULSE_DEG 度一記的脈衝「嗒」（每秒 10 次，和真的撥號脈衝一樣），到位時一聲低沉的機件碰撞
const ROTARY_SFX = true;
const rotaryNoise = (ctx) => {
  if (!rotaryNoise.buf || rotaryNoise.rate !== ctx.sampleRate) {
    const len = Math.floor(ctx.sampleRate * 1.0), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    rotaryNoise.buf = buf; rotaryNoise.rate = ctx.sampleRate;
  }
  return rotaryNoise.buf;
};
const rotaryTick = (ctx, at, level, freq, q, dur) => {   // 一記乾脆的機械「喀」：帶通雜訊短脈衝
  const src = ctx.createBufferSource(); src.buffer = rotaryNoise(ctx); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.0008); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(bp); bp.connect(g); g.connect(ctx.destination); src.start(at, Math.random() * 0.5); src.stop(at + dur + 0.02);
};
const rotaryThunk = (ctx, at, level, freq, dur, glide = 0.6) => {     // 低頻「咚」：機件撞到止擋
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(freq * glide, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + dur + 0.02);
};
const ROTARY_PULSE_REAL = true;                           // 脈衝用較真實的質地：接點「斷開」的乾脆聲 + 簧片短餘響 + 膠木外殼低頻，約 61 ms 後再有一記較弱的「接通」；改成 false 就回到單純的雜訊短爆
const ROTARY_PULSE_MAKE = false;                          // 每個脈衝是否在約 61 ms 後再加一記較弱的「接通」；false = 每個脈衝只有「斷開」一記（點擊減半，節奏仍是 10 次/秒）；true = 兩記
const ROTARY_FINE_RATCHET = false;                         // 撥動時加上連續細密的棘輪聲（每 5° 一記），半音位置仍是較重的一記；改成 false 就只剩每個半音一記
const ROTARY_HOME_CLICK = true;                           // 到位的聲音：輕而乾的「喀」+ 約 14 ms 後一記更輕的回彈 + 三記越來越輕的彈簧顫動（全是寬頻雜訊短爆，聽起來像機件碰撞）；改成 false 就是較重的「喀＋咚」
const rotaryRing = (ctx, at, level, freq, dur) => {       // 簧片餘響：極短的衰減正弦
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.0008); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + dur + 0.01);
};
const rotaryPulse = (ctx, at, withMake) => {              // 一個撥號脈衝（脈衝彈簧接點）：斷開較強，接通較弱
  if (!ROTARY_PULSE_REAL) { rotaryTick(ctx, at, 0.16, 2100, 3, 0.008); return; }
  const j = 0.96 + Math.random() * 0.08;
  rotaryTick(ctx, at, 0.14, 2400 * j, 3, 0.007); rotaryRing(ctx, at, 0.045, 2050 * j, 0.016); rotaryThunk(ctx, at, 0.05, 230, 0.028);
  if (withMake && ROTARY_PULSE_MAKE) { const m = at + 0.061; rotaryTick(ctx, m, 0.07, 1900 * j, 3, 0.006); rotaryRing(ctx, m, 0.02, 1650 * j, 0.012); rotaryThunk(ctx, m, 0.025, 200, 0.02); }   // 10 次/秒、斷開約 61 ms
};
const rotaryFine = (ctx, at) => rotaryTick(ctx, at, 0.1 + Math.random() * 0.04, 3000 * (0.94 + Math.random() * 0.12), 3.2, 0.005);   // 細密棘輪：乾而輕的一記「噠」
const ROTARY_STEP_PITCHED = true;                         // 轉動根音時，經過哪個音，那一記「喀」就帶著那個音的音高（共振與低頻都對準該音；質地仍是同一記喀）；改成 false 就是每次音高隨機微變的「喀」
const ROTARY_HOME_PITCH = 0.12;                           // 到位的聲音整體音高倍率（越小越低沉；0.12 明顯比轉回時的脈衝「嗒」低，1 最高最清脆）
const rotaryHome = (ctx, at, pitch = ROTARY_HOME_PITCH) => {   // 轉盤回到原位：金屬件輕輕碰到止擋，彈簧微微顫動。全部用寬頻的雜訊短爆（沒有純音的衰減正弦，那會聽成水滴聲）
  if (!ROTARY_HOME_CLICK) { rotaryTick(ctx, at, 0.5, 1300, 1.4, 0.02); rotaryThunk(ctx, at, 0.3, 150, 0.07); return; }
  const P = pitch;
  rotaryTick(ctx, at, 0.3, 2300 * P, 1.6, 0.009);                                         // 喀：寬頻、乾而短
  rotaryTick(ctx, at, 0.03, 5200 * Math.sqrt(P) * 0.75, 0.8, 0.003);                              // 高頻的瞬間「嗒」，讓它像金屬碰撞
  rotaryTick(ctx, at, 1.0, 85, 1.1, 0.05);                                              // 機身的悶響（雜訊，不是有音高的「咚」）
  rotaryTick(ctx, at + 0.014, 0.08, 1850 * P, 1.0, 0.004);                                 // 輕微回彈
  [[0.027, 0.04, 2250], [0.037, 0.022, 2900], [0.045, 0.012, 1900]].forEach(([dt, lv, f]) => rotaryTick(ctx, at + dt, lv, f * P, 1.0, 0.004));   // 彈簧顫動：三記越來越輕的小碰撞
};
const ROTARY_STEP_SINE = true;                             // 轉動根音時，經過哪個音就發出那個音（C4–B4）的純正弦波，不再有「喀」；改成 false 就回到帶音高的「喀」（轉盤質地）
const ROTARY_SINE_LEVEL = 0.08, ROTARY_SINE_SEC = 0.22;    // 正弦音量與長度（短促起音、慢慢衰減，連續轉過幾個音時會自然疊在一起）
const rotarySine = (ctx, pc) => {
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = baseFreqs[pc];
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(ROTARY_SINE_LEVEL, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + ROTARY_SINE_SEC);
  o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + ROTARY_SINE_SEC + 0.02);
};
const rotaryStepClick = (ctx, pc) => {                    // 撥過一個數字孔；pc：經過的音（0 = C … 11 = B）
  if (ROTARY_STEP_SINE && pc !== undefined) { rotarySine(ctx, pc); return; }
  if (ROTARY_STEP_PITCHED && pc !== undefined) {
    const t = ctx.currentTime, f = baseFreqs[pc];            // baseFreqs 是 C4–B4；高頻共振取第 7 八度（約 2.1–4 kHz）、次要共振低一個八度、低頻「咚」取第 3 八度（約 130–247 Hz）
    rotaryTick(ctx, t, 0.5, f * 8, 3.0, 0.012); rotaryTick(ctx, t + 0.022, 0.22, f * 4, 3.0, 0.01); rotaryThunk(ctx, t, 0.18, f / 2, 0.03, 0.97);   // 帶音高的「咚」幾乎不下滑（下滑太多，聽起來會比該音低好幾個半音）
    return;
  }
  const t = ctx.currentTime, j = 0.92 + Math.random() * 0.16;
  rotaryTick(ctx, t, 0.5, 2600 * j, 2.2, 0.012); rotaryTick(ctx, t + 0.022, 0.22, 1900 * j, 2.4, 0.01); rotaryThunk(ctx, t, 0.12, 190 * j, 0.03);
};
// WHIRR-BEGIN
// 調速器（governor）的嗡鳴：齒輪組咬合的規律顆粒（約 160 Hz 的脈衝列，每齒力道與位置略有抖動）＋一點雜訊，經三個共振（機殼低頻、齒輪中頻、高頻細鳴）塑形，再疊一個約 11 Hz 的輕微起伏（調速器每轉一圈的偏心）
const WHIRR_LEVEL = 0.03;                                  // 嗡鳴音量
const governorBuf = (ctx) => {
  if (!governorBuf.buf || governorBuf.rate !== ctx.sampleRate) {
    const len = Math.floor(ctx.sampleRate), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), TEETH = 160, tail = Math.max(2, Math.floor(ctx.sampleRate * 0.0018));
    for (let k = 0; k < TEETH; k++) {
      const pos = Math.max(0, Math.floor((k + (Math.random() - 0.5) * 0.06) * len / TEETH)), amp = 0.75 + Math.random() * 0.5;
      for (let n = 0; n < tail * 5 && pos + n < len; n++) d[pos + n] += amp * Math.exp(-n / tail);
    }
    let pk = 0; for (let n = 0; n < len; n++) { d[n] += (Math.random() * 2 - 1) * 0.12; pk = Math.max(pk, Math.abs(d[n])); }
    for (let n = 0; n < len; n++) d[n] /= pk;
    governorBuf.buf = buf; governorBuf.rate = ctx.sampleRate;
  }
  return governorBuf.buf;
};
const governorWhirr = (ctx, t0) => {                      // 回傳 { out: 輸出增益節點, stop(t) }
  const src = ctx.createBufferSource(); src.buffer = governorBuf(ctx); src.loop = true;
  const mix = ctx.createGain(), am = ctx.createGain(); am.gain.value = 0.88;
  [[260, 3, 1.0], [900, 4, 0.7], [2300, 5, 0.3]].forEach(([f, q, a]) => { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const gg = ctx.createGain(); gg.gain.value = a; src.connect(bp); bp.connect(gg); gg.connect(mix); });
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 11; lg.gain.value = 0.12; lfo.connect(lg); lg.connect(am.gain);
  const out = ctx.createGain(); out.gain.value = 0.0001; mix.connect(am); am.connect(out);
  src.start(t0); lfo.start(t0);
  return { out, src, stop: (t) => { try { src.stop(t); lfo.stop(t); } catch (e) { /* 已停止 */ } } };
};
// WHIRR-END
const startRotaryReturn = (ctx, { ms, read, to, onFirstPulse }) => {     // 轉盤自己轉回去：聲音跟著畫面上實際的轉動走（每個畫面格讀一次角度）；角速度固定，所以嗡鳴音高、音量與脈衝節奏都固定，轉到位的同一格就撞止擋
  const t0 = ctx.currentTime, wall0 = performance.now();
  const W = governorWhirr(ctx, t0), g = W.out; g.connect(ctx.destination);
  let firstPulse = false; const firstAt = (at) => { if (!firstPulse) { firstPulse = true; if (onFirstPulse) onFirstPulse(at); } };   // 第一個脈衝出現的時刻 = 撥號音被切掉的時刻
  let off = null, lockT = null, fitN = 0, tFit0 = null, started = false, done = false, raf = 0, last = read(), lastT = wall0, travelled = 0, nextTick = PULSE_DEG, speed = 0;   // 角速度（°/s，平滑後）；累積走過的角度，每 PULSE_DEG 度一記脈衝
  const total = Math.abs(to - last), hist = [[wall0, 0]], wNom = ALIGN_LINEAR && ms > 0 ? total / (ms / 1000) : 0;   // wNom：預定角速度（°/s）
    // 全程角度；最近約 0.3 秒的（時間，累積角度）取樣，用來估算穩定的角速度
  const stamp = () => { try { return ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null; } catch (e) { return null; } };
  const audioAt = (perfMs, ts) => {                         // 把畫面時間（performance.now 座標）換成音訊時間；有 getOutputTimestamp 時連喇叭輸出延遲一起算進去
    const base = ts && ts.performanceTime > 0 ? ts.contextTime + (perfMs - ts.performanceTime) / 1000 : ctx.currentTime + (perfMs - performance.now()) / 1000;
    return Math.max(base, ctx.currentTime);
  };
  const ARRIVE_DEG = 0.4;                                   // 離終點不到 0.4°（螢幕上約 1 px）= 肉眼已經停了
  const finish = (clack, at) => {                          // at：預排的音訊時刻（預測到位時間）；沒給就是現在
    if (done) return; done = true; cancelAnimationFrame(raf);
    const n = at === undefined ? ctx.currentTime : at; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(Math.max(WHIRR_LEVEL * Math.min(1, speed / 25), 0.0001), n); g.gain.linearRampToValueAtTime(0.0001, n + 0.015);   // 到位時嗡鳴突然停住（只留極短漸變避免爆音）
    W.stop(n + 0.025);
    setTimeout(() => { try { g.disconnect(); } catch (e) { /* 已斷開 */ } }, Math.max(0, (n - ctx.currentTime) * 1000) + 150);
    firstAt(n);                                               // 保險：短距離轉回沒有出現過脈衝時，到位的那一刻也切掉撥號音
    if (clack) rotaryHome(ctx, n);
  };
  const step = (now) => {
    if (done) return;
    const a = read(), dt = Math.max((now - lastT) / 1000, 0.001), d = Math.abs(a - last);
    last = a; lastT = now; travelled += d; speed = speed * 0.5 + (d / dt) * 0.5;
    const ts = stamp(), lat = Math.max(ctx.outputLatency || 0, ts && ts.performanceTime > 0 ? ctx.currentTime - ts.contextTime : 0), LA = 0.2 + Math.min(lat, 0.5);   // 提前量 = 目前實測的輸出延遲 + 60 ms（輸出延遲愈大，要愈早預排）
    if (travelled < 0.3) hist.length = 0;                  // 還沒開始動的取樣不放進擬合（轉動比預定時間晚幾十毫秒才開始，混進去會讓最初幾記脈衝的節奏歪掉）
    hist.push([now, travelled]); while (hist.length > 2 && now - hist[0][0] > 500) hist.shift();
    // 以最近約 0.5 秒的取樣做最小平方直線擬合（累積角度 = 角速度 × 時間 + 截距）：單一畫面格的時間抖動不會讓脈衝節奏跟著晃
    let w = speed, icpt = 0, fit = false;
    if (hist.length >= 2 && now - hist[0][0] >= 250) {   // 畫面格很少（低效能、背景分頁）時也要能擬合：至少 2 個取樣、跨度 0.25 秒（起轉的升速階段先不響，節奏才從第一記就準）
      let sx = 0, sy = 0, sxx = 0, sxy = 0; const n = hist.length, tb = hist[0][0];
      for (const [tt, yy] of hist) { const x = (tt - tb) / 1000; sx += x; sy += yy; sxx += x * x; sxy += x * yy; }
      const den = n * sxx - sx * sx; if (den > 1e-9) { w = (n * sxy - sx * sy) / den; icpt = (sy - w * sx) / n; fit = true; hist.tb = tb; }
    }
    // 脈衝：排在固定間隔的格線上（角速度本來就固定：間隔 = PULSE_DEG ÷ 預定角速度），格線的相位用每個畫面格的擬合結果慢慢平滑修正——
    // 單一畫面格的擬合誤差或卡頓不會讓相鄰兩記脈衝一前一後；排程提前量加大，卡一兩個畫面格也不會漏掉任何一記
    if (fit && lockT === null && w > 5) lockT = PULSE_DEG / (wNom > 5 && Math.abs(w - wNom) / wNom < 0.25 ? wNom : w) * 1000;   // 每記脈衝的間隔（ms）：預定角速度；實測差太多（動畫沒照預定走）才改用實測
    if (fit && lockT !== null) {
      if (!started) nextTick = (Math.floor(travelled / PULSE_DEG) + 1) * PULSE_DEG;   // 還沒開始響：永遠指向前方最近的刻度
      const o = hist.tb + ((nextTick - icpt) / w) * 1000 - (nextTick / PULSE_DEG) * lockT; fitN++;
      off = off === null ? o : off + Math.max(0.1, 1 / fitN) * (o - off);          // 一開始是平均（相位先量準），之後慢慢平滑修正
      if (fit && tFit0 === null) tFit0 = now;
      if (!started && fitN >= 2) { started = true; while (off + (nextTick / PULSE_DEG) * lockT < now + lat * 1000 + 25) nextTick += PULSE_DEG; }   // 第一記至少要在輸出延遲之後才排得進去，否則會被擠到「現在」而比格線晚   // 累積幾個畫面格的估計、相位量準了才開始響第一記
    }
    while (started && fit && lockT !== null && w > 5 && nextTick < total - 0.5) {
      const tCross = off + (nextTick / PULSE_DEG) * lockT;               // 這一記在格線上的畫面時間（ms）
      if ((tCross - now) / 1000 > LA) break;
      const pAt = audioAt(Math.max(tCross, now), ts); firstAt(pAt); rotaryPulse(ctx, pAt, nextTick + 0.061 * w <= total - 0.3); nextTick += PULSE_DEG;   // 「接通」那一記若會落在到位之後就省略
    }
    const c = ctx.currentTime, v = Math.min(1, speed / 25);   // 轉動時嗡鳴全開，剛起轉時有短暫的升速（調速器啟動）
    g.gain.setTargetAtTime(Math.max(0.0001, WHIRR_LEVEL * v), c, 0.03);
    const remain = Math.abs(a - to);
    if (ALIGN_LINEAR && w > 5 && remain / w < LA && remain > ARRIVE_DEG) { finish(true, audioAt(now + remain / w * 1000, ts)); return; }   // 固定角速度：直接預排「到位」的音訊時刻，止擋聲與畫面停住的那一格對齊（不必等看到停了才發聲）
    if (remain < ARRIVE_DEG || now - wall0 > ms + 800) { finish(true); return; }   // 後者是保險：動畫異常時最晚在預定時間 + 0.8 秒收尾
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => finish(false);                              // 被打斷（再次長按、鍵盤改根音…）：只淡出，不撞止擋
};
// ROTARY-END
// RATCHET-BEGIN
// 提示音：發條上緊時「轉一格」的棘輪聲——一記乾脆的「喀」（棘爪咬進齒槽），緊接著更輕的「嗒」（爪子落回），
// 再墊一點很短的低頻木質／金屬機殼共鳴。全部用 Web Audio 合成（iPad 沒有震動馬達，所以用聲音加畫面提示）
const ratchetClick = (ctx) => {
  const t = ctx.currentTime;
  if (!ratchetClick.buf || ratchetClick.rate !== ctx.sampleRate) {
    const len = Math.floor(ctx.sampleRate * 0.04), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    ratchetClick.buf = buf; ratchetClick.rate = ctx.sampleRate;
  }
  const tick = (at, level, freq, q) => {
    const src = ctx.createBufferSource(); src.buffer = ratchetClick.buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.0007); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.011);
    src.connect(bp); bp.connect(g); g.connect(ctx.destination); src.start(at); src.stop(at + 0.04);
  };
  const body = (at, level, freq, dur) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(freq * 0.7, at + dur);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.001); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + dur + 0.01);
  };
  tick(t, 0.6, 3400, 1.6);            // 喀：棘爪咬進齒槽
  body(t, 0.22, 260, 0.035);           // 機殼的低頻共鳴
  tick(t + 0.03, 0.33, 2500, 1.8);    // 嗒：爪子落回，較輕、較低
  body(t + 0.03, 0.1, 330, 0.025);
};
// RATCHET-END

function App() {
  const [lang, setLangState] = useState(detectLang);
  const t = STRINGS[lang];
  const [introOpen, setIntroOpen] = useState(() => { if (!SHOW_INTRO) return false; if (typeof navigator !== 'undefined' && navigator.webdriver) return false; try { return localStorage.getItem(INTRO_KEY) !== '1'; } catch (e) { return true; } });   // 自動化測試（webdriver）不自動跳出
  const [introTab, setIntroTab] = useState('play');   // 說明卡的分頁：play＝怎麼玩、about＝關於
  const closeIntro = () => { setIntroOpen(false); try { localStorage.setItem(INTRO_KEY, '1'); } catch (e) { /* 無法儲存時，下次開啟會再顯示一次 */ } };
  // ── MIDI 輸出 ──
  const [midiOn, setMidiOn] = useState(false), [midiStatus, setMidiStatus] = useState('idle'), [midiPorts, setMidiPorts] = useState([]), [midiPort, setMidiPortState] = useState(''), [midiInternal, setMidiInternal] = useState(true);
  const midiAccessRef = useRef(null), midiOnRef = useRef(false), midiPortRef = useRef(''), midiInternalRef = useRef(true), midiNotesRef = useRef({});
  midiOnRef.current = midiOn; midiPortRef.current = midiPort; midiInternalRef.current = midiInternal;
  const midiOutput = () => { const a = midiAccessRef.current; return a && midiPortRef.current ? a.outputs.get(midiPortRef.current) : null; };
  const midiSend = (bytes) => { if (!midiOnRef.current) return; try { const o = midiOutput(); if (o) o.send(bytes); } catch (e) { /* 裝置剛被拔掉 */ } };
  const midiNoteOn = (noteIndex, freq) => { if (!midiOnRef.current) return; const n = freqToMidi(freq); midiNotesRef.current[noteIndex] = n; midiSend([0x90, n, 100]); };
  const midiNoteOff = (noteIndex) => { const n = midiNotesRef.current[noteIndex]; if (n === undefined) return; delete midiNotesRef.current[noteIndex]; midiSend([0x80, n, 0]); };
  const midiAllOff = () => { Object.keys(midiNotesRef.current).forEach((k) => midiNoteOff(k)); midiSend([0xB0, 123, 0]); };   // 放開所有音＋All Notes Off
  const setMidiPort = (id) => { midiAllOff(); setMidiPortState(id); midiPortRef.current = id; try { localStorage.setItem(MIDI_PORT_KEY, id); } catch (e) { /* 無法記住也沒關係 */ } };
  const refreshMidiPorts = () => {
    const a = midiAccessRef.current; if (!a) return;
    const list = []; a.outputs.forEach((o) => list.push({ id: o.id, name: o.name || o.id })); setMidiPorts(list);
    let saved = ''; try { saved = localStorage.getItem(MIDI_PORT_KEY) || ''; } catch (e) { /* 讀不到就用第一個 */ }
    const cur = midiPortRef.current; const pick = list.some((p) => p.id === cur) ? cur : (list.some((p) => p.id === saved) ? saved : (list[0] ? list[0].id : ''));
    setMidiPortState(pick); midiPortRef.current = pick; setMidiStatus(list.length ? 'ok' : 'none');
  };
  const toggleMidi = async () => {
    if (midiOn) { midiAllOff(); setMidiOn(false); midiOnRef.current = false; return; }
    setMidiOn(true); midiOnRef.current = true;
    if (!navigator.requestMIDIAccess) { setMidiStatus('unsupported'); return; }
    if (midiAccessRef.current) { refreshMidiPorts(); return; }
    try { const a = await navigator.requestMIDIAccess(); midiAccessRef.current = a; a.onstatechange = refreshMidiPorts; refreshMidiPorts(); }
    catch (e) { setMidiStatus('denied'); }
  };
  const setLang = (l) => { setLangState(l); try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* 無法儲存時，本次開啟仍然有效 */ } };
  useEffect(() => { document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en'; }, [lang]);
  const [activeNotes, setActiveNotes] = useState([]);
  
  const [sustain, setSustain] = useState(false);
  
  const [showNoteNames, setShowNoteNames] = useState(false);
  const [selectedScale, setSelectedScale] = useState('none');
  const [rootPc, setRootPc] = useState(0);            // 根音（C 為 0）；根音功能預設開啟，不需要先選音階
  const [rootSpin, setRootSpin] = useState(0);        // 碗相對於音名的累積旋轉角度（度），換根音時走最短路徑
  const [viewSpin, setViewSpin] = useState(0);        // 「整個畫面」（碗＋音名）的累積旋轉角度；根音置頂關閉時永遠是 360 的倍數
  // 數字與根音綁在一起：0 號鍵永遠是根音，而且根音永遠自動停在 12 點鐘（沒有開關）。
  // 整個畫面（碗＋音名）一起剛體旋轉 viewSpin，讓 0 號鍵回到 12 點鐘：閒置時碗的淨角度一定是 360 的倍數，音名環轉到根音在 12 點。
  // 數字、中心鍵都固定在琴鍵上、跟著碗一起轉（不反向擺正）；閒置時碗的淨角度是 360 的倍數，所以數字自然是正立的。
  const bowlAngle = rootSpin + viewSpin;
  const centerLabel = '0';                            // 中心鍵是根音的高八度，數字永遠是 0
  const [rotMs, setRotMs] = useState(ROOT_MS);                // 目前這次轉動的時間（自動轉回時依角度計算）
  const [rotEase, setRotEase] = useState(ROOT_EASE);           // 目前這次轉動的緩動：自動轉回時是線性
  const rotTransition = `transform ${rotMs}ms ${rotEase}`;
  const cancelAlign = () => { clearTimeout(alignTimerRef.current); alignTimerRef.current = 0; setRotMs(ROOT_MS); setRotEase(ROOT_EASE); releaseTone(); if (rotaryStopRef.current) { rotaryStopRef.current(); rotaryStopRef.current = null; } };
  // 讓根音（0 號鍵）回到 12 點鐘所需的 viewSpin（走最短路徑）
  // 回到根音置頂時整體轉多少：dir 是手勢的方向（順時針 > 0、逆時針 < 0）。ALIGN_REVERSE 開啟時，轉回的方向一定與手勢相反（像轉盤電話沿著撥出去的路彈回來），
  // 即使反方向比較遠（最多 330°）；沒有方向（鍵盤改根音、被打斷後殘留的角度）時走最短路徑
  const alignedView = (rs, vs, dir = 0) => {
    const net = rs + vs, EPS = 1e-6;
    const target = !ALIGN_REVERSE || dir === 0 ? Math.round(net / 360) * 360 : dir > 0 ? Math.floor(net / 360 + EPS) * 360 : Math.ceil(net / 360 - EPS) * 360;
    return vs + target - net;
  };
  const changeRoot = (newRoot) => {
    cancelAlign();
    setShowNoteNames(true);                           // 要換根音時，自動開啟顯示音名
    if (newRoot === rootPc) return;
    const delta = ((newRoot - rootPc + 18) % 12) - 6; // 最短路徑：−6 到 +5 個半音
    const rs = rootSpin + delta * 30;
    setRootSpin(rs); setViewSpin(alignedView(rs, viewSpin));   // 0 號鍵始終在 12 點：碗不動，音名環轉到新根音
    setRootPc(newRoot);
  };
  const nameDriverRef = useRef(null);
  const [rootEditing, setRootEditing] = useState(false);
  const [markerHitR, setMarkerHitR] = useState(20);          // 根音標記觸控區半徑（SVG 單位），隨自動縮放調整   // 長按根音標記後進入「可旋轉」狀態
  const latest = useRef({});                                 // 手勢處理函式讀取最新狀態用
  latest.current = { rootPc, rootSpin, viewSpin };
  const rootDragRef = useRef(null);
  const toneHoldRef = useRef(null);                          // 放開手指後暫留的撥號音（等第一個脈衝才切）
  const toneFallbackRef = useRef(0);
  const releaseTone = (at) => { clearTimeout(toneFallbackRef.current); toneFallbackRef.current = 0; const f = toneHoldRef.current; toneHoldRef.current = null; if (f) f(at); };
  const rotaryStopRef = useRef(null);                        // 轉盤自動轉回去的音效停止函式
  const alignTimerRef = useRef(0);                           // 放開後、自動根音置頂動畫開始前的等待
  const ALIGN_DELAY_MS = 380;                                // 先讓圓盤吸附到音名上、停一下，再開始整體旋轉
  const LONG_PRESS_MS = 450, PRESS_SLOP = 10;
  // 震動回饋：支援 Vibration API 的瀏覽器（多數 Android）直接震動；其他裝置盡力用 iOS 的開關觸覺當備案
  const buzz = () => {
    try { if (navigator.vibrate && navigator.vibrate(40)) return; } catch (e) { /* 不支援就略過 */ }
    try {
      const label = document.createElement('label'); label.setAttribute('aria-hidden', 'true');
      label.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
      const input = document.createElement('input'); input.type = 'checkbox'; input.setAttribute('switch', '');
      label.appendChild(input); document.body.appendChild(label); label.click(); setTimeout(() => label.remove(), 50);
    } catch (e) { /* 沒有觸覺就只靠畫面提示 */ }
  };
  // 指標相對於木碗中心的角度（度，12 點鐘 = 0 之前的原始 atan2 角度；已補償視角傾斜與旋轉）
  const pointerAngle = (x, y) => {
    const dx = x - stageCenterRef.current.x;
    const dy = (y - stageCenterRef.current.y) / Math.cos(viewPitchRef.current * Math.PI / 180);
    return Math.atan2(dy, dx) * 180 / Math.PI - viewYawRef.current;
  };
  const highlightName = (pc) => {
    const svg = svgRef.current; if (!svg) return;
    svg.querySelectorAll('text[data-note-name]').forEach((t) => { if (pc !== null && Number(t.getAttribute('data-pc')) === pc) t.setAttribute('data-sel', '1'); else t.removeAttribute('data-sel'); });
  };
  const onRootMarkerDown = (e) => {
    if (e.button > 0 || rootDragRef.current) return;
    cancelAlign();
    e.preventDefault(); e.stopPropagation();
    try { const ctx = getAudioContext(); if (ctx.state === 'suspended') ctx.resume(); } catch (err) { /* 先在手勢中解鎖聲音 */ }
    const st = { id: e.pointerId, x0: e.clientX, y0: e.clientY, cx: e.clientX, cy: e.clientY, armed: false, last: 0, acc: 0, step: 0, fi: 0, timer: 0 };
    rootDragRef.current = st;
    const svg = svgRef.current;
    const end = (commit) => {
      clearTimeout(st.timer);
      const tone = st.stopTone; st.stopTone = null;                     // 撥號音：手勢被取消就立刻停；正常放開則依 DIALTONE_UNTIL_PULSE 決定何時停
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel);
      rootDragRef.current = null;
      if (!st.armed) return;
      const L = latest.current;
      const steps = commit ? Math.round(st.acc / 30) : 0;               // 放開時吸附到最近的音名
      const newSpin = L.rootSpin + steps * 30;
      svg.removeAttribute('data-root-edit');
      svg.style.setProperty('--bowl', String(newSpin + L.viewSpin));    // 從目前拖曳的角度開始，用 CSS 轉場滑到吸附位置（音名不動）
      highlightName(null);
      if (steps !== 0) { setRootSpin(newSpin); setRootPc(((L.rootPc + steps) % 12 + 12) % 12); }
      // 第二段：自動根音置頂。音名與圓形鍵盤一起往反方向轉，直到根音（0 號鍵）在 12 點鐘；角速度固定，所以轉得越遠越久
      const net0 = newSpin + L.viewSpin, needAlign = Math.abs(net0 - Math.round(net0 / 360) * 360) > 0.01;
      if (tone) {
        if (commit && needAlign && ROTARY_SFX && DIALTONE_UNTIL_PULSE) { toneHoldRef.current = tone; toneFallbackRef.current = setTimeout(() => releaseTone(), ALIGN_DELAY_MS + 2500); }   // 留到轉盤轉回的第一個脈衝；保險：最晚 2.5 秒後切掉
        else tone();
      }
      if (needAlign) {
        alignTimerRef.current = setTimeout(() => {
          alignTimerRef.current = 0;
          // 先讓吸附段仍在收尾的轉場瞬間完成（此時離終點不到 1°）：這樣碗與音名驅動群組會在同一個畫面格、以相同方式開始第二段，不會一個是接續、一個是新建而錯開
          try { svgRef.current && svgRef.current.getAnimations({ subtree: true }).forEach(a => { const t = a.effect && a.effect.target; if (t && t.hasAttribute && (t.hasAttribute('data-bowl') || t.hasAttribute('data-view'))) a.finish(); }); } catch (e) { /* 不支援時略過 */ }
          const N = latest.current, nv = alignedView(N.rootSpin, N.viewSpin, Math.sign(steps));
          const alignMs = alignDuration(nv - N.viewSpin);
          setRotMs(alignMs);                                                // 時間 = 角度 ÷ 固定角速度
          setRotEase(ALIGN_LINEAR ? 'linear' : ROOT_EASE);                  // 固定角速度：全程等速、到位時突然停住
          setViewSpin(nv);
          if (ROTARY_SFX && alignMs > 50) { try { const ctx = getAudioContext(); if (ctx.state === 'suspended') ctx.resume(); if (rotaryStopRef.current) rotaryStopRef.current(); const from = N.viewSpin, el = nameDriverRef.current;
            const read = () => { if (!el) return nv; const m = new DOMMatrix(getComputedStyle(el).transform), a0 = Math.atan2(m.b, m.a) * 180 / Math.PI; return a0 + 360 * Math.round(((from + nv) / 2 - a0) / 360); };   // 與音名環相同：讀碗共用動畫的空群組目前的角度
            rotaryStopRef.current = startRotaryReturn(ctx, { ms: alignMs, read, to: nv, onFirstPulse: (at) => releaseTone(at) }); } catch (e) { /* 沒有聲音就略過 */ } }
          if (!rotaryStopRef.current) releaseTone();                        // 沒有轉回音效（減少動態效果、沒有聲音…）就不必再等脈衝，撥號音現在切掉
        }, ALIGN_DELAY_MS);
      }
      setRootEditing(false);
    };
    const move = (ev) => {
      if (ev.pointerId !== st.id) return;
      st.cx = ev.clientX; st.cy = ev.clientY;
      if (!st.armed) { if (Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) > PRESS_SLOP) end(false); return; }
      ev.preventDefault();
      const a = pointerAngle(ev.clientX, ev.clientY);
      let d = a - st.last; if (d > 180) d -= 360; if (d < -180) d += 360;
      st.acc += d; st.last = a;
      if (DIALTONE_STOP_ON_ROTATE && !st.toneCut && Math.abs(st.acc) > 2 && st.stopTone) { st.toneCut = true; try { st.stopTone(); } catch (e) { /* 已經停了 */ } }   // 開始轉動 → 撥號音停止
      const L = latest.current;
      svg.style.setProperty('--bowl', String(L.rootSpin + L.viewSpin + st.acc));
      highlightName((((L.rootPc + Math.round(st.acc / 30)) % 12) + 12) % 12);
      const stepNow = Math.round(st.acc / 30);
      let accent = false;
      if (stepNow !== st.step) { st.step = stepNow; accent = true; if (ROTARY_SFX) { try { rotaryStepClick(getAudioContext(), (((L.rootPc + stepNow) % 12) + 12) % 12); } catch (e) { /* 沒有聲音就略過 */ } } }   // 每撥過一個半音一記較重的「喀」
      // 連續細密的棘輪：每經過 5° 一記（有 0.6° 的遲滯，手指在刻度上抖動時不會連響）；跨過半音的那一格已由上面較重的一記取代；一次移動很快時最多補 4 記，錯開約 4 ms
      if (st.acc > (st.fi + 1) * 5 + 0.6 || st.acc < st.fi * 5 - 0.6) {
        const nf = Math.floor(st.acc / 5), n = Math.min(4, Math.abs(nf - st.fi)); st.fi = nf;
        if (ROTARY_SFX && ROTARY_FINE_RATCHET && !accent) { try { const c = getAudioContext(); for (let k = 0; k < n; k++) rotaryFine(c, c.currentTime + k * 0.004); } catch (e) { /* 沒有聲音就略過 */ } }
      }
    };
    const up = (ev) => { if (ev.pointerId === st.id) end(true); };
    const cancel = (ev) => { if (ev.pointerId === st.id) end(false); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    st.timer = setTimeout(() => {
      st.armed = true;
      st.last = pointerAngle(st.cx, st.cy);
      svg.setAttribute('data-root-edit', '1');                           // 旋轉時關掉轉場，圓盤即時跟手
      highlightName(latest.current.rootPc);
      setShowNoteNames(true);                                            // 顯示外圈音名，代表可以開始旋轉
      setRootEditing(true);
      buzz();
      try { const ctx = getAudioContext(); if (ctx.state === 'suspended') ctx.resume(); ratchetClick(ctx); st.stopTone = startDialTone(ctx); } catch (e) { /* 沒有聲音就只靠畫面提示 */ }   // 同時開始撥號音，直到手指離開
    }, LONG_PRESS_MS);
  };
  // 鍵盤：焦點在根音標記上時，左右 ±1 個半音，上下 ±6 個半音
  const onRootMarkerKey = (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 6, ArrowUp: -6 }[e.key];
    if (!d) return;
    e.preventDefault();
    changeRoot((rootPc + d + 12) % 12);
  };
  // 畫面最下方的控制列（音階標記與根音）佔用的高度；木碗會自動縮放，避開這一列
  const barRef = useRef(null);
  const dockRef = useRef(null);   // 右下角的語言切換（窄螢幕時疊在細列上方，要一併算進保留空間）
  const bottomReserveRef = useRef(0);
  const [bottomReserve, setBottomReserve] = useState(0);
  const gapStyle = 'shadow';
  const isUniformWood = true;
  const pressEffect = 'depress';
  const [octaveCount, setOctaveCount] = useState(1); // 八度數：1–3，預設 1
  const [isLeftOpen, setIsLeftOpen] = useState(true);
  const [viewUnlocked, setViewUnlocked] = useState(false); // 轉動木碗與變換視角：預設鎖定

  // 幾何尺寸參數 (半徑) - 實體公分 (cm)
  const centerRadiusCm = 1.8;
  const keyboardOuterRadiusCm = 8.2;
  const bowlRadiusCm = 10.0;

  // 計算精準的 1.5 公分下陷物理參數
  const TARGET_DEPRESS_CM = 1.5;
  const keyLengthCm = keyboardOuterRadiusCm - centerRadiusCm;
  const depressAngleDeg = Math.asin(Math.min(1, TARGET_DEPRESS_CM / keyLengthCm)) * (180 / Math.PI);

  // 數字位置與大小狀態
  const textPositionPercent = 75;
  const textFontSize = 20;

  // 螢幕像素轉換
  const PIXELS_PER_CM = 22;
  const centerRadius = centerRadiusCm * PIXELS_PER_CM;
  const keyboardOuterRadius = keyboardOuterRadiusCm * PIXELS_PER_CM;
  const bowlRadius = bowlRadiusCm * PIXELS_PER_CM;

  // 互動狀態 Refs
  const wheelRotationRef = useRef(0);
  const viewPitchRef = useRef(0); // 強制改回 0 度俯視視角
  const viewYawRef = useRef(0);    
  const viewScaleRef = useRef(1);  // 實際縮放 = 自動符合螢幕的縮放 × 使用者滾輪縮放
  const fitScaleRef = useRef(1);   // 依螢幕大小自動計算
  const userZoomRef = useRef(1);   // 使用者滾輪縮放（1 = 剛好符合螢幕）
  const stageCenterRef = useRef({ x: window.innerWidth / 2, y: window.innerHeight / 2 }); // 木碗在螢幕上的中心
  // 預設的俯視角（pitch = 0）不需要任何 3D：此時不渲染 75 片外側厚度圖層與各種 translateZ，大幅減少顯示記憶體用量；
  // 視角傾斜（pitch > 0）時才恢復完整 3D 厚度
  const [tilted, setTilted] = useState(false);
  const tiltedRef = useRef(false);
  const syncTilt = () => {
    const t = viewPitchRef.current > 0.01;
    if (t !== tiltedRef.current) { tiltedRef.current = t; setTilted(t); }
  };
  const pivotTransform = () => `scale(${viewScaleRef.current})` + (viewPitchRef.current > 0.01 ? ` rotateX(${viewPitchRef.current}deg) rotateZ(${viewYawRef.current}deg)` : (viewYawRef.current ? ` rotate(${viewYawRef.current}deg)` : ''));
  const [leftReserve, setLeftReserve] = useState(0); // 桌面版左側面板佔用的寬度
  const zeroTextRef = useRef(null);
  const [zeroInk, setZeroInk] = useState({ dx: 0, dy: 7, h: 14 }); // 「0」字形墨跡的位移與高度（量測前的近似值）
  
  const rotatingGroupRef = useRef(null);
  const pivotRef = useRef(null); 
  const svgRef = useRef(null);
  const mainDivRef = useRef(null); 
  
  const isWheelDraggingRef = useRef(false);
  const isViewDraggingRef = useRef(false);
  const lastAngleRef = useRef(0);
  const lastViewPosRef = useRef({ x: 0, y: 0 });

  const audioCtxRef = useRef(null);
  const activeNodesRef = useRef({}); 
  const sustainRef = useRef(sustain);
  const keyPointerDownRef = useRef(false); // 目前是否有手指／滑鼠按在琴鍵上

  useEffect(() => {
    sustainRef.current = sustain;
  }, [sustain]);

  useEffect(() => {
    const release = () => { keyPointerDownRef.current = false; };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => { window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', release); };
  }, []);

  // 量測畫面最下方控制列的高度（視窗大小、字型載入、根音列出現時都會變動）
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return undefined;
    const measure = () => {
      // 同一個面板裡一列放不下，就換成兩行（八度在上、延音＋音階在下）：先拿掉兩行的樣式量一次，面板被擠到要捲動就加回
      el.classList.remove('sb-two');
      const fp = el.querySelector('.sb-strip');
      const rowH = fp ? Math.round(fp.getBoundingClientRect().height * 10) / 10 : 0;   // 單行時的面板高度：語言切換永遠只有這個高度（兩行時靠下對齊最下面一行）
      const sc = el.querySelector('.sb-scale'); const scH = sc ? Math.round(sc.getBoundingClientRect().height * 10) / 10 : 0;   // 音階金黃色框的高度：語言切換的金黃色按鈕與它同高
      if (rowH && el.style.getPropertyValue('--sb-pill-h') !== rowH + 'px') el.style.setProperty('--sb-pill-h', rowH + 'px');
      if (scH && el.style.getPropertyValue('--sb-scale-h') !== scH + 'px') el.style.setProperty('--sb-scale-h', scH + 'px');
      if (OCTAVES_IN_BAR && fp && fp.scrollWidth > fp.clientWidth + 1) el.classList.add('sb-two');
      const bt = el.getBoundingClientRect(), dk = dockRef.current ? dockRef.current.getBoundingClientRect() : null;
      const hgt = Math.ceil(bt.bottom - Math.min(bt.top, dk ? dk.top : bt.top));
      if (hgt !== bottomReserveRef.current) { bottomReserveRef.current = hgt; setBottomReserve(hgt); }
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) { ro.observe(el); if (dockRef.current) ro.observe(dockRef.current); }
    window.addEventListener('resize', measure);
    if (document.fonts) { if (document.fonts.ready) document.fonts.ready.then(measure); if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', measure); }
    return () => { if (ro) ro.disconnect(); window.removeEventListener('resize', measure); if (document.fonts && document.fonts.removeEventListener) document.fonts.removeEventListener('loadingdone', measure); };
  }, [lang]);

  // 自動偵測螢幕大小，讓木碗盡可能放到最大（視窗改變、面板開合或底部控制列高度改變時重新計算）
  useLayoutEffect(() => {
    const fit = () => {
      const w = window.innerWidth, h = window.innerHeight;
      // 桌面版：左側面板開著時，木碗放在面板右邊的剩餘空間，不被面板蓋住
      const reserve = w >= 1024 ? (isLeftOpen ? 396 : 64) : 0;
      const availW = Math.max(120, w - reserve);
      const availH = Math.max(120, h - bottomReserveRef.current);   // 扣掉畫面最下方的控制列
      // 木碗外徑再留 30 單位的邊給標記點與顯示音名（音名已調整成放得進這個範圍，開關音名時木碗大小不變）
      const fitDiameter = 2 * (bowlRadius + 30);
      fitScaleRef.current = Math.max(0.2, Math.min(availW, availH) / fitDiameter);
      viewScaleRef.current = fitScaleRef.current * userZoomRef.current;
      stageCenterRef.current = { x: reserve + availW / 2, y: availH / 2 };
      setLeftReserve(reserve);
      setMarkerHitR(Math.max(20, 24 / fitScaleRef.current));   // 觸控區至少約 48px 見方
      if (pivotRef.current) {
        pivotRef.current.style.transform = pivotTransform();
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [isLeftOpen, bottomReserve]);

  // 量測中心鍵目前顯示的數字（0–11）的字形實際墨跡範圍，讓它的正中心對準中心圓心（不受字型差異影響，字型載入後會重新量測）
  useEffect(() => {
    const measure = () => {
      const el = zeroTextRef.current;
      if (!el) return;
      const cs = window.getComputedStyle(el);
      const c = document.createElement('canvas').getContext('2d');
      const fs = Math.min(textFontSize, centerRadius * 0.9);
      c.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
      const m = c.measureText(centerLabel);
      const asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent;
      const l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight;
      if (![asc, desc, l, r].every(Number.isFinite) || asc + desc <= 0) return;
      setZeroInk({ dx: -(r - l) / 2, dy: (asc - desc) / 2, h: asc + desc });
    };
    measure();
    if (document.fonts) {
      document.fonts.ready.then(measure);
      document.fonts.addEventListener('loadingdone', measure);
    }
    return () => { if (document.fonts) document.fonts.removeEventListener('loadingdone', measure); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerLabel]);

  useEffect(() => {
    if (window.innerWidth < 1024) {
      setIsLeftOpen(false);
    }
    if (pivotRef.current) {
      pivotRef.current.style.transform = pivotTransform();
    }
  }, []);

  useEffect(() => {
    const mainDiv = mainDivRef.current;
    const handleNativeWheel = (e) => {
      if (e.target.closest('.panel-container, .sb-bar, .sb-intro-wrap')) return;
      e.preventDefault(); 
      const scaleSpeed = e.ctrlKey ? 0.015 : 0.002;
      const newZoom = Math.max(0.4, Math.min(userZoomRef.current - e.deltaY * scaleSpeed, 3.0));
      userZoomRef.current = newZoom;
      viewScaleRef.current = fitScaleRef.current * newZoom;
      if (pivotRef.current) {
        pivotRef.current.style.transform = pivotTransform();
      }
    };
    if (mainDiv) {
      mainDiv.addEventListener('wheel', handleNativeWheel, { passive: false });
    }
    return () => {
      if (mainDiv) mainDiv.removeEventListener('wheel', handleNativeWheel);
    };
  }, []);

  const getRingRadii = (ringIndex, totalRings) => {
    const minR = centerRadius; 
    const maxR = keyboardOuterRadius;
    const gap = 0; 
    const availableSpace = maxR - minR - gap * (totalRings - 1);
    const thickness = availableSpace / totalRings;
    const rIn = minR + ringIndex * (thickness + gap);
    const rOut = rIn + thickness;
    return { rIn, rOut, rMid: (rIn + rOut) / 2 };
  };

  const getAudioContext = () => {
    if (!audioCtxRef.current) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioCtxRef.current = new AudioContext();
    }
    return audioCtxRef.current;
  };

  useEffect(() => {
    const initAudio = () => getAudioContext();
    window.addEventListener('click', initAudio, { once: true });
    window.addEventListener('touchstart', initAudio, { once: true });
    return () => {
      window.removeEventListener('click', initAudio);
      window.removeEventListener('touchstart', initAudio);
      Object.keys(activeNodesRef.current).forEach(key => stopNote(parseInt(key, 10), true));
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close();
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playNote = async (noteIndex) => {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') await ctx.resume();
    
    if (activeNodesRef.current[noteIndex]) {
      const { startTime } = activeNodesRef.current[noteIndex];
      const timeSinceStart = ctx.currentTime - (startTime || 0);
      if (timeSinceStart < 0.05) return;
      if (sustainRef.current) { stopNote(noteIndex, true); return; } 
      else { stopNote(noteIndex, true); }
    }
    
    const freq = getNoteFreq(noteIndex, octaveCount, rootPc);
    
    const gainNode = ctx.createGain();
    let oscs = [];
    let releaseTime = 0.3; 

    const t = ctx.currentTime;
    gainNode.gain.setValueAtTime(EPSILON, t);

    const osc = ctx.createOscillator(); 
    osc.type = 'sine'; 
    osc.frequency.setValueAtTime(freq, t);
    osc.connect(gainNode); 
    oscs.push(osc);
    gainNode.gain.linearRampToValueAtTime(0.3, t + 0.05); 
    gainNode.gain.exponentialRampToValueAtTime(0.2, t + 0.25); 

    oscs.forEach(osc => osc.start());
    if (!midiOnRef.current || midiInternalRef.current) gainNode.connect(ctx.destination);   // 只送 MIDI 時，內建聲音不接到喇叭
    midiNoteOn(noteIndex, freq);
    
    activeNodesRef.current[noteIndex] = { oscs, gainNode, releaseTime, startTime: t };
    setActiveNotes(prev => prev.includes(noteIndex) ? prev : [...prev, noteIndex].sort((a, b) => a - b));
  };

  const stopNote = (noteIndex, force = false) => {
    if (sustainRef.current && !force) return;
    if (!activeNodesRef.current[noteIndex] || !audioCtxRef.current) return;
    const { oscs, gainNode, releaseTime } = activeNodesRef.current[noteIndex];
    const ctx = audioCtxRef.current;
    const t = ctx.currentTime;
    
    gainNode.gain.cancelScheduledValues(t);
    const currentGain = Math.max(gainNode.gain.value, EPSILON);
    gainNode.gain.setValueAtTime(currentGain, t);
    gainNode.gain.exponentialRampToValueAtTime(EPSILON, t + releaseTime);
    oscs.forEach(osc => osc.stop(t + releaseTime));
    
    delete activeNodesRef.current[noteIndex];
    midiNoteOff(noteIndex);
    setActiveNotes(prev => prev.filter(n => n !== noteIndex));
  };

  const clearAll = () => {
    Object.keys(activeNodesRef.current).forEach(noteIndexStr => {
      stopNote(parseInt(noteIndexStr, 10), true);
    });
  };

  useEffect(() => { if (!sustain) clearAll(); }, [sustain]);

  useEffect(() => {
    Object.keys(activeNodesRef.current).forEach(k => {
      const n = parseInt(k, 10);
      if (n !== CENTER_NOTE_ID && n >= octaveCount * 12) stopNote(n, true);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [octaveCount]);

  useEffect(() => {
    if (!audioCtxRef.current) return;
    const ctx = audioCtxRef.current;
    Object.entries(activeNodesRef.current).forEach(([noteIndexStr, { oscs }]) => {
      const noteIndex = parseInt(noteIndexStr, 10);
      const freq = getNoteFreq(noteIndex, octaveCount, rootPc);
      oscs[0].frequency.setTargetAtTime(freq, ctx.currentTime, 0.015);
      if (midiNotesRef.current[noteIndex] !== undefined && midiNotesRef.current[noteIndex] !== freqToMidi(freq)) { midiNoteOff(noteIndex); midiNoteOn(noteIndex, freq); }   // 換根音／八度時，按住的音在 MIDI 上重新觸發到新音高
    });
  }, [octaveCount, rootPc]);

  const handleBgPointerDown = (e) => {
    if (!viewUnlocked) return;
    isViewDraggingRef.current = true;
    lastViewPosRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handleBgPointerMove = (e) => {
    if (!isViewDraggingRef.current) return;
    const dx = e.clientX - lastViewPosRef.current.x;
    const dy = e.clientY - lastViewPosRef.current.y;
    
    viewPitchRef.current = Math.max(0, Math.min(88, viewPitchRef.current + dy * 0.4));
    viewYawRef.current = viewYawRef.current - dx * 0.4;
    syncTilt();
    if (pivotRef.current) {
      pivotRef.current.style.transform = pivotTransform();
    }
    lastViewPosRef.current = { x: e.clientX, y: e.clientY };
  };
  const handleBgPointerUp = (e) => {
    if (!isViewDraggingRef.current) return;
    isViewDraggingRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const handleWheelPointerDown = (e) => { 
    e.stopPropagation(); 
    if (!viewUnlocked) return;
    if (!svgRef.current) return;
    
    const cxScreen = stageCenterRef.current.x;
    const cyScreen = stageCenterRef.current.y;
    const dx = e.clientX - cxScreen;
    
    const pitchRad = viewPitchRef.current * Math.PI / 180;
    const unpitchedDy = (e.clientY - cyScreen) / Math.cos(pitchRad); 
    
    lastAngleRef.current = Math.atan2(unpitchedDy, dx) * 180 / Math.PI - viewYawRef.current; 
    
    isWheelDraggingRef.current = true; 
    e.currentTarget.setPointerCapture(e.pointerId); 
    if (rotatingGroupRef.current) rotatingGroupRef.current.style.transition = 'none';
  };

  const handleWheelPointerMove = (e) => { 
    if (!isWheelDraggingRef.current || !svgRef.current) return; 
    const cxScreen = stageCenterRef.current.x;
    const cyScreen = stageCenterRef.current.y;
    const dx = e.clientX - cxScreen;
    
    const pitchRad = viewPitchRef.current * Math.PI / 180;
    const unpitchedDy = (e.clientY - cyScreen) / Math.cos(pitchRad); 
    
    const currentAngle = Math.atan2(unpitchedDy, dx) * 180 / Math.PI - viewYawRef.current; 

    let delta = currentAngle - lastAngleRef.current; 
    if (delta > 180) delta -= 360; 
    if (delta < -180) delta += 360; 
    
    wheelRotationRef.current += delta;
    lastAngleRef.current = currentAngle; 

    if (rotatingGroupRef.current) {
      rotatingGroupRef.current.style.transform = `rotate(${wheelRotationRef.current}deg)`;
    }
  };

  const handleWheelPointerUp = (e) => { 
    if (!isWheelDraggingRef.current) return; 
    isWheelDraggingRef.current = false; 
    
    const snappedRotation = Math.round(wheelRotationRef.current / 30) * 30; 
    wheelRotationRef.current = snappedRotation;

    if (rotatingGroupRef.current) {
      rotatingGroupRef.current.style.transition = 'transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)';
      rotatingGroupRef.current.style.transform = `rotate(${snappedRotation}deg)`;
    }
    e.currentTarget.releasePointerCapture(e.pointerId); 
  };
  
  const getAnnularSectorPath = (cx, cy, rIn, rOut, startAngle, endAngle) => {
    const p1x = cx + rIn * Math.cos(startAngle); const p1y = cy + rIn * Math.sin(startAngle);
    const p2x = cx + rOut * Math.cos(startAngle); const p2y = cy + rOut * Math.sin(startAngle);
    const p3x = cx + rOut * Math.cos(endAngle); const p3y = cy + rOut * Math.sin(endAngle);
    const p4x = cx + rIn * Math.cos(endAngle); const p4y = cy + rIn * Math.sin(endAngle);
    return `M ${p1x} ${p1y} L ${p2x} ${p2y} A ${rOut} ${rOut} 0 0 1 ${p3x} ${p3y} L ${p4x} ${p4y} A ${rIn} ${rIn} 0 0 0 ${p1x} ${p1y} Z`;
  };

  const centerActive = activeNotes.includes(CENTER_NOTE_ID);
  const zs = (v) => (tilted ? { transform: `translateZ(${v}px)` } : undefined);   // 平面時不建立 3D 圖層
  const flat3d = tilted ? 'preserve-3d' : 'flat';
  // 厚度圖層：傾斜時用 translateZ；平面時以透視縮放（perspective 1800）換算成 2D 縮放，外觀與 3D 俯視時相同
  const depthStyle = (d) => (tilted ? { transform: `translateZ(-${d}px)` } : { transform: `scale(${1800 / (1800 + d)})` });
  // 木紋基準：每個扇區的木紋，與「單一八度」時該扇區整片琴鍵的漸層完全相同（改以使用者空間座標固定）。
  // 多個八度時，各圈琴鍵只是這片木紋切出來的一段，木紋的疏密與方向不會隨八度數改變。
  const sectorBBox = (r0, r1, a0, a1) => {
    const pts = [];
    for (const r of [r0, r1]) { pts.push([r * Math.cos(a0), r * Math.sin(a0)], [r * Math.cos(a1), r * Math.sin(a1)]); }
    for (let k = Math.ceil(a0 / (Math.PI / 2)); k * (Math.PI / 2) <= a1 + 1e-9; k++) {
      for (const r of [r0, r1]) pts.push([r * Math.cos(k * Math.PI / 2), r * Math.sin(k * Math.PI / 2)]);
    }
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
    return { xmin: Math.min(...xs), xmax: Math.max(...xs), ymin: Math.min(...ys), ymax: Math.max(...ys) };
  };
  const keyGrains = Array.from({ length: 12 }, (_, k) => {
    const { rIn: r0, rOut: r1 } = getRingRadii(0, 1);           // 單一八度：整片琴鍵
    const mid = (k / 12) * Math.PI * 2 - Math.PI / 2, half = Math.PI / 12 - 0.025;
    const bb = sectorBBox(r0 + 2, r1 - 2, mid - half, mid + half);
    const w = bb.xmax - bb.xmin, h = bb.ymax - bb.ymin;
    return { k, w, h, xmin: bb.xmin, ymin: bb.ymin };
  });
  // 中心鍵：沿用同一組木紋尺度（單一八度琴鍵外框的平均大小），不隨八度數改變
  const centerGrain = { w: keyGrains.reduce((t, g) => t + g.w, 0) / 12, h: keyGrains.reduce((t, g) => t + g.h, 0) / 12 };
  // 中心鍵標示「0」與上方小圓點：字級不超過琴鍵數字，也不超過中心圓可容納的大小
  const centerFontSize = Math.min(textFontSize, centerRadius * 0.9);

  return (
    <div 
      ref={mainDivRef}
      style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none', perspective: tilted ? '1800px' : 'none' }} 
      className="relative w-full h-[100dvh] bg-neutral-200 text-white font-['Jura',sans-serif] touch-none select-none overflow-clip tracking-wide"
      onPointerDown={handleBgPointerDown} onPointerMove={handleBgPointerMove} onPointerUp={handleBgPointerUp} onPointerCancel={handleBgPointerUp}
    >
      {/* 背景浮水印：品牌名稱、型號與副標題 */}
      <div className="absolute top-6 left-6 sm:top-10 sm:left-10 z-0 pointer-events-none select-none text-neutral-700 opacity-80 mix-blend-multiply transition-opacity duration-500">
        <h1 className="text-3xl sm:text-4xl font-bold font-['Jura'] mb-0 tracking-[0.15em]">SONORBIS</h1>
        <h2 className="text-lg sm:text-xl font-medium font-['Jura'] mb-1.5 tracking-[0.1em]">Modulo-12</h2>
        <h3 className="text-xs sm:text-sm font-bold font-['Jura'] tracking-widest uppercase">Cyclic Isomorphic Controller</h3>
      </div>

      {/* 右上角「?」：隨時重新打開「怎麼玩」 */}
      {SHOW_INTRO && (
        <button type="button" className="sb-help" aria-label={t.helpAria} title={t.helpAria} onPointerDown={(e) => e.stopPropagation()} onClick={() => { setIntroTab('play'); setIntroOpen(true); }}>?</button>
      )}

      {/* 「怎麼玩」說明卡：第一次開啟時出現；按「開始演奏」同時解鎖聲音（瀏覽器要先有一次點擊才能發聲） */}
      {SHOW_INTRO && introOpen && (
        <div className="sb-intro-wrap" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) closeIntro(); }} onKeyDown={(e) => { if (e.key === 'Escape') closeIntro(); }}>
          <div className="sb-intro" role="dialog" aria-modal="true" aria-labelledby="sb-intro-title">
            <button type="button" className="sb-intro-x" aria-label={t.introClose} onClick={closeIntro}>×</button>
            <div className="sb-intro-tabs" role="tablist" aria-labelledby="sb-intro-title">
              <h2 id="sb-intro-title" className="sb-vh">SONORBIS Modulo-12</h2>
              {[['play', t.tabPlay], ['about', t.tabAbout]].map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={introTab === k} className={introTab === k ? 'sb-on' : ''} onClick={() => setIntroTab(k)}>{label}</button>
              ))}
            </div>
            {introTab === 'play' ? (
              <ol>{t.introLines.map((l, i) => <li key={i}>{l}</li>)}</ol>
            ) : (
              <div className="sb-about">
                {t.about.map((sec, i) => (
                  <section key={i}><h3>{sec.h}</h3>{sec.p.map((p, j) => <p key={j}>{p}</p>)}</section>
                ))}
                <p className="sb-about-sign">SONORBIS · Modulo-12</p>
              </div>
            )}
            <button type="button" className="sb-intro-go" autoFocus onClick={() => {
              try { const ctx = getAudioContext(); if (ctx.state === 'suspended') ctx.resume(); const b = ctx.createBuffer(1, 1, ctx.sampleRate), src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination); src.start(); } catch (e) { /* 沒有聲音也照樣關閉 */ }
              closeIntro();
            }}>{t.introStart}</button>
          </div>
        </div>
      )}
      
      {/* 3D 旋轉舞台 */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ transformStyle: tilted ? 'preserve-3d' : 'flat', paddingLeft: leftReserve, paddingBottom: bottomReserve }}>
        <div ref={pivotRef} style={{ width: 0, height: 0, transformStyle: tilted ? 'preserve-3d' : 'flat', willChange: tilted ? 'transform' : 'auto' }}>
          
          {tilted && (<>
          <div style={{
            position: 'absolute', top: 0, left: 0, width: Math.max(480, bowlRadius * 2.2), height: Math.max(480, bowlRadius * 2.2),
            transform: 'translate(-50%, -50%) translateZ(-160px)',
            background: 'radial-gradient(circle, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0) 70%)',
            borderRadius: '50%', filter: 'blur(12px)'
          }} />

          {/* 木碗外部漸層厚度 */}
          {Array.from({ length: 75 }).map((_, i) => {
            const z = i * 2 + 1; 
            let r = bowlRadius;
            const straightDepth = 36;
            
            if (z > straightDepth) {
              const dz = z - straightDepth;
              const maxDz = 110; 
              const bottomR = bowlRadius * 0.41; 
              r = bottomR + (bowlRadius - bottomR) * Math.sqrt(Math.max(0, 1 - Math.pow(dz / maxDz, 2)));
            }
            
            return (
              <div key={i} style={{
                position: 'absolute', top: 0, left: 0,
                width: r * 2, height: r * 2,
                transform: `translate(-50%, -50%) translateZ(${-z}px)`,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #9b4527 0%, #8c3a1c 10%, #b85530 25%, #7a3219 45%, #9b4527 60%, #5a2310 80%, #240b04 100%)',
                border: '1px solid #5a2310',
                transformStyle: 'preserve-3d',
              }} />
            );
          })}

          </>)}

          <svg 
            ref={svgRef}
            viewBox="-400 -400 800 800" 
            data-root-edit={rootEditing ? '1' : undefined}
            style={{ 
              position: 'absolute', top: -400, left: -400, width: 800, height: 800, 
              overflow: 'visible', transformStyle: tilted ? 'preserve-3d' : 'flat', '--bowl': bowlAngle, '--view': viewSpin
            }}
          >
            <defs>
              <linearGradient id="bowl-rim-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#b85530" />
                <stop offset="15%" stopColor="#8c3a1c" />
                <stop offset="30%" stopColor="#a64d2b" />
                <stop offset="45%" stopColor="#7a3219" />
                <stop offset="60%" stopColor="#9b4527" />
                <stop offset="80%" stopColor="#5a2310" />
                <stop offset="100%" stopColor="#3a1408" />
              </linearGradient>

              <radialGradient id="bowl-inner-shadow" cx="50%" cy="50%" r="50%">
                <stop offset="75%" stopColor="rgba(0,0,0,0)" />
                <stop offset="95%" stopColor="rgba(0,0,0,0.7)" />
                <stop offset="100%" stopColor="rgba(0,0,0,0.95)" />
              </radialGradient>

              {keyGrains.map(g => (
                // 以 gradientTransform 重現「依外框縮放」的 objectBoundingBox 漸層（含非正方形時的斜向拉伸），但外框固定為單一八度的琴鍵
                <linearGradient key={g.k} id={`key-grain-${g.k}`} xlinkHref="#white-key-grad" gradientUnits="userSpaceOnUse" x1="0.15" y1="0" x2="0.85" y2="1" gradientTransform={`matrix(${g.w} 0 0 ${g.h} ${g.xmin} ${g.ymin})`} />
              ))}
              <linearGradient id="center-key-grad" xlinkHref="#white-key-grad" gradientUnits="userSpaceOnUse" x1="0.15" y1="0" x2="0.85" y2="1"
                gradientTransform={`matrix(${centerGrain.w} 0 0 ${centerGrain.h} ${-centerGrain.w / 2} ${-centerGrain.h / 2})`} />
              <linearGradient id="white-key-grad" x1="15%" y1="0%" x2="85%" y2="100%">
                <stop offset="0%" stopColor="#a24b2c" />
                <stop offset="12%" stopColor="#8e3d20" />
                <stop offset="25%" stopColor="#9b4527" />
                <stop offset="38%" stopColor="#7a3219" />
                <stop offset="50%" stopColor="#934023" />
                <stop offset="65%" stopColor="#6e2a14" />
                <stop offset="80%" stopColor="#85351a" />
                <stop offset="100%" stopColor="#4a1a09" />
              </linearGradient>
              
              <linearGradient id="black-key-grad" x1="15%" y1="0%" x2="85%" y2="100%">
                <stop offset="0%" stopColor="#682913" />
                <stop offset="15%" stopColor="#4a1809" />
                <stop offset="30%" stopColor="#5a2310" />
                <stop offset="45%" stopColor="#3a1205" />
                <stop offset="60%" stopColor="#521d0d" />
                <stop offset="75%" stopColor="#2e0d03" />
                <stop offset="90%" stopColor="#451608" />
                <stop offset="100%" stopColor="#240b04" />
              </linearGradient>

              <filter id="key-inner-shadow">
                <feGaussianBlur in="SourceAlpha" stdDeviation="3.5" result="blur"/>
                <feComposite in="SourceAlpha" in2="blur" operator="arithmetic" k2="1" k3="-1" result="inner-shadow-mask"/>
                <feFlood floodColor="#2a0c02" floodOpacity="0.95" result="darkness"/>
                <feComposite in="darkness" in2="inner-shadow-mask" operator="in" result="inner-shadow"/>
                <feComposite in="inner-shadow" in2="SourceGraphic" operator="over"/>
              </filter>
            </defs>

            {/* 木碗外框：木紋隨根音一起轉 */}
            <g data-bowl="rim" style={{ transform: 'rotate(calc(var(--bowl) * 1deg))', transition: rotTransition, transformStyle: flat3d }}>
              <circle cx="0" cy="0" r={bowlRadius} fill="url(#bowl-rim-grad)" stroke="#290d05" strokeWidth="2" style={zs(0)} />
            </g>
            
            {/* 深層背景，承接按鍵下陷的深度。推深至 -30px 避免穿模 */}
            <circle cx="0" cy="0" r={keyboardOuterRadius + 2} fill="#0d0d0d" style={zs(-30)} />
            <circle cx="0" cy="0" r={keyboardOuterRadius + 2} fill="url(#bowl-inner-shadow)" style={zs(-29)} />

            <circle 
              cx="0" cy="0" r={bowlRadius} fill="transparent" 
              className={`pointer-events-auto touch-none ${viewUnlocked ? 'cursor-grab active:cursor-grabbing' : ''}`}
              onPointerDown={handleWheelPointerDown} onPointerMove={handleWheelPointerMove} onPointerUp={handleWheelPointerUp} onPointerCancel={handleWheelPointerUp} onPointerLeave={handleWheelPointerUp}
              style={zs(1)}
            />

            <g style={tilted ? { transform: 'translateZ(2px)', transformStyle: 'preserve-3d' } : undefined}>
              <g 
                ref={rotatingGroupRef} 
                style={{ 
                  transform: `rotate(${wheelRotationRef.current}deg)`, 
                  willChange: tilted ? 'transform' : 'auto',
                  pointerEvents: 'auto',
                  transformStyle: flat3d
                }}
              >
                {/* 換根音時整個碗轉動：琴鍵、數字、音階標記是同一個剛體 */}
                <g data-bowl="body" style={{ transform: 'rotate(calc(var(--bowl) * 1deg))', transition: rotTransition, transformStyle: flat3d, willChange: tilted ? 'transform' : 'auto' }}>
                {/* 根音標記的觸控區（放在琴鍵下方，琴鍵優先）：長按（震動回饋、顯示外圈音名）後可旋轉整個圓盤，放開時標記所對應的音名就是根音。半徑隨螢幕縮放放大，手機上也有約 48px 的觸控範圍 */}
                <circle data-root-marker cx={0} cy={-(keyboardOuterRadius + 14)} r={markerHitR} fill="transparent"
                    role="slider" tabIndex={0} aria-label={t.rootAria} aria-valuemin={0} aria-valuemax={11} aria-valuenow={rootPc} aria-valuetext={rootNames[rootPc]}
                    className={`pointer-events-auto touch-none ${rootEditing ? 'cursor-grabbing' : 'cursor-grab'}`}
                    onPointerDown={onRootMarkerDown} onKeyDown={onRootMarkerKey} onContextMenu={(e) => e.preventDefault()} />
                {/* 生成扇形琴鍵：每圈 12 鍵，外圈為最低八度（基準八度），往內每圈高一個八度，預設 1 圈 */}
                {Array.from({ length: octaveCount }, (_, ringIndex) => ringIndex).flatMap(ringIndex => currentLayout.map((basePitch, indexInCircle) => {
                  const octaveLayer = octaveCount - 1 - ringIndex; // 外圈 = 0（最低），內圈最高
                  const actualNoteID = octaveLayer * 12 + basePitch; 
                  const { rIn: baseRIn, rOut: baseROut } = getRingRadii(ringIndex, octaveCount);
                  
                  // 物理切割縫隙
                  const gapPx = 2;
                  const rIn = baseRIn + gapPx;
                  const rOut = baseROut - gapPx;
                  const gapAngle = 0.025; 
                  
                  const sliceAngle = (Math.PI * 2) / 12;
                  const midAngle = (indexInCircle / 12) * Math.PI * 2 - (Math.PI / 2);
                  const startAngle = midAngle - sliceAngle / 2 + gapAngle;
                  const endAngle = midAngle + sliceAngle / 2 - gapAngle;
                  
                  const slicePath = getAnnularSectorPath(0, 0, rIn, rOut, startAngle, endAngle);
                  
                  // 數字位置固定為「單一八度時」的位置（整個琴鍵環寬的 75%），切換八度數時不移動
                  const actualTextRadius = centerRadius + (keyboardOuterRadius - centerRadius) * (textPositionPercent / 100);
                  const innerX = actualTextRadius * Math.cos(midAngle);
                  const innerY = actualTextRadius * Math.sin(midAngle);
                  
                  const isActive = activeNotes.includes(actualNoteID);
                  const isBlackKey = [1, 3, 6, 8, 10].includes(basePitch);
                  const isWhiteKey = !isBlackKey; 
                  const useDarkWood = !isUniformWood && isBlackKey;
                  
                  const textYOffset = textFontSize * 0.35;
                  const textColor = "#e6c498";
                  
                  // 計算外圈圓點的位置 (向天面，鍵盤外緣向外 14px 處)

                  // 鉸鏈旋轉軸計算
                  const hingeX = -Math.sin(midAngle);
                  const hingeY = Math.cos(midAngle);
                  const hingePointX = rIn * Math.cos(midAngle);
                  const hingePointY = rIn * Math.sin(midAngle);


                  return (
                    <g key={`note-wrapper-${actualNoteID}`} style={tilted ? { transformStyle: 'preserve-3d' } : undefined}>
                      {/* 琴鍵本體 */}
                      <g 
                         style={{ 
                           transform: isActive && pressEffect === 'depress' 
                              ? `translate(${hingePointX}px, ${hingePointY}px) rotate3d(${hingeX}, ${hingeY}, 0, ${depressAngleDeg}deg) translate(${-hingePointX}px, ${-hingePointY}px)` 
                              : 'none', 
                           transformOrigin: '0px 0px',
                           transformStyle: flat3d,
                           transition: 'transform 0.075s'
                         }}
                      >
                        {/* 實木 3D 厚度擠出 */}
                        {(tilted ? [10, 8, 6, 4, 2] : [10, 2]).map(depth => (
                          <path 
                            key={`thickness-${depth}`}
                            d={slicePath} 
                            fill={useDarkWood ? '#4a1809' : '#6e2a14'}
                            style={depthStyle(depth)}
                          />
                        ))}

                        {/* 實體頂面 */}
                        <path 
                          d={slicePath} 
                          fill={useDarkWood ? 'url(#black-key-grad)' : `url(#key-grain-${indexInCircle})`} 
                          filter={gapStyle === 'shadow' ? "url(#key-inner-shadow)" : "none"}
                          className="cursor-pointer transition-colors duration-100 touch-none"
                          style={zs(0)}
                          onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); keyPointerDownRef.current = true; playNote(actualNoteID); }}
                          onPointerUp={(e) => { e.preventDefault(); stopNote(actualNoteID); }}
                          onPointerLeave={(e) => { e.preventDefault(); stopNote(actualNoteID); }}
                          onPointerCancel={(e) => { e.preventDefault(); stopNote(actualNoteID); }}
                          onPointerEnter={(e) => { if (keyPointerDownRef.current && e.buttons > 0) playNote(actualNoteID); }}
                        />
                        
                        {/* 狀態薄膜 */}
                        <path 
                          d={slicePath} 
                          style={zs(0.1)} 
                          className="pointer-events-none transition-colors duration-75"
                          fill={
                            isActive && pressEffect === 'glow' ? 'rgba(255, 255, 255, 0.25)' :
                            isActive && pressEffect === 'depress' ? 'rgba(0, 0, 0, 0.5)' :
                            'transparent'
                          }
                        />


                        {/* 琴鍵上的數字：多個八度時只標在最外圈（最低八度）的琴鍵上，所有八度共用。數字是與根音的距離（0 = 根音），固定在琴鍵上、隨碗一起轉動 */}
                        {ringIndex === octaveCount - 1 && (
                          <g style={{ transform: `translate(${innerX}px, ${innerY}px)${tilted ? ' translateZ(0.2px)' : ''}` }}>
                            <g data-num-counter>
                              <text x={0} y={textYOffset} textAnchor="middle" fill={textColor} fontSize={textFontSize} fontWeight="400" className="pointer-events-none transition-colors select-none tracking-widest drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]">
                                {basePitch}
                              </text>
                            </g>
                          </g>
                        )}
                      </g>

                    </g>
                  );
                }))}

                {/* 標記點（位於木碗向天面，獨立於琴鍵）：位置就是音階音級（數字），隨整個碗轉動；根音以一圈外圈標示（點不放大）。沒選音階時只有根音標記 */}
                <g className="pointer-events-none"
                   style={{ ...(tilted ? { transform: 'translateZ(0.2px)' } : {}), transformStyle: flat3d }}>
                  {(selectedScale === 'none' ? [0] : scaleData[selectedScale]).map(deg => {
                    const a = (deg / 12) * Math.PI * 2 - Math.PI / 2;
                    const mx = (keyboardOuterRadius + 14) * Math.cos(a), my = (keyboardOuterRadius + 14) * Math.sin(a);
                    const isRootDot = deg === 0;
                    const dotR = 3.5;   // 所有點同樣大小；根音以外圈標示（不放大點）
                    return (
                      <g key={deg}>
                        <circle cx={mx} cy={my + 1.5} r={dotR} fill="rgba(255,255,255,0.25)" />
                        <circle cx={mx} cy={my} r={dotR} fill="#1a0804" />
                        {isRootDot && <circle cx={mx} cy={my} r={7} fill="none" stroke="#1a0804" strokeWidth={1.5} />}
                      </g>
                    );
                  })}
                </g>
                {/* 旋轉中的視覺提示：標記外圈亮起 */}
                <g style={tilted ? { transform: 'translateZ(0.3px)' } : undefined}>
                  {rootEditing && <circle cx={0} cy={-(keyboardOuterRadius + 14)} r={13} fill="rgba(201,171,115,0.28)" stroke="#c9ab73" strokeWidth={2} className="pointer-events-none sb-pop" />}

                </g>
                </g>

                {/* 顯示音名：預設完全不動；根音置頂開啟時與整個碗一起剛體旋轉。驅動群組本身不畫任何東西，只提供與碗同步的 CSS 動畫角度 */}
                <g data-view="names" ref={nameDriverRef} style={{ transform: 'rotate(calc(var(--view) * 1deg))', transition: rotTransition }} />
                <NameRing angle={viewSpin} visible={showNoteNames} bowlRadius={bowlRadius} tilted={tilted} driverRef={nameDriverRef} ms={rotMs} />
              </g>

              {/* 中心按鈕群組：整個圓鈕（含數字「0」與小圓點）固定在琴鍵上，跟著碗一起轉 */}
              <g data-bowl="center" style={{ transform: 'rotate(calc(var(--bowl) * 1deg))', transition: rotTransition, transformStyle: flat3d }}>
              <g className="center-container pointer-events-auto transition-all duration-75"
                 style={{ 
                   transform: tilted ? (centerActive && pressEffect === 'depress' ? 'translateZ(-5px)' : 'translateZ(0px)') : 'none', 
                   transformBox: 'view-box',
                   transformOrigin: '50% 50%',
                   transformStyle: flat3d
                 }}
              >
                {(tilted ? [10, 8, 6, 4, 2] : [10, 2]).map(depth => (
                  <circle 
                    key={`center-thickness-${depth}`} 
                    cx={0} cy={0} r={centerRadius - 2} 
                    fill="#6e2a14" 
                    stroke="#6e2a14" 
                    strokeWidth={2}
                    style={depthStyle(depth)} 
                  />
                ))}

                {(tilted ? [
                  { z: 1.5, sw: 2.0 },
                  { z: 1.0, sw: 1.3 },
                  { z: 0.5, sw: 0.6 }
                ] : [{ z: 1.5, sw: 2.0 }]).map((layer) => (
                  <circle 
                    key={`center-bevel-${layer.z}`} 
                    cx={0} cy={0} r={centerRadius - 2} 
                    fill="#85351a" 
                    stroke="#85351a" 
                    strokeWidth={layer.sw}
                    style={zs(-layer.z)} 
                  />
                ))}

                <circle cx={0} cy={0} r={centerRadius - 2} fill="url(#center-key-grad)" className="cursor-pointer touch-none transition-colors" 
                  filter={gapStyle === 'shadow' ? "url(#key-inner-shadow)" : "none"}
                  style={zs(0)}
                  onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); keyPointerDownRef.current = true; playNote(CENTER_NOTE_ID); }}
                  onPointerUp={(e) => { e.preventDefault(); stopNote(CENTER_NOTE_ID); }}
                  onPointerLeave={(e) => { e.preventDefault(); stopNote(CENTER_NOTE_ID); }}
                  onPointerCancel={(e) => { e.preventDefault(); stopNote(CENTER_NOTE_ID); }}
                  onPointerEnter={(e) => { if (keyPointerDownRef.current && e.buttons > 0) playNote(CENTER_NOTE_ID); }}
                  onContextMenu={(e) => e.preventDefault()}
                />
                
                <circle 
                  cx={0} cy={0} r={centerRadius - 1} 
                  style={zs(0.1)} 
                  className="pointer-events-none transition-colors duration-75"
                  fill={
                    centerActive && pressEffect === 'glow' ? "rgba(255, 255, 255, 0.25)" :
                    centerActive && pressEffect === 'depress' ? "rgba(0, 0, 0, 0.5)" :
                    "transparent"
                  } 
                />

                {/* 中心鍵標示：「0」的正中心對準圓心，上方加一個小圓點（與外圈的音級 0 區分，表示最高音的 C） */}
                <circle cx={0} cy={-zeroInk.h / 2 - 0.12 * centerFontSize - Math.max(1.2, centerFontSize * 0.1)} r={Math.max(1.2, centerFontSize * 0.1)} fill="#e6c498"
                  style={zs(0.2)}
                  className="pointer-events-none select-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]" />
                <text ref={zeroTextRef} x={zeroInk.dx} y={zeroInk.dy} style={zs(0.2)} textAnchor="start" fill="#e6c498"
                  fontSize={centerFontSize} fontWeight="400"
                  className="pointer-events-none select-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]">{centerLabel}</text>
              </g>
              </g>
            </g>
          </svg>
        </div>
      </div>

      {/* 左側面板 - 學習功能 */}
      <div className={`absolute top-0 bottom-0 left-0 z-10 p-2 sm:p-4 pt-28 sm:pt-36 flex items-center transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] pointer-events-none ${isLeftOpen ? 'translate-x-0' : '-translate-x-[calc(100%-48px)]'}`} style={{ bottom: bottomReserve }}>
        <div 
          className="panel-container touch-pan-y w-[85vw] sm:w-[320px] max-h-full overflow-y-auto bg-neutral-900/90 border border-neutral-700/50 rounded-2xl shadow-[0_0_40px_rgba(0,0,0,0.3)] p-6 pointer-events-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          onPointerDown={(e) => e.stopPropagation()} 
        >
          <h2 className="text-xl font-normal font-['Jura'] mb-6 tracking-wider text-neutral-200">{t.learningTools}</h2>
          <div className="flex flex-col gap-5">
            <div>
              {!OCTAVES_IN_BAR && (
              <div className="mb-3">
                <label className="flex items-center gap-2 text-xs text-neutral-400 font-normal uppercase tracking-widest mb-1.5 pl-1">
                  {t.octaves}
                  <BetaBadge t={t} />
                </label>
                <div className="flex gap-2">
                  {[1, 2, 3].map(n => (
                    <button key={n} onClick={() => setOctaveCount(n)}
                      className={`flex-1 py-2.5 rounded-lg text-sm font-normal font-['Jura'] transition-all ${octaveCount === n ? 'bg-[#8a6d3b] text-white border border-[#c9ab73] shadow-[0_0_15px_rgba(138,109,59,0.5)]' : 'bg-neutral-800/80 text-neutral-400 border border-neutral-700/50 hover:text-white hover:bg-neutral-700'}`}
                    >{n}</button>
                  ))}
                </div>
              </div>
              )}

              <ToggleRow label={t.noteNames} checked={showNoteNames} onChange={() => setShowNoteNames(!showNoteNames)} />

              <ToggleRow label={t.rotateView} checked={viewUnlocked} onChange={() => setViewUnlocked(!viewUnlocked)} />
              {MIDI_OUT && (
                <div className="sb-midi">
                  <ToggleRow label={t.midiOut} checked={midiOn} onChange={toggleMidi} />
                  {midiOn && midiStatus === 'ok' && (<>
                    <label className="sb-midi-port"><span>{t.midiPort}</span>
                      <span className="sb-selwrap"><select value={midiPort} onChange={(e) => setMidiPort(e.target.value)} className="sb-select">{midiPorts.map(p => <option key={p.id} value={p.id} className="bg-neutral-900 text-white">{p.name}</option>)}</select><span className="sb-caret" aria-hidden="true">▼</span></span>
                    </label>
                    <ToggleRow label={t.midiInternal} checked={midiInternal} onChange={() => setMidiInternal(!midiInternal)} />
                  </>)}
                  {midiOn && midiStatus !== 'ok' && midiStatus !== 'idle' && (
                    <p className="sb-midi-note" role="status">{midiStatus === 'unsupported' ? t.midiUnsupported : midiStatus === 'denied' ? t.midiDenied : t.midiNone}</p>
                  )}
                </div>
              )}
            </div>

            {/* 操作提示 */}
            
          </div>
        </div>
        
        <button 
          onClick={() => setIsLeftOpen(!isLeftOpen)} 
          onPointerDown={(e) => e.stopPropagation()} 
          className="pointer-events-auto ml-1 h-16 w-10 flex items-center justify-center bg-neutral-800/85 border border-neutral-700/50 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-700 transition-colors shadow-xl"
        >
          {isLeftOpen ? '◀' : '▶'}
        </button>
      </div>

      {/* 畫面最下方：一條細列（左→右）Sustain｜Scale Markers（語言切換 EN／中文獨立放在右下角；介面只顯示其中一種語言）。根音是直接在圓盤上長按根音標記後旋轉設定 */}
      <div ref={barRef} className="sb-bar" onPointerDown={(e) => e.stopPropagation()}>
        <div className="sb-pill sb-strip">
          <button type="button" role="switch" aria-checked={sustain} onClick={() => setSustain(!sustain)} className={`sb-sw sb-sustain${sustain ? ' sb-on' : ''}`}>
            <span className="sb-sw-text">{t.sustain}</span>
            <span className="sb-track"><span className="sb-knob" /></span>
          </button>

          <span className="sb-div" aria-hidden="true" />

          <div className={`sb-scale${selectedScale !== 'none' ? ' sb-on' : ''}`}>
            <label htmlFor="scale-select" className="sb-scale-label">{t.scale}<span className="sb-more">{t.scaleMore}</span>{t.colon}</label>
            <span className="sb-selwrap">
            <select id="scale-select" value={selectedScale} onChange={(e) => setSelectedScale(e.target.value)} className="sb-select">
              {scaleGroups.map(g => g.id ? (
                <optgroup key={g.id} label={t.groups[g.id]} className="bg-neutral-900 text-neutral-400">
                  {g.keys.map(k => <option key={k} value={k} className="bg-neutral-900 text-white">{t.scales[k]}</option>)}
                </optgroup>
              ) : g.keys.map(k => <option key={k} value={k} className="bg-neutral-900 text-white">{t.scales[k]}</option>))}
            </select>
            <span className="sb-caret" aria-hidden="true">▼</span>
            </span>
            <span className="sb-beta"><BetaBadge t={t} /></span>
          </div>


        {OCTAVES_IN_BAR && (<>
          <span className="sb-div sb-oct-div" aria-hidden="true" />
          <div className="sb-oct">
            <div className={`sb-scale${octaveCount > 1 ? ' sb-on' : ''}`}>
              <label htmlFor="octave-select" className="sb-scale-label sb-oct-label">{t.octaves}{t.colon}</label>
              <span className="sb-selwrap">
                <select id="octave-select" value={octaveCount} onChange={(e) => setOctaveCount(Number(e.target.value))} className="sb-select">
                  {[1, 2, 3].map(n => <option key={n} value={n} className="bg-neutral-900 text-white">{n}</option>)}
                </select>
                <span className="sb-caret" aria-hidden="true">▼</span>
              </span>
              <span className="sb-beta"><BetaBadge t={t} /></span>
            </div>
          </div>
        </>)}
        </div>

        {/* 介面語言：獨立的小膠囊，放在右下角，與延音開關的滑軌同一條水平線、同樣高度（窄螢幕放不下時疊在細列正上方）。EN／中文二選一，記住選擇；按鈕文字永遠用各自的語言顯示 */}
        <div ref={dockRef} className="sb-langdock">
          <div className="sb-lang" role="group" aria-label={t.language}>
            <button type="button" lang="en" aria-pressed={lang === 'en'} className={lang === 'en' ? 'sb-on' : ''} onClick={() => setLang('en')}>EN</button>
            <button type="button" lang="zh-Hant" aria-pressed={lang === 'zh'} className={lang === 'zh' ? 'sb-on' : ''} onClick={() => setLang('zh')}>中文</button>
          </div>
        </div>
      </div>
    </div>
  );
}

const root = createRoot(document.getElementById('root'));
root.render(<App />);
