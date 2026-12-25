import { $, esc, icon, videoLinks, servers, dateLabel } from './ui.js'

const remote = (url, label) => `<a class="secondary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label} ${icon('arrow-up-right',17)}</a>`
const intro = (page, title, description) => `<div class="page-head ${page}"><div>
   <h1>${title}</h1><p>${description}</p></div><img src="/assets/${page}.svg" alt=""></div>`
export function videos(main) {
  main.innerHTML = intro('videos','Video lounge','Search Invidious or paste a link to play a video here.') +
    `<section class="sheet media"><form id="video-search">
    <label class="search">${icon('search')}<input name="query" aria-label="Video search or link" maxlength="400" placeholder="Search or paste a video link" type="search"></label>
    <button type="submit" class="primary">Search</button></form>
    <div class="ideas">${['Lofi study beats','Cozy gaming','Book recs','Drawing tutorials'].map(term =>
      `<button type="button" class="pill">${term}</button>`).join('')}</div>
    <p id="invalid-video" class="error" role="alert"></p>
    <div id="player" hidden></div>
    <div class="sources">
      <label>Invidious server<select id="server">${servers.map(host => `<option>${host}</option>`).join('')}</select></label>
      <div class="row" id="links"></div>
    </div>
    <p class="hint">External links open in a new tab. If playback fails, switch servers and open the video again.</p></section>`
  const form = $('#video-search')
  const input = form.elements.query
  const player = $('#player')
  const selector = $('#server')
  try {
    const saved = localStorage.getItem('cc.videoServer')
    if (servers.includes(saved)) selector.value = saved
  } catch { /* Browsing without storage is fine. */ }
  function update() {
    const links = videoLinks(input.value, selector.value)
    const search = input.value.trim() && !links?.id
    form.querySelector('button').textContent = links?.id ? 'Play here' : 'Search'
    $('#invalid-video').textContent = links ? '' : 'Paste a YouTube or Invidious video link, or enter keywords.'
    $('#links').innerHTML = links ? remote(links.alternative, search?'Search Invidious':'Open Invidious') +
      remote(links.youtube, search?'Search YouTube':'Open YouTube') : ''
    if (player.dataset.id !== links?.id) {
      player.replaceChildren()
      player.hidden = true
      delete player.dataset.id
    }
    return links
  }
  form.onsubmit = event => {
    event.preventDefault()
    const links = update()
    if (!links) return
    if (!links.id) {
      if (!input.value.trim()) { input.focus(); return }
      $('#links a').click()
      return
    }
    player.hidden = false
    player.dataset.id = links.id
    player.innerHTML = `<iframe title="YouTube video" allow="encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube-nocookie.com/embed/${links.id}" allowfullscreen></iframe>`
  }
  selector.onchange = () => {
    try { localStorage.setItem('cc.videoServer',selector.value) } catch {}
    update()
  }
  input.oninput = update
  document.querySelectorAll('.ideas button').forEach(b => b.onclick = () => {
    input.value = b.textContent
    update()
    input.focus()
  })
  update()
}
export async function books(main) {
  main.innerHTML = intro('books','Book nook',dateLabel() + ' · Goodreads’ most-read books in the U.S.') +
    `<section id="chart"><p class="empty">Opening the bookshelf…</p></section>`
  const section = $('#chart')
  try {
    const response = await fetch('/api/books')
    if (!response.ok) throw new Error()
    const { date, books, cached, source } = await response.json()
    const day = new Date(date + 'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})
    section.innerHTML = `<div class="row chart-header"><div><h2>Weekly top 10</h2>
      <p class="hint">${cached ? 'Saved chart' : 'Chart published'} · ${esc(day)}</p></div>
      ${remote(source,'Full chart')}</div>
      <ol class="chart">${books.map(([title, author],index) => `<li>
        <a target="_blank" rel="noopener noreferrer" class="sheet title-link" href="https://www.goodreads.com/search?q=${encodeURIComponent(title+' '+author)}">
          <span class="spine">${String(index+1).padStart(2,'0')}</span>
          <div><h3>${esc(title)}</h3><span>${esc(author)}</span></div>${icon('arrow-up-right',18)}
        </a></li>`).join('')}</ol>
      <p class="hint">Ranked by books readers marked as finished. ${cached ? 'The live chart was unavailable, so you’re seeing a saved list.' : 'C-Chat checks for a new list once a day.'}</p>`
  } catch {
    section.innerHTML = '<p class="empty">Unable to load the chart. ' + remote('https://www.goodreads.com/book/most_read?category=all&country=US&duration=w','See Goodreads') + '</p>'
  }
}
