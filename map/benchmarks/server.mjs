import { build } from 'esbuild'
import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const baseline = process.argv[2]
const bundle = async (entry) =>
  (
    await build({
      entryPoints: [entry],
      bundle: true,
      platform: 'browser',
      format: 'esm',
      define: { BENCHMARK_BASELINE: JSON.stringify(Boolean(baseline)) },
      write: false
    })
  ).outputFiles[0].contents
const client = await bundle(resolve(root, 'benchmarks/client.js'))
const before = baseline ? await bundle(resolve(baseline)) : null
const metadata = {
  currentBundleSha256: createHash('sha256').update(client).digest('hex'),
  baselineSha256: before
    ? createHash('sha256')
        .update(await readFile(baseline))
        .digest('hex')
    : null
}
const files = new Map([
  ['/', [resolve(root, 'benchmarks/index.html'), 'text/html']],
  ['/app.css', [resolve(root, '../static/app.css'), 'text/css']],
  [
    '/leaflet.css',
    [resolve(root, 'node_modules/leaflet/dist/leaflet.css'), 'text/css']
  ],
  [
    '/stops.json',
    [resolve(root, 'benchmarks/fixtures/stops.json'), 'application/json']
  ],
  [
    '/shapes.json',
    [resolve(root, 'benchmarks/fixtures/shapes.json'), 'application/json']
  ]
])
const server = createServer(async (req, res) => {
  try {
    if (req.method === 'POST' && req.url === '/results') {
      let body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 1_000_000) throw new Error('Too large')
      }
      const report = { ...JSON.parse(body), ...metadata }
      await writeFile(
        '/tmp/btt-browser-benchmark.json',
        JSON.stringify(report, null, 2) + '\n'
      )
      console.log(JSON.stringify(report, null, 2))
      res.end('Saved /tmp/btt-browser-benchmark.json')
      return
    }
    if (req.url === '/client.js' || req.url === '/baseline.js') {
      const data = req.url === '/client.js' ? client : before
      if (!data) {
        res.writeHead(404)
        res.end()
        return
      }
      res.setHeader('Content-Type', 'text/javascript')
      res.end(data)
      return
    }
    const file = files.get(req.url)
    if (!file) {
      res.writeHead(404)
      res.end()
      return
    }
    res.setHeader('Content-Type', file[1])
    res.end(await readFile(file[0]))
  } catch (error) {
    res.writeHead(500)
    res.end(String(error))
  }
})
server.listen(4178, '127.0.0.1', () =>
  console.log(
    'Benchmark: http://127.0.0.1:4178 — keep the tab visible while running'
  )
)
