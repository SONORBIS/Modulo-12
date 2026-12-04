# SONORBIS Modulo-12

**Cyclic Isomorphic Controller（循環同構控制器）**

[中文](#中文) · [English](#english)

線上試玩 / Play online: https://YOUR-USERNAME.github.io/modulo-12/

---

## 中文

### 這是什麼

Modulo-12 是一個環形的樂器。一個八度的十二個音平均排成一圈，同樣的音程，在圓上永遠是同樣的距離。不必先學樂理，靠著對音程遠近的感覺，就能更直覺地彈出來。

它只是一個網頁：用手機、平板或電腦的瀏覽器打開就能玩，不需要安裝任何東西。所有聲音都在瀏覽器裡即時合成。

**離線玩**：下載 `index.html` 這一個檔案，之後不用連網路，直接用瀏覽器打開就能玩（建議用電腦）。

### 為什麼做這個

做這個樂器的人，自己就是腦中常有聲音、卻一直不得其門而入的人。在鋼琴上，每換一個調，手的形狀就要重新學；在這裡，同一個形狀從哪裡開始都是同樣的聲音。

### 怎麼玩

1. 點任何一格就會發出聲音，也可以同時按住好幾格。格子上的數字，是這個音和起始音相差幾個半音。
2. 想換起始音（根音）：長按圓盤上方的小圓點，再沿著圓盤轉動。放開後，圓盤會自己轉回來。
3. 下方的控制列可以打開延音（Sustain）、標出音階（Scale Markers）、增加八度（Octaves）；左側面板可以顯示音名。
4. 沒有聲音的話，可以看看裝置是不是開了靜音，或音量太小。

### 一點樂理（給老師與好奇的人）

- 相鄰兩格差一個半音，繞一圈是一個八度。
- 同樣的形狀，永遠是同樣的關係：同時按 0、4、7 是大三和弦，0、3、7 是小三和弦。換了起始音，形狀不變，只是整體變高或變低，這就是「同構」（isomorphic）。
- 0 和 7 是完全五度；圓上正對面的兩格（例如 0 和 6）是三全音。
- 打開音階標記，可以看到每個音階在圓上的形狀。

### 給想一起開發的人

整個樂器是一個單一網頁：介面用 React 寫成，聲音全部用 Web Audio 即時合成，沒有錄好的音檔。程式碼裡的註解是繁體中文。

SONORBIS 正在設計 Modulo-12 的實體版，不久後會開源 3D 模型，歡迎加入打造。敬請期待。

**檔案**

| 檔案 | 用途 |
| --- | --- |
| `index.html` | 建置好的網頁，GitHub Pages 打開的就是它。直接用瀏覽器開也能玩，不需要網路。 |
| `app.jsx` | 全部的程式：介面、聲音合成、手勢。 |
| `custom.css` | 手寫的樣式（下方控制列、說明卡等）。 |
| `tailwind.css` | 已編譯好的 Tailwind CSS v3。 |
| `shell.html` | 網頁的外框，建置時會把 CSS 與程式塞進去。 |
| `build.mjs` | 建置腳本：產生 `index.html`。 |
| `package.json` | 套件與指令。 |
| `tailwind.config.cjs`、`tailwind.input.css` | 重新產生 `tailwind.css` 時用。 |
| `fonts/` | Jura 字體（只保留拉丁字母等常用字元的精簡版），建置時會內嵌進 `index.html`；授權見 `fonts/OFL.txt`。 |

**建置**

需要 Node.js 18 以上。

```sh
npm install
npm run build      # 產生 index.html
```

只有在 `app.jsx` 裡新增或修改 Tailwind class 時，才需要 `npm run css` 重新產生 `tailwind.css`。這一步尚未實際驗證。

**程式重點**

- 琴鍵編號：`noteIndex = 層 × 12 + 位置`，第 0 層是最外圈（最低的八度）；中心鍵的編號是 `CENTER_NOTE_ID = 100`。八度數可選 1 到 3。
- 每個音是一個正弦波振盪器加一個增益節點。
- 介面文字集中在 `STRINGS`（英文 `en`、中文 `zh`）。
- 設定根音時的轉盤電話音效（撥號音、經過各音的聲音、轉回的嗡鳴與脈衝、到位聲）都在 `app.jsx` 的 `DIALTONE`、`ROTARY`、`WHIRR` 區塊，全部即時合成。

**功能開關**

`app.jsx` 開頭附近有一些常數，改了就能開關功能或調整手感：

| 常數 | 作用 |
| --- | --- |
| `SHOW_INTRO` | 第一次開啟時的「怎麼玩」說明卡與右上角的「?」按鈕。 |
| `MIDI_OUT` | 左側面板的 MIDI 輸出（實驗中，公開版預設關閉；需要支援 Web MIDI 的瀏覽器，例如電腦版 Chrome）。 |
| `OCTAVES_IN_BAR` | 八度數放在下方控制列；`false` 會放回左側面板。 |
| `ROTARY_SFX` | 設定根音時的轉盤電話音效，`false` 會整個關掉。 |
| `ROTARY_STEP_SINE` | 轉動根音時，經過的音發出純正弦波；`false` 改成帶音高的「喀」聲。 |
| `DIALTONE_STOP_ON_ROTATE` | 一開始轉動，撥號音就停止。 |
| `DIALTONE_LEVEL` | 撥號音的音量。 |
| `ALIGN_REVERSE` | 放開後轉回的方向與轉動的方向相反。 |
| `ALIGN_LINEAR`、`ALIGN_DEG_PER_S` | 轉回時用固定角速度，以及那個速度（度／秒）。 |
| `ROTARY_HOME_PITCH` | 轉回到位時那一聲的音高。 |
| `WHIRR_LEVEL` | 轉回時嗡鳴聲的音量。 |

### 授權

使用與修改時，請保留這份說明並註明原作者是 SONORBIS。其餘權利目前保留，詳見 [LICENSE](LICENSE)。想做其他用途，可以在這個程式碼庫開一則 issue 詢問。

內嵌的 Jura 字體不屬於上述授權，它採用 SIL Open Font License 1.1，見 [fonts/OFL.txt](fonts/OFL.txt)。

---

## English

### What is this

Modulo-12 is a circular instrument. The twelve notes of the octave are spaced evenly around a wheel, so the same interval is always the same distance apart. Instead of learning theory first, you can play by your sense of how far apart the notes are.

It is a single web page. Open it in any browser on a phone, tablet or computer; nothing to install. Every sound is synthesized live in the browser.

**Play offline**: download the single file `index.html` and open it in a browser; no internet connection is needed (a computer works best).

### Why it exists

It was made by someone who often hears music in their head but never found a way in. On a piano, every key change means learning new hand shapes. Here, a shape always sounds the same, wherever you start.

### How to play

1. Tap any segment to hear it, or hold several at once for a chord. The number on each segment is how many half steps that note is from the starting note.
2. To change the starting note (the root), press and hold the small dot at the top of the wheel, then drag around it. Let go, and the wheel turns itself back.
3. The bar at the bottom adds sustain, marks a scale, or adds octaves. The panel on the left can show note names.
4. No sound? Check that your device is not on silent and the volume is up.

### A little theory (for teachers and the curious)

- Neighbouring segments are one half step apart, and one full turn is an octave.
- The same shape always sounds like the same relationship. Pressing 0, 4 and 7 together gives a major chord; 0, 3 and 7 gives a minor chord. Change the starting note and the shape stays the same; only the overall pitch moves. This is what isomorphic means.
- 0 and 7 are a perfect fifth. Segments directly opposite each other, such as 0 and 6, are a tritone.
- Turn on Scale Markers to see each scale as a shape.

### For developers

The whole instrument is one web page: a React interface, with every sound synthesized in Web Audio and no recorded samples. Code comments are in Traditional Chinese.

SONORBIS is designing a physical version of Modulo-12. The 3D models will be released as open source soon, and you are welcome to help build it. Stay tuned.

| File | Purpose |
| --- | --- |
| `index.html` | The built page. GitHub Pages serves this; it also works when opened directly, with no internet connection. |
| `app.jsx` | All of the code: interface, sound synthesis, gestures. |
| `custom.css` | Hand-written styles. |
| `tailwind.css` | Precompiled Tailwind CSS v3. |
| `shell.html` | Page template; the build inlines the CSS and the bundle into it. |
| `build.mjs` | Build script that writes `index.html`. |
| `fonts/` | A Latin-only subset of the Jura font, embedded into `index.html` at build time; licensed under `fonts/OFL.txt`. |

Build with Node.js 18 or later:

```sh
npm install
npm run build
```

Run `npm run css` only after adding or changing Tailwind classes in `app.jsx`; this step has not been verified yet. The constants near the top of `app.jsx` (`SHOW_INTRO`, `MIDI_OUT`, `ROTARY_SFX`, `ALIGN_LINEAR` and others) switch features on and off; the table in the Chinese section above lists them.

### License

You may use and modify this software as long as you keep the notice and credit SONORBIS as the original author. All other rights are reserved for now; see [LICENSE](LICENSE). For anything else, please open an issue in this repository.

The embedded Jura font is not covered by that notice; it is licensed under the SIL Open Font License 1.1, see [fonts/OFL.txt](fonts/OFL.txt).
