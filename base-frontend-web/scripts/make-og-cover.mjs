import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outPath = join(root, 'public', 'og', 'cover.jpg')

const toDataUri = (filePath, mime) => `data:${mime};base64,${readFileSync(filePath).toString('base64')}`

const logoUri = toDataUri(join(root, 'src', 'brand', 'customaov.svg'), 'image/svg+xml')
const artUri = toDataUri(
  join(root, 'asset', 'skins', '04-Dau-truong', '35-Hayate-Tu-Di-Thanh-De.jpg'),
  'image/jpeg',
)
const barlowItalicUri = toDataUri(
  join(root, 'src', 'brand', 'fonts', 'barlow-condensed', 'BarlowCondensed_700Bold_Italic.ttf'),
  'font/ttf',
)
const barlowBoldUri = toDataUri(
  join(root, 'src', 'brand', 'fonts', 'barlow-condensed', 'BarlowCondensed_700Bold.ttf'),
  'font/ttf',
)
const interRegularUri = toDataUri(
  join(root, 'src', 'brand', 'fonts', 'inter', 'Inter_400Regular.ttf'),
  'font/ttf',
)
const interBoldUri = toDataUri(
  join(root, 'src', 'brand', 'fonts', 'inter', 'Inter_700Bold.ttf'),
  'font/ttf',
)

const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<style>
  @font-face {
    font-family: 'Barlow Condensed';
    src: url('${barlowItalicUri}') format('truetype');
    font-style: italic;
    font-weight: 700;
  }
  @font-face {
    font-family: 'Barlow Condensed';
    src: url('${barlowBoldUri}') format('truetype');
    font-style: normal;
    font-weight: 700;
  }
  @font-face {
    font-family: 'Inter';
    src: url('${interRegularUri}') format('truetype');
    font-weight: 400;
  }
  @font-face {
    font-family: 'Inter';
    src: url('${interBoldUri}') format('truetype');
    font-weight: 700;
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px;
    height: 630px;
    overflow: hidden;
    background: #071324;
    color: #f4faff;
    font-family: 'Inter', sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  .card {
    position: relative;
    width: 1200px;
    height: 630px;
    isolation: isolate;
    background: radial-gradient(ellipse at 82% 18%, #23466a, transparent 58%), #071324;
  }

  .art {
    position: absolute;
    inset: 0;
    z-index: -2;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 82% 24%;
    transform: translateX(130px) scale(1.06);
  }

  .scrim {
    position: absolute;
    inset: 0;
    z-index: -1;
    background:
      linear-gradient(
        90deg,
        #071324 0%,
        #071324 34%,
        rgba(7, 19, 36, 0.94) 47%,
        rgba(7, 19, 36, 0.62) 60%,
        rgba(7, 19, 36, 0.16) 76%,
        rgba(7, 19, 36, 0.28) 100%
      ),
      linear-gradient(
        0deg,
        rgba(7, 19, 36, 0.78) 0%,
        transparent 34%,
        transparent 74%,
        rgba(7, 19, 36, 0.45) 100%
      );
  }

  .frame {
    position: absolute;
    inset: 24px;
    border: 1px solid rgba(247, 201, 116, 0.2);
    border-radius: 14px;
    pointer-events: none;
  }

  .content {
    position: relative;
    height: 100%;
    padding: 76px 84px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 24px;
    max-width: 820px;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 16px;
    flex: none;
  }

  .brand img {
    width: 54px;
    height: 54px;
    display: block;
    filter: drop-shadow(0 6px 18px rgba(247, 201, 116, 0.28));
  }

  .brand-name {
    font-family: 'Barlow Condensed', sans-serif;
    font-style: italic;
    font-weight: 700;
    font-size: 34px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #f4faff;
    white-space: nowrap;
  }

  .brand-name span {
    color: #f7c974;
  }

  h1 {
    flex: none;
    font-family: 'Barlow Condensed', sans-serif;
    font-style: italic;
    font-weight: 700;
    font-size: 86px;
    line-height: 1.08;
    text-transform: uppercase;
    letter-spacing: 0.01em;
    color: #f4faff;
    text-shadow: 0 6px 24px rgba(7, 19, 36, 0.9);
  }

  h1 .gold {
    display: block;
    margin-top: 6px;
    white-space: nowrap;
    background: linear-gradient(180deg, #ffda8c 0%, #f7c974 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    text-shadow: none;
    filter: drop-shadow(0 6px 18px rgba(7, 19, 36, 0.85));
  }

  .rule {
    flex: none;
    width: 210px;
    height: 4px;
    border-radius: 999px;
    background: linear-gradient(90deg, #57c9ff 0%, #f7c974 52%, #ff7286 100%);
  }

  .subtitle {
    flex: none;
    font-size: 26px;
    font-weight: 700;
    line-height: 1.35;
    color: #d6e7f7;
    white-space: nowrap;
    text-shadow: 0 2px 12px rgba(7, 19, 36, 0.9);
  }
</style>
</head>
<body>
  <main class="card">
    <img class="art" src="${artUri}" alt="" />
    <div class="scrim"></div>
    <div class="frame"></div>
    <section class="content">
      <div class="brand">
        <img src="${logoUri}" alt="" />
        <div class="brand-name">Đấu Trường Lập Đội <span>· customAOV</span></div>
      </div>
      <h1>
        Lập đội chơi
        <span class="gold">Custom Liên Quân</span>
      </h1>
      <div class="rule"></div>
      <p class="subtitle">Chia đội cân bằng · Phòng đấu · Giải cộng đồng</p>
    </section>
  </main>
</body>
</html>`

mkdirSync(dirname(outPath), { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  await page.setContent(html, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: outPath, type: 'jpeg', quality: 88 })
} finally {
  await browser.close()
}

const bytes = statSync(outPath).size
const kb = (bytes / 1024).toFixed(1)
console.log(`Wrote ${outPath} (${kb} KB)`)
if (bytes >= 300 * 1024) {
  throw new Error(`OG cover exceeds 300 KB (${kb} KB)`)
}
