import test from 'node:test'
import assert from 'node:assert/strict'
import { videoId, esc } from '../public/ui.js'

test('links resolve only to a video ID on the allowed video services', () => {
  const id = 'Abc-123_Xyz'
  for (const prefix of ['youtu.be/', 'https://m.youtube.com/watch?v=', 'youtube.com/shorts/', 'https://piped.video/watch?v=']) {
    assert.equal(videoId(prefix + id), id)
  }
  assert.equal(videoId('https://other.example/watch?v=' + id), '')
  assert.equal(videoId('https://youtube.com/watch?v=' + id + '%22'), '')
  assert.equal(videoId('book recs'), '')
})

test('chat HTML and attribute delimiters are escaped', () => {
  assert.equal(esc('<b>"hey" &</b>'), '&lt;b&gt;&quot;hey&quot; &amp;&lt;/b&gt;')
})
