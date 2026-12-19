import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed } from '../src/feed.js';

test('las imágenes dentro del HTML salen con la URL correcta', () => {
  const xml = `<rss version="2.0"><channel><title>t</title><item><title>Hola</title><guid>1</guid><link>https://x.com/a/status/1</link>
    <description><![CDATA[Texto<img src="https://pbs.twimg.com/media/A?format=jpg&amp;name=orig">]]></description></item></channel></rss>`;
  const [it] = parseFeed(xml).items;
  assert.equal(it.image, 'https://pbs.twimg.com/media/A?format=jpg&name=small');
  assert.equal(it.url, 'https://x.com/a/status/1');
});
