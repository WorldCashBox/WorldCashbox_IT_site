import test from 'node:test';
import assert from 'node:assert/strict';
import { handleContentPublishPost } from './content-publish.mjs';

test('authenticated publication rejects slugs that can escape articles directory', async t => {
  const previous = process.env.CONTENT_HUB_API_KEY; process.env.CONTENT_HUB_API_KEY = 'test-key';
  t.after(() => { if(previous === undefined) delete process.env.CONTENT_HUB_API_KEY; else process.env.CONTENT_HUB_API_KEY=previous; });
  for (const slug of ['../test', 'bad/slug', 'bad.json', 'UPPER', 'bad slug']) {
    let status;
    await handleContentPublishPost({ headers:{ authorization:'Bearer test-key' } }, {}, (_res,code) => { status=code; }, async () => JSON.stringify({ slug, title:'TEST', description:'', sections:[] }));
    assert.equal(status,400,slug);
  }
});
