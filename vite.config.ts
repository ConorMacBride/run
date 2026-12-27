import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Puts the script and the styles into the page. As files of their own, one could be gone or get lost while versions
 * change over, and the app would stay blank. Now a version opens whole or not at all.
 *
 * Then writes sw.js: src/sw.js with that page and the names of the other files in front of it.
 */
function wholePage(): Plugin {
  return {
    name: 'whole-page',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html']
        if (page?.type !== 'asset') return this.error('index.html is missing from the build')
        let html = page.source.toString()

        for (const [name, file] of Object.entries(bundle)) {
          const tag = new RegExp(`<(script|link)\\b[^>]*"\\./${name}"[^>]*>(</script>)?`)
          let whole: string
          // Within a page, these would end the script early or turn it into a comment.
          if (file.type === 'chunk') whole = `<script type="module">${file.code.replace(/<(?=\/script|!--)/gi, '\\x3C')}</script>`
          // The addresses in the styles are from their own folder.
          else if (name.endsWith('.css')) whole = `<style>${file.source.toString().replaceAll('url(./', 'url(./assets/')}</style>`
          else continue
          if (!tag.test(html)) return this.error(`the page does not ask for ${name}`)
          html = html.replace(tag, () => whole)
          delete bundle[name]
        }

        // The page holds everything but the font, which it names with its hash. So it changes whenever anything does.
        const version = createHash('sha256').update(html).digest('hex').slice(0, 10)
        page.source = html = html.replace('<html', `<html data-version="${version}"`)
        // The app's text only uses the Latin font file, so the other alphabets are not saved.
        const files = Object.keys(bundle).filter((name) => name.startsWith('assets/') && !/-(latin-ext|vietnamese)-/.test(name))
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
export default defineConfig({ base: './', plugins: [react(), wholePage()] })
