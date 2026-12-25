import { $, esc, icon, videoId, dateLabel } from './ui.js'

const remote = (url, label) => `<a class="secondary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label} ${icon('arrow-up-right',17)}</a>`
const intro = (page, title, description) => `<div class="page-head ${page}"><div>
   <h1>${title}</h1><p>${description}</p></div><img src="/assets/${page}.svg" alt=""></div>`
export function videos(main) {
  main.innerHTML = intro('videos','Video lounge','Search for a video or paste a link to watch here.') +
    `<section class="sheet media"><form id="video-search"><label class="search">${icon('search')}
    <input name="query" aria-label="Video search or link" required maxlength="400" placeholder="Search or paste a YouTube link…" type="search"></label>
    <button type="submit" class="primary">Go ${icon('arrow-right',18)}</button></form>
    <div class="ideas">${['Lofi study beats','Cozy gaming','Book recs','Drawing tutorials'].map(term =>
      `<button type="button" class="pill">${term}</button>`).join('')}</div>
    <div id="player"></div>
    <div class="row" id="links"></div>
    <p class="hint">Piped and YouTube open in a new tab. Playback depends on your network and the video’s settings.</p></section>`
  const form = $('#video-search')
  const input = form.elements.query
  const player = $('#player')
  function update(play = false) {
    const text = input.value.trim()
    const id = videoId(text)
    const query = encodeURIComponent(text)
    const path = id ? 'watch?v=' + id : text ? 'results?search_query=' + query : ''
    $('#links').innerHTML = remote('https://piped.video/' + path, text && !id ? 'Search Piped' : 'Open Piped') +
      remote('https://www.youtube.com/' + path, text && !id ? 'Search YouTube' : 'Open YouTube')
    if (play && id) {
      player.innerHTML = `<iframe title="YouTube video" allow="encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube-nocookie.com/embed/${id}" allowfullscreen></iframe>`
    } else if (play && text) {
      player.innerHTML = `<h3>Search for “${esc(text)}”</h3><p>Choose where to search below, then paste a video link here to play it.</p>`
    } else if (!text || !player.querySelector('iframe')) {
      player.innerHTML = `<h3>${icon('circle-play',25)} Watch here</h3><p>Paste a YouTube or Piped video link above and press Go.</p>`
    }
  }
  form.onsubmit = e => { e.preventDefault(); update(true) }
  input.oninput = () => update()
  document.querySelectorAll('.ideas button').forEach(b => b.onclick = () => { input.value = b.textContent; update(true) })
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
