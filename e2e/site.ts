import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { RELEASES, type Release } from './releases'

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'application/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  png: 'image/png',
  woff2: 'font/woff2',
  webmanifest: 'application/manifest+json',
}

/** A stand-in for the live site. A test can publish a release to it, or break it. */
export class Site {
  live: Release = 'v1'
  /**
   * The release before the live one, while copies of it are still handed out. Cloudflare keeps everything but
   * the page itself for up to 10 minutes, so after a release the new page can come with the last sw.js.
   */
  copies: Release | null = null
  /** How long browsers may keep a file without asking again: 10 minutes, as on the live site. */
  maxAge = 600
  /** Cuts every connection. */
  down = false
  /** Answers "not found" for files with this in their name. */
  missing: string | null = null
  /** Holds back files with this in their name until `release` is called. */
  held: string | null = null
  readonly requests: string[] = []
  url = ''

  #letGo = () => {}
  #gate = new Promise<void>((resolve) => (this.#letGo = resolve))
  #server = createServer(async (request, response) => {
    if (this.down) return void request.socket.destroy()
    const { pathname } = new URL(request.url!, 'http://site')
    const file = pathname === '/' ? 'index.html' : pathname.slice(1)
    this.requests.push(file)
    const read = (release: Release) => readFile(path.join(RELEASES[release], file))
    const { live, copies } = this
    if (this.held && file.includes(this.held)) await this.#gate
    try {
      if (this.missing && file.includes(this.missing)) throw new Error('missing')
      const body = await (copies && file !== 'index.html' ? read(copies).catch(() => read(live)) : read(live))
      response.writeHead(200, {
        'content-type': TYPES[file.split('.').pop()!] ?? 'text/plain',
        'cache-control': `max-age=${this.maxAge}`,
        vary: 'Accept-Encoding',
      })
      response.end(body)
    } catch {
      response.writeHead(404).end('Not found')
    }
  })

  async start() {
    await new Promise<void>((resolve) => this.#server.listen(0, 'localhost', resolve))
    this.url = `http://localhost:${(this.#server.address() as AddressInfo).port}/`
  }

  release() {
    this.held = null
    this.#letGo()
  }

  stop() {
    this.release()
    this.#server.closeAllConnections()
    this.#server.close()
  }
}
