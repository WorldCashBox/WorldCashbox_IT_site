import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';

// Groq закрыт для российских IP: при GROQ_HTTP_PROXY=http://host:port запрос идёт
// через HTTP CONNECT-прокси (fetch в Node прокси не поддерживает).
function fetchViaProxy(url, init, proxyUrl) {
  const target = new URL(url);
  const proxy = new URL(proxyUrl);
  const hostPort = `${target.hostname}:${target.port || 443}`;

  return new Promise((resolve, reject) => {
    const signal = init.signal;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    const connectReq = http.request({
      host: proxy.hostname,
      port: Number(proxy.port || 80),
      method: 'CONNECT',
      path: hostPort,
      headers: { Host: hostPort },
    });

    const onAbort = () => {
      connectReq.destroy();
      fail(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }));
    };
    if (signal?.aborted) return onAbort();
    signal?.addEventListener('abort', onAbort, { once: true });

    connectReq.on('error', fail);
    connectReq.on('connect', (connectRes, socket) => {
      if (connectRes.statusCode !== 200) {
        socket.destroy();
        return fail(new Error(`PROXY_CONNECT_${connectRes.statusCode}`));
      }
      const tlsSocket = tls.connect({ socket, servername: target.hostname });
      // createConnection в опциях игнорируется при наличии агента — подменяем его у самого агента.
      const agent = new https.Agent({ keepAlive: false });
      agent.createConnection = () => tlsSocket;
      const req = https.request(
        {
          method: init.method ?? 'GET',
          path: target.pathname + target.search,
          headers: { ...init.headers, Host: target.host },
          agent,
        },
        (res) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('error', fail);
          res.on('end', () => {
            if (settled) return;
            settled = true;
            const body = Buffer.concat(chunks).toString('utf8');
            resolve({
              ok: res.statusCode >= 200 && res.statusCode < 300,
              status: res.statusCode,
              text: async () => body,
            });
          });
        },
      );
      req.on('error', fail);
      signal?.addEventListener('abort', () => req.destroy(), { once: true });
      req.end(init.body);
    });
    connectReq.end();
  });
}

export function groqFetch(url, init) {
  const proxy = (process.env.GROQ_HTTP_PROXY ?? '').trim();
  return proxy ? fetchViaProxy(url, init, proxy) : fetch(url, init);
}

export function groqCompletionsUrl() {
  const base = (process.env.GROQ_API_BASE ?? 'https://api.groq.com/openai/v1')
    .trim()
    .replace(/\/$/, '');
  return `${base}/chat/completions`;
}

