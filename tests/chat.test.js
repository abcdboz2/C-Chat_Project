import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
let upstreamCalls = 0
let simulateFailure = false
const start = () => new Miniflare(convertV4MiniflareOptions({
  modules: ['src/worker.js','src/books.js'].map(path => ({type: 'ESModule', path})), compatibilityDate: '2026-06-01',
  compatibilityFlags: ['nodejs_compat'],
  durableObjects: { HUB: { className: 'ChatHub', useSQLite: true } },
  outboundService: () => {
    upstreamCalls++
    if (simulateFailure) return new Response('Unavailable', { status: 503 })
    const list = Array.from({length: 10}, (_, i) =>
      '<tr><td><a href="/book/show/a"><img src="a"></a><a href="/book/show/a">Title '+i+'</a></td><td><a href="/author/show/a"><span>Author</span></a></td></tr>').join('')
    return new Response('<body>Most Read Books This Week (generated Dec 20, 2026 12:00AM)<table>'+list+'</table></body>')
  }
}))
const backend = start()
const origin = 'https://chat.example'
const connect = (from = origin) => backend.dispatchFetch(origin + '/api/chat', {
  headers: { upgrade: 'websocket', origin: from }
})
const guests = []
after(async () => { for (const ws of guests) ws.close(); await backend.dispose() })

async function client() {
  const { webSocket: ws } = await connect()
  assert.ok(ws)
  guests.push(ws)
  const packets = []
  ws.addEventListener('message', e => packets.push(JSON.parse(e.data)))
  ws.accept()
  function send(type, more = {}) { ws.send(JSON.stringify({ type, ...more })) }
  async function next(type) {
    for (let i = 0; i < 400; i++) {
      const index = packets.findIndex(p => p.type === type)
      if (index !== -1) return packets.splice(index, 1)[0]
      await new Promise(r => setTimeout(r, 10))
    }
    throw new Error('Missing ' + type + ' after ' + packets.map(p => p.type).join(','))
  }
  send('hello', { token: randomBytes(32).toString('hex') })
  await next('ready')
  await next('rooms')
  return { send, next, packets }
}
const post = { body: 'Hello!', nickname: 'Sky', avatar: 2 }
test('reject other origins and plain HTTP access to chat', async () => {
  assert.equal((await connect('https://other.example')).status, 403)
  assert.equal((await backend.dispatchFetch(origin + '/api/chat')).status, 426)
})
test('public rooms support live messages, saved history and author-only deletion', async () => {
  const a = await client(), b = await client()
  const id = 'lounge'
  a.send('join', {id})
  await a.next('joined')
  a.send('post', {id,...post})
  const {msg} = await a.next('message')
  b.send('join', {id})
  assert.equal((await b.next('joined')).messages[0].body, post.body)
  const deletion = { id, messageId: msg.id }
  b.send('remove', deletion)
  await b.next('error')
  a.send('remove', deletion)
  assert.equal((await b.next('removed')).messageId, msg.id)
})
test('private rooms isolate history and live traffic and re-lock after exit', async () => {
  const a = await client(), b = await client()
  const password = 'this is a test passphrase'
  const create = { topic: 'music', title: 'Invite only', locked: true }
  a.send('create', {...create, password: 'short'})
  await a.next('error')
  a.send('create', {...create,password})
  const {id} = await a.next('joined')
  const listing = (await b.next('rooms')).rooms.find(r => r.id === id)
  assert.equal(listing.locked, 1)
  assert.deepEqual(Object.keys(listing).sort(), ['description','id','locked','online','title','topic'])
  b.send('join', {id, password: 'wrong'})
  await b.next('error')
  b.send('post', {id,...post})
  await b.next('error')
  a.send('post', {id,...post})
  await a.next('message')
  b.send('join', {id,password})
  const history = (await b.next('joined')).messages
  assert.equal(history.length, 1)
  assert.ok(!b.packets.some(p => p.type === 'message'))
  b.send('post', {id,...post,body: 'Live'})
  assert.equal((await a.next('message')).msg.body, 'Live')
  b.send('deleteRoom', {id})
  await b.next('error')
  b.send('leave')
  b.send('post', {id,...post})
  await b.next('error')
  b.send('join', {id})
  await b.next('error')
  a.send('deleteRoom', {id})
  await a.next('deleted')
  b.send('join', {id,password})
  await b.next('error')
})
test('book chart parses ten entries and refreshes only once per UTC day', async () => {
  const read = async () => (await backend.dispatchFetch(origin + '/api/books')).json()
  const data = await read()
  assert.equal(data.cached, false)
  assert.equal(data.books.length, 10)
  assert.deepEqual(data.books[0], ['Title 0','Author'])
  assert.deepEqual(await read(), data)
  assert.equal(upstreamCalls, 1)
})
test('book chart uses a dated fallback when the provider fails', async () => {
  const offline = start()
  after(() => offline.dispose())
  simulateFailure = true
  const data = await (await offline.dispatchFetch(origin + '/api/books')).json()
  assert.equal(data.cached, true)
  assert.equal(data.books[0][0], 'Peculiar Stars')
})
