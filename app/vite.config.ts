import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Lists each part's files in the page, marked with the part's name. The server keeps only the ones the address needs (see shell in
 * server/app.ts), so a phone fetches them together with the main file instead of finding out about them one after another. */
const parts: Plugin = {
  name: 'parts', transformIndexHtml: { order: 'post', handler: (html, { bundle }) => {
    const chunks = Object.values(bundle ?? {}).filter(c => c.type == 'chunk'), need = new Map<string, string[]>(), main = new Set(chunks.filter(c => c.isEntry).flatMap(c => [c.fileName, ...c.imports]))
    const add = (file: string, name: string) => { const c = chunks.find(c => c.fileName == file); if (!c || main.has(file) || need.get(file)?.includes(name)) return; need.set(file, [...need.get(file) ?? [], name]); c.imports.forEach(f => add(f, name)) }
    for (const c of chunks) for (const m of Object.keys(c.modules)) { const name = /(?:web\/src\/|node_modules\/)(public|welcome|today|work|events|people|money|club|cert|qrcode|jsqr)(?:\.tsx|\/)/.exec(m)?.[1]; if (name) add(c.fileName, name) }
    return html.replace('</head>', () => [...need].map(([f, names]) => `<link rel="modulepreload" crossorigin href="/${f}" data-for="${names.join(' ')}">`).join('') + '</head>')
  } },
}
export default defineConfig({ root: 'web', plugins: [react(), parts], build: { outDir: '../dist', emptyOutDir: true, assetsDir: 'app-assets', modulePreload: { polyfill: false } } })
