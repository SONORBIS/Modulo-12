// 產生 index.html：用 esbuild 把 app.jsx（含 React）打包成一段 JavaScript，
// 再把它和兩份 CSS 一起塞進 shell.html，得到一個不需要任何其他檔案、也不需要網路就能開的單一網頁。
// 用法：npm install 之後執行 npm run build
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const result = await build({
  entryPoints: ['app.jsx'],
  bundle: true,
  minify: true,
  format: 'iife',
  jsx: 'automatic',
  target: 'es2018',
  charset: 'utf8',
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
  write: false,
  logLevel: 'warning',
});
const js = result.outputFiles[0].text.trim();
if (js.includes('</script')) throw new Error('打包結果含有 </script，無法直接內嵌');

const [shell, tailwind, custom] = await Promise.all(
  ['shell.html', 'tailwind.css', 'custom.css'].map((f) => readFile(f, 'utf8')),
);
// Jura 字體直接內嵌成 data URI，離線打開也有正確字體（字體檔與授權見 fonts/）
const font = (await readFile('fonts/Jura-Latin.woff')).toString('base64');
const fontFace = `@font-face{font-family:Jura;font-style:normal;font-weight:300 700;font-display:swap;src:url(data:font/woff;base64,${font}) format("woff")}`;
for (const mark of ['<!--STYLES-->', '<!--BUNDLE-->']) {
  if (shell.split(mark).length !== 2) throw new Error(`shell.html 裡的 ${mark} 必須剛好出現一次`);
}
// 用函式當替換值，避免打包後程式裡的 $& 之類字串被當成替換語法
const html = shell
  .replace('<!--STYLES-->', () => `<style>\n${fontFace}\n</style>\n<style>\n${tailwind.trim()}\n</style>\n<style>\n${custom.trim()}\n</style>`)
  .replace('<!--BUNDLE-->', () => `<script>\n${js}\n</script>`);

await writeFile('index.html', html);
console.log(`index.html：${Buffer.byteLength(html)} bytes`);
