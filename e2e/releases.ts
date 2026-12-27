import path from 'node:path'
import { build, type Plugin } from 'vite'

const LABEL = 'Finish, rounded up'

/**
 * Folders the site can serve. The first is the build that gets published, the others are made-up later ones.
 * The last also has a new font, or at least another name for it.
 */
export const RELEASES = {
  v1: 'dist',
  v2: 'node_modules/.releases/v2',
  v3: 'node_modules/.releases/v3',
}
export type Release = keyof typeof RELEASES

/** What the first column says in each release, so a test can see which one is running. */
export const labelIn = (release: Release) => (release === 'v1' ? LABEL : `${LABEL} ${release}`)

const relabel = (release: Release): Plugin => ({
  name: 'relabel',
  enforce: 'pre',
  transform(code, id) {
    if (path.basename(id) !== 'Chart.tsx') return
    if (!code.includes(LABEL)) this.error(`Chart.tsx no longer says "${LABEL}"`)
    return code.replace(LABEL, labelIn(release))
  },
})

/** Runs once before the tests. */
export default async function buildReleases() {
  process.env.NODE_ENV = 'production'
  const releases = Object.entries(RELEASES) as [Release, string][]
  await Promise.all(
    releases.map(([release, outDir]) =>
      build({
        logLevel: 'error',
        plugins: release === 'v1' ? [] : [relabel(release)],
        build: {
          outDir,
          emptyOutDir: true,
          rolldownOptions: { output: { assetFileNames: `assets/[name]-[hash]${release === 'v3' ? '-new' : ''}[extname]` } },
        },
      }),
    ),
  )
}
