import { $, esc, icon, topics, badge, button, dateLabel, avatar, avatars, dialog, error, notify, password } from './ui.js'
import { videos, books } from './explore.js'

const main = $('#main')
const modal = $('#modal')
const nav = [['home','Home','house'],['chats','Chats','messages-square'],['videos','Videos','square-play'],['books','Books','book-open']]
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem('cc.' + key)) ?? fallback } catch { return fallback }
}
const save = (key, value) => {
  try { localStorage.setItem('cc.' + key,JSON.stringify(value)) }
  catch { notify('This browser cannot save your profile.') }
}
const token = read('token', Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,'0')).join(''))
save('token', token)
const names = ['Skye','Luna','Ivy','Sunny','Nova','Misty','Coco','Poppy','River','Kai','Jade','Robin']
let profile = read('profile', { nickname: names[parseInt(token.slice(0,2),16) % names.length], avatar: 0 })
let favorites = new Set(read('stars',[]))
let socket, me, retry = 0, ready = false, rooms = [], loaded = false
let active, pending, filter = 'all', search = '', page, lastPage = 'home'
const here = () => location.hash.slice(1) || 'home'
const lookup = id => rooms.find(r => r.id === id)
const current = () => lookup(active?.id)
const newRoom = `<button class="primary" data-action="create">${icon('plus',21)}New room</button>`
const tabs = { all: 'All rooms', favorites: 'Favorites', private: 'Private' }
const star = id => {
  const marked = favorites.has(id)
  const title = (marked ? 'Unfavorite ' : 'Favorite ') + lookup(id)?.title
  return `<button type="button" data-action="star" data-id="${id}" aria-label="${esc(title)}" title="${esc(title)}"
    class="round star" aria-pressed="${marked}">${icon('star',21)}</button>`
}
function showProfile() {
  $('#profile').innerHTML = `<span class="face">${avatar(profile.avatar)}</span><span class="nickname">${esc(profile.nickname)}</span>${icon('chevron-down',16)}`
  if ($('#greeting')) $('#greeting').textContent = profile.nickname
}
function openProfile() {
  dialog('Your profile',`<fieldset><legend>Choose your avatar</legend><div class="choose faces">
    ${avatars.map((label, i) => `<label><input type="radio" name="avatar" value="${i}" aria-label="${label}" ${i===profile.avatar?'checked':''}>${avatar(i)}</label>`).join('')}
    </div></fieldset>
    <label>Nickname<input name="nickname" value="${esc(profile.nickname)}" required maxlength="22" autocomplete="off"></label>
    <p class="hint">This name appears on new messages. Your profile, room controls and favorites stay in this browser. Pick a nickname that keeps personal details private.</p>`, 'Save changes', data => {
    const nickname = data.get('nickname').trim()
    if (!nickname) return error('Please enter a nickname.')
    profile = { nickname, avatar: Number(data.get('avatar')) }
    save('profile',profile)
    showProfile()
    modal.close()
    notify('Profile updated')
  })
}
function directory() {
  if (!$('#directory')) return
  const visible = rooms.filter(r => (filter === 'all' || (filter === 'favorites' ? favorites.has(r.id) : r.locked))
    && (r.title + ' ' + r.description).toLowerCase().includes(search.trim().toLowerCase()))
  const shown = page === 'home' ? visible.slice(0,5) : visible
  let empty = !loaded ? 'Connecting to rooms…' : search ? 'No rooms match your search.' :
    filter === 'favorites' ? 'Tap the star next to a room to save it here.' : 'No private rooms yet. Create one with a password.'
  $('#directory').innerHTML = shown.length ? shown.map(room =>
    `<div class="room-row"><a class="room-link" href="#room/${room.id}">${badge(room.topic)}
      <div class="room-copy"><h3>${esc(room.title)}${room.locked?icon('lock-keyhole',15):''}</h3>
      <span>${esc(room.description || (room.locked ? 'Password required' : 'Everyone is welcome'))}</span></div>
      ${room.online ? `<span class="count"><i></i>${room.online} online</span>` :
        `<span class="kind">${icon(room.locked?'lock-keyhole':'globe',15)}${room.locked?'Private':'Public'}</span>`}
      </a>${star(room.id)}</div>`).join('') :
    `<div class="empty">${icon(search?'search':filter==='favorites'?'star':'message-circle',30)}<p>${empty}</p></div>`
  if ($('#see-all')) $('#see-all').hidden = visible.length <= 5
  document.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === filter))
}
function lobby() {
  const home = page === 'home'
  main.innerHTML = (home ? `<section class="hero"><div class="welcome">
    <div class="date">${icon('calendar-days',16)}<span id="today">${dateLabel()}</span></div>
    <h1>Hey, <span id="greeting">${esc(profile.nickname)}</span>!<svg class="doodle" viewBox="0 0 52 48" aria-hidden="true"><path d="M23 39C13 32 0 14 10 8Q19 2 25 18C37-3 58 9 41 26Q34 34 23 39Z" fill="#ffb4ce" stroke="#f075a0" stroke-width="3.7" stroke-linejoin="round" transform="rotate(11 26 24)"/></svg></h1>
    <p>Chat, watch, or find your next read.</p>${newRoom}
    </div></section>` : '') +
   `<div class="${home?'columns':'wide'}"><section class="rooms">
    <div class="row heading"><h2>Chat rooms</h2>${home?'':newRoom}
    </div>
    <div class="filters">
      <div class="tabs">${Object.entries(tabs).map(([v,label]) => `<button data-action="filter" data-filter="${v}">${v==='favorites'?icon('star',16):v==='private'?icon('lock-keyhole',15):''}${label}</button>`).join('')}</div>
      <label class="search">${icon('search',17)}<input type="search" id="search" placeholder="Search rooms" aria-label="Search rooms" value="${esc(search)}"></label>
    </div>
    <div class="sheet"><div id="directory"></div>${home?`<a id="see-all" href="#chats" hidden>View all rooms ${icon('arrow-right',17)}</a>`:''}</div>
   </section>
   ${home?`<aside><div class="row heading"><h2>Explore ${icon('sparkles',22)}</h2></div>
    <div class="shortcuts">${[['videos','Video lounge','Watch with YouTube or Piped'],['books','Book nook','Top reads on Goodreads']].map(([id,title,caption]) =>
      `<a class="shortcut ${id}" href="#${id}"><div><h3>${title}</h3><p>${caption}</p>
      <span class="go">${icon('arrow-right',21)}</span></div>
      <img src="/assets/${id}.svg" alt=""></a>`).join('')}</div>
   </aside>`:''}</div>`
  $('#search').oninput = e => { search = e.target.value; directory() }
  directory()
}
function createRoom() {
  dialog('New room', `<label>Room name<input autofocus required maxlength="40" name="title" placeholder="e.g. Weekend plans" autocomplete="off"></label>
    <label>Description <small>Optional</small><input name="description" maxlength="90" placeholder="What are you chatting about?"></label>
    <fieldset><legend>Room icon</legend><div class="choose topics">${Object.entries(topics).map(([id,label]) =>
      `<label title="${label}"><input name="topic" type="radio" value="${id}" aria-label="${label}" ${id==='cloud'?'checked':''}>${badge(id)}</label>`).join('')}</div></fieldset>
    <fieldset><legend>Who can join?</legend><div class="choose access">
    <label><input type="radio" name="access" value="public" checked><span>${icon('globe',18)} Public</span></label>
    <label><input type="radio" name="access" value="private"><span>${icon('lock-keyhole',17)} Private</span></label></div></fieldset>
    <div id="secure"></div>`,'Create room', data => {
      if (!data.get('title').trim()) return error('Enter a room name.')
      modal.querySelector('.primary').disabled = true
      pending = 'create'
      send('create', { title: data.get('title'), description: data.get('description'), topic: data.get('topic'),
        locked: data.get('access')==='private', password: data.get('password') })
    })
  const change = () => {
    $('#secure').innerHTML = $('#modal form').elements.access.value === 'private' ?
      password(false) + '<p class="hint">Only messages are locked. Everyone can see the name and description. Share a new passphrase separately and keep it safe. It can’t be recovered.</p>' :
      '<p class="hint">Anyone with the site link can read and post messages.</p>'
  }
  modal.querySelectorAll('[name=access]').forEach(input => input.onchange = change)
  change()
}
function unlock(room) {
  dialog(room.title,`<p class="hint">This room is private. Ask the creator for the password.</p>${password(true)}`,'Join room', data => {
    pending = room.id
    modal.querySelector('.primary').disabled = true
    send('join', { id: room.id, password: data.get('password') })
  })
  $('#modal input').focus()
}
function messageHTML(m) {
  const mine = m.author === me
  return `<article data-message="${m.id}" class="message ${mine?'mine':''}">${avatar(m.avatar)}
    <div><div class="author"><b>${esc(m.nickname)}</b><span>#${m.author.slice(0,5)}</span>
    <time title="${new Date(m.sent).toLocaleString()}">${new Date(m.sent).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}</time>
    ${mine || active.owner ? button('remove','Delete message','trash',`data-message-id="${m.id}"`):''}</div>
    <p dir="auto">${esc(m.body)}</p></div></article>`
}
function showRoom() {
  const room = current()
  main.innerHTML = `<section class="sheet conversation">
    <div class="room-head"><a class="round" href="#${lastPage}" aria-label="Leave room">${icon('arrow-left')}</a>
    ${badge(room.topic)}<div class="room-copy"><h2>${esc(room.title)}</h2>
    <span>${room.locked?'Private':'Public'} · <span id="presence">${room.online} online</span></span></div>
    ${star(room.id)}${button('share','Copy room link','link')}${active.owner?button('delete','Delete room','trash'):''}</div>
    <div id="history" role="log" aria-label="Chat messages">
      <div class="intro">${badge(room.topic)}<h2>${esc(room.title)}</h2><p>${esc(room.description)}</p>
      <small>${room.locked?'Anyone with the password can read these messages.':'Anyone can read this room. Keep personal information private.'}</small></div>
      ${active.messages.map(messageHTML).join('')}</div>
    <form id="compose">${button('emoji','Choose emoji','face-slightly-smiling')}
      <input aria-label="Message" placeholder="Write a message…" name="body" required maxlength="1000" autocomplete="off">
      <button class="primary send" aria-label="Send message">${icon('send-horizontal',22)}</button>
      <div id="emojis" hidden>${['💗','😂','🥹','😭','😎','👋','👍','🎉','✨','🤍','🌷','💀'].map(e=>`<button type="button" data-action="insert">${e}</button>`).join('')}</div>
    </form></section>`
  $('#history').scrollTop = $('#history').scrollHeight
  $('#compose').onsubmit = e => {
    e.preventDefault()
    const field = e.target.elements.body
    if (!field.value.trim() || !ready) return
    if (send('post', { id: room.id, body: field.value, ...profile })) field.value = ''
    $('#emojis').hidden = true
    field.focus()
  }
}
function enter() {
  const id = here().slice(5)
  const room = lookup(id)
  if (!loaded || !ready || (active && !room)) {
    main.innerHTML = '<p class="empty">Connecting to chat…</p>'
    return
  }
  if (!room) {
    notify('Room unavailable.')
    location.replace('#chats')
  } else if (active?.id === id) {
    if (!$('#history')) showRoom()
    $('#presence').textContent = room.online + ' online'
  } else if (!pending && !modal.open) {
    main.innerHTML = `<div class="empty">${badge(room.topic)}<h2>${esc(room.title)}</h2></div>`
    if (room.locked) unlock(room)
    else { pending = room.id; send('join',{ id }) }
  }
}
function route() {
  const dest = here()
  if (modal.open) modal.close()
  if (active && dest !== 'room/' + active.id) { send('leave'); active = null }
  if (page === 'home' || page === 'chats') lastPage = page
  if (page === 'room' && dest.startsWith('room/') && pending !== 'create') pending = null
  page = dest.startsWith('room/') ? 'room' : nav.some(n => n[0]===dest) ? dest : 'home'
  if (page === 'home') { filter = 'all'; search = '' }
  $('nav').innerHTML = nav.map(([id,label,symbol]) => `<a href="#${id}" ${id===(page==='room'?'chats':page)?'aria-current="page"':''}>${icon(symbol)}${label}</a>`).join('')
  window.scrollTo(0,0)
  if (page === 'room') { main.innerHTML = ''; enter() }
  else if (page === 'videos') videos(main)
  else if (page === 'books') books(main)
  else lobby()
}
function receive(packet) {
  switch (packet.type) {
    case 'ready':
      me = packet.me
      retry = 0
      ready = true
      $('#status').hidden = true
      $('#profile').classList.add('online')
      break
    case 'rooms':
      rooms = packet.rooms
      loaded = true
      if (page === 'room') enter()
      else directory()
      break
    case 'joined': {
      const creation = pending === 'create'
      pending = null
      if ((!creation && here() !== 'room/' + packet.id) || (creation && !modal.open)) { send('leave'); return }
      active = packet
      if (modal.open) modal.close()
      if (creation) location.hash = 'room/' + packet.id
      else enter()
      break
    }
    case 'message': {
      if (active?.id !== packet.id) return
      const log = $('#history')
      active.messages.push(packet.msg)
      if (active.messages.length > 200) active.messages.shift()
      if (!log) return
      const follow = packet.msg.author===me || log.scrollHeight - log.scrollTop - log.clientHeight < 90
      log.insertAdjacentHTML('beforeend', messageHTML(packet.msg))
      if (log.childElementCount > 201) log.querySelector('.message')?.remove()
      if (follow) log.scrollTop = log.scrollHeight
      break
    }
    case 'removed':
      if (packet.id === active?.id) {
        active.messages = active.messages.filter(m => m.id !== packet.messageId)
        $(`[data-message="${packet.messageId}"]`)?.remove()
      }
      break
    case 'deleted':
      active = null
      favorites.delete(packet.id)
      save('stars',[...favorites])
      modal.close()
      location.replace('#chats')
      notify('Room deleted')
      break
    case 'error':
      pending = null
      error(packet.message)
      if (page==='room' && !active && !modal.open) location.replace('#chats')
      break
  }
}
function send(type, data={}) {
  if (socket?.readyState !== 1 || !ready) {
    pending = null
    error('Waiting for a connection. Please try again.')
    return false
  }
  socket.send(JSON.stringify({type,...data}))
  return true
}
function connect() {
  const endpoint = new URL('/api/chat', document.baseURI)
  endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
  socket = new WebSocket(endpoint)
  socket.onopen = () => socket.send(JSON.stringify({ type: 'hello', token }))
  socket.onmessage = e => { if (e.data !== 'pong') receive(JSON.parse(e.data)) }
  socket.onclose = () => {
    active = pending = null
    ready = loaded = false
    $('#profile').classList.remove('online')
    $('#status').hidden = false
    $('#status').textContent = 'Chat disconnected. Reconnecting…'
    if (page === 'room') { modal.close(); enter() }
    if ($('#modal .primary')) $('#modal .primary').disabled = false
    setTimeout(connect, Math.min(15000, 1000 * 2 ** retry++))
  }
}
function cancel() {
  if (page==='room' && !active) location.replace('#'+lastPage)
  modal.close()
}
modal.addEventListener('close', () => {
  if (!modal.open) modal.replaceChildren()
})
modal.oncancel = e => { e.preventDefault(); cancel() }
document.addEventListener('click',async e => {
  const b = e.target.closest('[data-action]')
  const action = b?.dataset.action
  if ($('#emojis') && action !== 'emoji') $('#emojis').hidden = true
  switch (action) {
    case 'profile': openProfile(); break
    case 'create': if (!pending) createRoom(); break
    case 'cancel': cancel(); break
    case 'reveal': {
      const input = b.previousElementSibling
      const reveal = input.type === 'password'
      input.type = reveal ? 'text' : 'password'
      b.innerHTML = icon(reveal?'eye-off':'eye')
      b.title = reveal?'Hide password':'Show password'
      b.setAttribute('aria-label',b.title)
      break
    }
    case 'filter':
      filter = b.dataset.filter
      directory()
      break
    case 'star': {
      const id = b.dataset.id
      if (favorites.has(id)) favorites.delete(id); else favorites.add(id)
      save('stars',[...favorites])
      if (active) b.outerHTML = star(id); else directory()
      break
    }
    case 'emoji': $('#emojis').hidden = !$('#emojis').hidden; break
    case 'insert': {
      const field = $('#compose input')
      if (field.value.length + b.textContent.length <= 1000) field.setRangeText(b.textContent,field.selectionStart,field.selectionEnd,'end')
      field.focus()
      break
    }
    case 'share':
      try { await navigator.clipboard.writeText(location.href); notify('Room link copied') }
      catch { dialog('Room link',`<label>Copy this link<input readonly value="${esc(location.href)}"></label>`,'Done',()=>modal.close()); $('#modal input').select() }
      break
    case 'remove':
      dialog('Delete this message?', '<p>This removes it for everyone in the room.</p>', 'Delete message', () => {
        send('remove', { id:active.id, messageId:Number(b.dataset.messageId) })
        modal.close()
      },true)
      break
    case 'delete':
      dialog('Delete this room?', '<p>The room and all its messages will be permanently removed for everyone.</p>', 'Delete room', () => send('deleteRoom', { id:active.id }), true)
  }
})
window.addEventListener('hashchange', route)
window.addEventListener('storage', e => {
  if (e.key === 'cc.stars') {
    favorites = new Set(read('stars',[]))
    if (active && $('.room-head .star')) $('.room-head .star').outerHTML = star(active.id)
    directory()
  }
  if (e.key === 'cc.profile') { profile = read('profile',profile); showProfile() }
})
showProfile()
route()
connect()
setInterval(() => {
  if (ready && socket.readyState === 1 && !document.hidden) socket.send('ping')
  if ($('#today')) $('#today').textContent = dateLabel()
}, 45000)
