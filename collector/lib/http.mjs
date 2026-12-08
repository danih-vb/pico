// HTTP "educado": identifica o app, espaça requisições, tenta de novo em erro temporário
// e respeita o robots.txt de páginas (APIs oficiais com chave usam { robots: false }).
import { readFile } from 'node:fs/promises';

const UA = 'PicoPersonalApp/1.1 (uso pessoal, sem fins comerciais)';

/** Interpretação simples do robots.txt para "User-agent: *" (Allow/Disallow por prefixo, vence o mais longo). */
export function robotsAllows(txt, path) {
  let applies = false;
  let best = { len: -1, allow: true };
  for (const raw of txt.split('\n')) {
    const line = raw.split('#')[0].trim();
    if (!line) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const k = line.slice(0, i).trim().toLowerCase();
    const v = line.slice(i + 1).trim();
    if (k === 'user-agent') applies = v === '*';
    else if (applies && (k === 'disallow' || k === 'allow') && v) {
      if (path.startsWith(v) && v.length > best.len) best = { len: v.length, allow: k === 'allow' };
    }
  }
  return best.allow;
}

export function createHttp({ minDelayMs = 1500, fixturesDir = null } = {}) {
  const robotsCache = new Map();
  let last = 0;

  async function pace() {
    const wait = Math.max(0, minDelayMs - (Date.now() - last));
    if (wait) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
  }

  async function checkRobots(u) {
    if (!robotsCache.has(u.origin)) {
      let txt = '';
      try {
        const res = await fetch(`${u.origin}/robots.txt`, { headers: { 'user-agent': UA } });
        if (res.ok) txt = await res.text();
        else if (res.status >= 500 || res.status === 401 || res.status === 403 || res.status === 429) throw new Error(`HTTP ${res.status}`);
        // 404/410 = o site não tem robots.txt: sem restrição
      } catch (e) {
        // não deu para ler o robots.txt: na dúvida, NÃO coleta
        throw new Error(`não consegui ler o robots.txt de ${u.origin} (${e.message}) — não vou coletar na dúvida`);
      }
      robotsCache.set(u.origin, txt);
    }
    if (!robotsAllows(robotsCache.get(u.origin), u.pathname)) {
      throw new Error(`robots.txt de ${u.origin} não permite ${u.pathname} — não vou coletar`);
    }
  }

  async function request(url, { headers = {}, robots = true, retries = 2 } = {}) {
    const u = new URL(url);
    if (robots) await checkRobots(u);
    for (let attempt = 0; ; attempt++) {
      await pace();
      const res = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'pt-BR,pt;q=0.9', ...headers } });
      if (res.ok) return res;
      const temporary = res.status === 429 || res.status >= 500;
      if (!temporary || attempt >= retries) throw new Error(`HTTP ${res.status} em ${url}`);
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }

  return {
    /** Texto (HTML/XML). Em modo fixtures, lê arquivo local `fixtureName`. */
    async text(url, opts = {}) {
      if (fixturesDir && opts.fixtureName) return readFile(`${fixturesDir}/${opts.fixtureName}`, 'utf8');
      if (fixturesDir) throw new Error('modo offline: sem fixture para esta fonte');
      return (await request(url, opts)).text();
    },
    async json(url, opts = {}) {
      if (fixturesDir) throw new Error('modo offline: JSON de API indisponível');
      return (await request(url, { robots: false, ...opts })).json();
    },
  };
}
