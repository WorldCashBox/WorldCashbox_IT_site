import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function wizardId(session) {
  const { channel, value, replyContact } = session.lead.contact;
  const hex = createHash('sha256').update(JSON.stringify([
    session.sessionId, channel, value, replyContact || '',
  ])).digest('hex');
  return [hex.slice(0,8), hex.slice(8,12), '8'+hex.slice(13,16), 'a'+hex.slice(17,20), hex.slice(20,32)].join('-');
}

export function officeBody(p, id) {
  return {
    external_id: id, formType: 'request', consent: null,
    name: p.name?.trim().slice(0,500) || 'Конструктор сайта',
    phone: p.phone || '', email: p.email || null, city: (p.city || '').slice(0,500),
    serviceTopic: [p.topicLabel, p.topicDetail].filter(Boolean).join(' / ').slice(0,500),
    sourcePage: p.source || 'https://digital.worldcashbox.ru/',
    comment: [p.message, p.timeZone, p.builderBrief?.length && JSON.stringify(p.builderBrief)]
      .filter(Boolean).join('\n').slice(0,5000),
  };
}

export function officeQueue(dir, token, post = fetch) {
  let running = false;
  async function flush() {
    if (running) return;
    running = true;
    try {
      mkdirSync(dir, {recursive:true, mode:0o700});
      for (const file of readdirSync(dir).filter(f => f.endsWith('.json'))) {
        const path = join(dir, file);
        try {
          const result = await post('http://127.0.0.1:8020/api/v1/requests/ingest/digital', {
            method:'POST', redirect:'error', signal:AbortSignal.timeout(6000),
            headers:{'Content-Type':'application/json', 'X-Request-Org':'wcb', Authorization:'Bearer '+token},
            body:readFileSync(path,'utf8'),
          });
          if (!result.ok || !(await result.json()).id) throw new Error();
          unlinkSync(path);
        } catch { console.error('Office delivery pending'); }
      }
    } catch { console.error('Office queue unavailable'); }
    finally { running = false; }
  }
  function enqueue(payload, id = randomUUID()) {
    const path = join(dir, id+'.json');
    mkdirSync(dir, {recursive:true, mode:0o700});
    writeFileSync(path+'.tmp', JSON.stringify(officeBody(payload,id)), {mode:0o600, flush:true});
    renameSync(path+'.tmp', path);
    void flush();
    return true;
  }
  return {enqueue, flush};
}
