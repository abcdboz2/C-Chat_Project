// Ranked by books marked finished. The source publishes weeks, not days.
const source = 'https://www.goodreads.com/book/most_read?category=all&country=US&duration=w'
const snapshot = {
  date: '2026-12-20',
  books: [
    ['Peculiar Stars', 'Rebecca Yarros'],
    ['A Married Little Christmas', 'Abby Jimenez'],
    ['Mad Mabel', 'Sally Hepworth'],
    ['Yesteryear', 'Caro Claire Burke'],
    ['The Calamity Club', 'Kathryn Stockett'],
    ['A Court of Splintered Harmony', 'Sarah J. Maas'],
    ['Christmas Staycation', 'Meghan Quinn'],
    ['The Witch', 'Freida McFadden'],
    ['Threshing Day', 'Rebecca Yarros'],
    ['Sunrise on the Reaping', 'Suzanne Collins']
  ]
}

function normalize(value) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }
  return value.replace(/&(\w+|#39);/g, (match, entity) => entities[entity] ?? match)
    .replace(/\s+/g, ' ').trim().slice(0, 160)
}

// Only extract title and author text from the public chart. Never proxy HTML.
async function fetchChart() {
  const response = await fetch(source, {
    headers: { accept: 'text/html', 'user-agent': 'C-Chat/1.0 (weekly reading chart)' },
    signal: AbortSignal.timeout(4200), redirect: 'manual'
  })
  if (!response.ok) throw new Error('Chart unavailable')
  let page = '', row
  const rows = []
  const rewrite = new HTMLRewriter()
    .on('body', { text(chunk) { if (page.length < 30000) page += chunk.text } })
    .on('tr', {
      element(el) {
        const entry = { title: '', author: '' }
        row = entry
        el.onEndTag(() => {
          if (entry.title && entry.author) rows.push([entry.title, entry.author])
          row = null
        })
      }
    })
    .on('tr a', {
      element(el) {
        if (!row) return
        const entry = row
        const href = el.getAttribute('href') || ''
        const field = href.includes('/book/show/') ? 'title' : href.includes('/author/show/') ? 'author' : ''
        if (!field || entry[field]) return
        entry.active = field
        entry.value = ''
        el.onEndTag(() => {
          entry[field] = normalize(entry.value)
          entry.active = null
        })
      },
      text(chunk) { if (row?.active) row.value += chunk.text }
    })
  await rewrite.transform(response).body.pipeTo(new WritableStream())
  const match = page.match(/generated\s+([A-Z][a-z]{2,8} \d{1,2}, \d{4})/i)
  if (!match || rows.length < 10 || !/Most Read Books This Week/i.test(page)) throw new Error('Unexpected chart')
  return { date: new Date(match[1] + ' 12:00:00 GMT').toISOString().slice(0, 10), books: rows.slice(0, 10) }
}

async function refresh(hub, previous, day) {
  let chart = previous?.chart ?? snapshot
  let updated = false
  try {
    const incoming = await fetchChart()
    if (incoming.date >= chart.date && incoming.date <= day) {
      chart = incoming
      updated = true
    }
  } catch { /* Preserve the dated chart on network or markup errors. */ }
  const result = { day, chart, updated }
  await hub.ctx.storage.put('weekly-books', result)
  return result
}

export async function readChart(hub) {
  const day = new Date().toISOString().slice(0, 10)
  let entry = await hub.ctx.storage.get('weekly-books')
  if (entry?.day !== day) {
    hub.refreshing ??= refresh(hub, entry, day).finally(() => { hub.refreshing = null })
    entry = await hub.refreshing
  }
  return Response.json({ ...entry.chart, source, cached: !entry.updated, checked: entry.day },
    { headers: { 'Cache-Control': 'public, max-age=900' } })
}
