export const $ = selector => document.querySelector(selector)
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
export const icon = (name, size = 20) => `<svg width="${size}" height="${size}" class="icon" aria-hidden="true"><use href="/assets/icons.svg#${name}"/></svg>`
export const topics = {cloud:'Chat',study:'Coffee',music:'Music',game:'Gaming',book:'Books',flower:'Flower',planet:'Planet',fruit:'Cherries'}
export const badge = topic => `<span class="badge ${topic}"><svg viewBox="0 0 40 40" aria-hidden="true"><use href="/assets/badges.svg#${topic}"/></svg></span>`
export const button = (action,label,symbol,extra='') => `<button type="button" title="${esc(label)}" aria-label="${esc(label)}" class="round" data-action="${action}" ${extra}>${icon(symbol)}</button>`
export const dateLabel = (date = new Date()) => date.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})
export const avatars = ['Kitten','Bunny','Bear','Frog','Puppy','Panda']
export function avatar(id) {
  const fur = ['#fffbf5','#fff','#eeb788','#a7dfad','#ffe0ad','#fff'][id]
  const ears = [
    '<path d="M9 24 8 9Q9 6 12 8l10 9m5 0L37 8q4-2 4 3l-1 14"/><path d="M12 19l-1-7 6 5m15 1 6-6-1 8" stroke="none" fill="#ffb4be"/>',
    '<ellipse cx="16" cy="14" rx="5" ry="12" transform="rotate(-14 16 14)"/><ellipse cx="32" cy="14" rx="5" ry="12" transform="rotate(14 32 14)"/>',
    '<circle cx="12" cy="15" r="8"/><circle cx="36" cy="15" r="8"/>',
    '<circle cx="14" cy="17" r="8"/><circle cx="34" cy="17" r="8"/>',
    '<path fill="#b27859" d="M18 14Q2 7 2 31q10 10 16-17m12 0q16-7 16 17q-10 10-16-17"/>',
    '<g fill="#494964"><circle cx="12" cy="15" r="8"/><circle cx="36" cy="15" r="8"/></g>'
  ][id]
  return `<svg class="avatar a${id}" viewBox="0 0 48 48" aria-hidden="true">
   <g fill="${fur}" stroke="#484262" stroke-width="1.9" stroke-linejoin="round">${ears}
   <path d="M7 29q0-15 17-15t17 15q0 12-17 12T7 29Z"/>
   ${id===0?'<path d="M10 24 10 13 21 18h8l10-5v11" stroke="none"/><path d="M11 19v-7l6 5m15 1 6-6v8" fill="#f7aeb8" stroke="none"/>':''}</g>
   <g fill="#363956"><circle cx="17" cy="27" r="2"/><circle cx="31" cy="27" r="2"/></g>
   <path d="M20 31q2 4 4 0q2 4 4 0" stroke="#484262" fill="none" stroke-linecap="round" stroke-width="1.8"/>
   <path d="M12 31h3m18 0h3" stroke="#ffa8bc" stroke-width="3" stroke-linecap="round"/></svg>`
}
export function dialog(title,body,submit,action,danger=false) {
  const modal = $('#modal')
  modal.innerHTML = `<form><div class="row"><h2 id="dialog-title">${esc(title)}</h2>${button('cancel','Close','x')}</div>
    ${body}<div class="error" role="alert"></div>
    <button class="primary full ${danger?'danger':''}" type="submit">${esc(submit)}</button></form>`
  modal.querySelector('form').onsubmit = e => {
    e.preventDefault()
    $('#modal .error').textContent = ''
    action(new FormData(e.target))
  }
  if (!modal.open) modal.showModal()
}
let timer
export function notify(text) {
  clearTimeout(timer)
  $('#toast').textContent = text
  $('#toast').hidden = false
  timer = setTimeout(() => { $('#toast').hidden = true }, 3000)
}
export function error(message) {
  if (!$('#modal').open) return notify(message)
  $('#modal .error').textContent = message
  $('#modal .primary').disabled = false
}

export const password = existing => `<label>Room password
  <span class="pw"><input required maxlength="128" ${existing?'':'minlength="10"'} type="password" name="password"
  autocomplete="${existing?'current':'new'}-password" placeholder="${existing?'Enter the password':'At least 10 characters'}">
  ${button('reveal','Show password','eye')}</span></label>`

export function videoId(value) {
  value = value.trim()
  const valid = id => /^[\w-]{11}$/.test(id || '') ? id : ''
  if (valid(value)) return value
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value)
    const host = url.hostname.replace(/^(?:www|m|music)\./, '')
    if (host === 'youtu.be') return valid(url.pathname.split('/')[1])
    if (!['youtube.com','youtube-nocookie.com','piped.video', ...servers].includes(host)) return ''
    if (url.pathname === '/watch') return valid(url.searchParams.get('v'))
    if (/^\/(embed|shorts|live)\//.test(url.pathname)) return valid(url.pathname.split('/')[2])
  } catch { /* regular search query */ }
  return ''
}

export const servers = [
  'invidious.tiekoetter.com', 'yt.chocolatemoo53.com',
  'invidious.nerdvpn.de', 'inv.nadeko.net'
]

export function videoLinks(value, server) {
  const host = servers.includes(server) ? server : servers[0]
  const text = value.trim()
  const id = videoId(text)
  if (!id && /^https?:\/\//i.test(text)) return null
  const query = encodeURIComponent(text)
  const watch = id ? 'watch?v=' + id : ''
  return {
    id,
    alternative: 'https://' + host + '/' + (watch || (text ? 'search?q=' + query : '')),
    youtube: 'https://www.youtube.com/' + (watch || (text ? 'results?search_query=' + query : ''))
  }
}
