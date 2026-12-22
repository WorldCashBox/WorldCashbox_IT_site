import test from 'node:test';
import assert from 'node:assert/strict';
import {officeBot,officeBody} from './office.mjs';

test('chat recording follows profile and links only signed conversations',async()=>{
  let enabled=false, cookie;
  const turns=[];
  const bot=officeBot('test',async(url,options)=>{
    assert.ok(url.endsWith('/chatbots/ingest/digital'));
    if(options.body) turns.push(JSON.parse(options.body));
    return Response.json(options.body ? {created:true} : {history_enabled:enabled});
  });
  const res={setHeader:(_,value)=>{cookie=value.split(';')[0]}};
  const req={headers:{}};
  await bot.record(req,res,'first','answer');
  assert.equal(turns.length,0);
  enabled=true;
  await bot.record(req,res,'second','answer');
  req.headers.cookie=cookie;
  await bot.record(req,res,'third','answer');
  assert.equal(turns[0].conversationId,turns[1].conversationId);
  assert.equal(officeBody({conversationId:bot.conversation(req)},'id').conversationId,turns[0].conversationId);
  req.headers.cookie=cookie.replace(/.$/, 'z');
  assert.equal(bot.conversation(req),undefined);
});


test('Office decisions use a bounded history and the site-scoped endpoint', async () => {
  const calls = [];
  const bot = officeBot('test',async (url,options) => {
    calls.push({url,options});
    return Response.json({kind:'answer',reply:{id:'price',answer:'From Office'}});
  });
  const result = await bot.decide('question',Array(14).fill({role:'user',content:'hi'}));
  assert.equal(result.reply.answer,'From Office');
  assert.equal(JSON.parse(calls[0].options.body).history.length,12);
  assert.ok(calls[0].url.endsWith('/digital/resolve'));
  assert.equal(calls[0].options.headers['X-Request-Org'],'wcb');
  await bot.suggestions();
  assert.ok(calls[1].url.endsWith('/digital/suggestions'));
  assert.equal(calls[1].options.method,'GET');
});
