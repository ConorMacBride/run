import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Writes sw.js: src/sw.js with this build's page and file names in front of it. */
function offlineCopy(): Plugin {
  return {
    name: 'offline-copy',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html']
        if (page?.type !== 'asset') return this.error('index.html is missing from the build')
        const html = page.source.toString()
        // The app's text only uses the Latin font file, so the other alphabets are not saved.
        const files = Object.keys(bundle).filter((name) => name.startsWith('assets/') && !/-(latin-ext|vietnamese)-/.test(name))
        // The page names every hashed file, so it changes whenever any of them does.
        const version = createHash('sha256').update(html).digest('hex').slice(0, 10)
        const worker = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: `const APP = ${JSON.stringify({ version, html, files })}\n${worker}`,
        })
      },
    },
  }
}

// Relative base, so the built site works from any folder on any static host.
export default defineConfig({ base: './', plugins: [react(), offlineCopy()] })
