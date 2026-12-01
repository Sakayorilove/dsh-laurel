import { readFile, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

// 控制中心 0.6「基石」：把 DOM/CSS/JS 拼成一份自包含文档，宿主用 iframe + srcDoc 渲染。
// 图片、字体、视频都走宿主路由 /laurel-center/art/center-v06/*，不内联进产物。
const root = new URL('../../', import.meta.url)
const base = new URL('lib/client/center-v06/src/', root)
const read = (p) => readFile(new URL(p, base), 'utf8')

const bundle = await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: ['lib/client/center-v06/src/app.js'],
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
  target: 'chrome110',
  legalComments: 'inline',
})

const js = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const css = await read('style.css')
const html = (await read('index.html'))
  .replace('@@STYLE@@', () => css)
  .replace('@@SCRIPT@@', () => js)

await writeFile(
  new URL('lib/client/center-v06-document.mjs', root),
  `// Generated. 控制中心 0.6「基石」整页文档；素材走 /laurel-center/art/center-v06/。\nexport const CENTER_V06_DOCUMENT = ${JSON.stringify(html)}\n`,
)

console.log('Built center-v06 document: ' + Buffer.byteLength(html) + ' bytes (css ' + Buffer.byteLength(css) + ', js ' + Buffer.byteLength(js) + ')')
console.log('sha256 ' + createHash('sha256').update(html).digest('hex'))
