// Explorador AUTOMÁTICO (somente leitura): navega pelo site como visitante e grava o que carrega.
//   npm run explore            (precisa de: npm i -D playwright && npx playwright install chromium)
//   npm run explore -- --show  (mostra o navegador)
// Só clica em: filmes, datas, o "$" das sessões e abas da bomboniere. NUNCA clica em comprar, pagamento,
// login, poltronas ou qualquer botão de avanço da compra. Pausa entre ações. Saída: collector/debug/explore/
// O sistema de venda do Moviecom é da Velox Tickets (veloxtickets.com), embutido no site por iframe.
// ATENÇÃO: os seletores são heurísticos (baseados nos prints do site); a 1ª rodada serve para ajustá-los.
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = new URL('./debug/explore/', import.meta.url);
const SHOW = process.argv.includes('--show');
const PAUSE = 1500;
const MAX_FILMS = 4;
const FORBIDDEN = /comprar|pagamento|finalizar|continuar|confirmar|entrar|login|cadastr|senha|cart[aã]o|pagar|reservar/i;
const CATEGORIES = ['M+ PRIME', 'M+ BLACK', 'COMBO', 'PIPOCA SALGADA', 'PIPOCA DOCE', 'PIPOCA MISTA', 'AGUA', 'ÁGUA', 'REFRIG POST MIX', 'CHOCOLATE', 'BIBS', 'SUCO', 'SOUVENIR', 'M+ BLUE'];

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Playwright não instalado. Rode: npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}

mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const report = { startedAt: new Date().toISOString(), steps: [], requests: [], films: [], bomboniere: [] };
const step = (msg) => { console.log(msg); report.steps.push(msg); };

const browser = await chromium.launch({ headless: !SHOW });
const ctx = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
let current = 'inicio';

page.on('response', async (res) => {
  try {
    const req = res.request();
    if (!['xhr', 'fetch'].includes(req.resourceType())) return;
    const url = res.url();
    if (/google|facebook|doubleclick|analytics|hotjar|gtm/i.test(url)) return;
    const ct = res.headers()['content-type'] ?? '';
    const e = { during: current, method: req.method(), status: res.status(), url, contentType: ct, postData: req.postData() ?? undefined };
    if (/json|html|text|xml/i.test(ct)) {
      const file = `req-${String(report.requests.length + 1).padStart(3, '0')}-${slug(current)}.${/json/i.test(ct) ? 'json' : 'html'}`;
      writeFileSync(new URL(file, OUT), (await res.text()).slice(0, 600_000));
      e.file = file;
    }
    report.requests.push(e);
  } catch { /* ignorado */ }
});

async function snap(name) {
  writeFileSync(new URL(`${name}.html`, OUT), await page.content());
  await page.screenshot({ path: new URL(`${name}.png`, OUT).pathname.replace(/^\/([A-Za-z]:)/, '$1'), fullPage: false }).catch(() => undefined);
}
async function safeClick(locator, label) {
  const text = ((await locator.innerText().catch(() => '')) || '').trim();
  if (FORBIDDEN.test(text) || FORBIDDEN.test(label)) { step(`  (pulado por segurança: "${text || label}")`); return false; }
  await locator.click({ timeout: 4000 }).catch(() => undefined);
  await sleep(PAUSE);
  return true;
}

try {
  // O site do Moviecom embute o sistema de venda da Velox Tickets (iframe). Vamos direto nele.
  const VELOX_SESSOES = 'https://www.veloxtickets.com/Parceiro/P-Moviecom/Local/Cinema/Araraquara/Moviecom-Cinemas-Araraquara/AR2';
  const VELOX_BOMB = 'https://www.veloxtickets.com/Parceiro/P-Moviecom/Redireciona-Bomboniere/Cinema/Araraquara/AR2';

  current = 'sessoes';
  step(`Abrindo ${VELOX_SESSOES}`);
  await page.goto(VELOX_SESSOES, { waitUntil: 'networkidle', timeout: 45_000 });
  await sleep(PAUSE * 2);
  if (/verifica[cç][aã]o de seguran[cç]a|n[aã]o sou um rob[oô]|acesso negado|are you a human/i.test(await page.innerText('body').catch(() => ''))) step('  AVISO: o site pediu verificação anti-robô. Não vou contornar; pare por aqui.');
  await snap('01-sessoes-hoje');
  
  // 0) Todas as datas com sessão: sonda o JSON (próximos 75 dias) e registra no relatório.
  const sessionsApiUrl = (date) => `https://www.veloxtickets.com/Parceiro/P-Moviecom/AjaxService/LocalDetail/ServiceGetSessions?date=${date}&localCode=AR2&cityCode=araraquar`;
  const isoDay = (i) => new Date(Date.now() + i * 864e5 - 3 * 3600e3).toISOString().slice(0, 10);
  const available = [];
  for (let i = 0; i < 75; i++) {
    const date = isoDay(i);
    const txt = await page.evaluate(async (u) => (await fetch(u, { headers: { 'x-requested-with': 'XMLHttpRequest' } })).text(), sessionsApiUrl(date)).catch(() => '');
    let data; try { data = JSON.parse(txt); if (typeof data === 'string') data = JSON.parse(data); } catch { data = []; }
    const n = (data ?? []).reduce((a, ev) => a + (ev.rooms ?? []).reduce((b2, r) => b2 + (r.schedules ?? []).length, 0), 0);
    if (n > 0) available.push({ date, sessoes: n });
    await sleep(300);
  }
  report.datasDisponiveis = available;
  step(`  datas com sessão nos próximos 75 dias: ${available.length} (${available.map((x) => x.date.slice(5)).join(', ')})`);

  // 1) Abas de data da página (só âncoras; sem duplicar por <li>/<div> aninhados).
  const tabRe = /^\s*(DOM|SEG|TER|QUA|QUI|SEX|SÁB|SAB)[A-ZÁ]*\.?\s*\d{1,2}\s*[A-Z]{3}\.?\s*$/i;
  const labels = (await page.locator('a').allInnerTexts().catch(() => [])).map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => tabRe.test(t));
  const uniqueLabels = [...new Set(labels)];
  step(`  ${uniqueLabels.length} abas de data: ${uniqueLabels.join(' | ')}`);
  const days = Math.min(Math.max(uniqueLabels.length, 1), 12);

  // Guarda o HTML de todos os botões de sessão (inclui o "$": a.btn-card-room[data-sessionid]).
  writeFileSync(new URL('00-botoes-sessao.html', OUT), await page.evaluate(() => [...document.querySelectorAll('a[data-sessionid], .btn-hour, .btn-card-room')].slice(0, 80).map((e) => e.outerHTML).join('\n\n')).catch(() => ''));

  for (let d = 0; d < days; d++) {
    current = `sessoes-dia-${d + 1}`;
    if (uniqueLabels.length && d > 0) {
      const tab = page.locator('a').filter({ hasText: new RegExp(`^\\s*${uniqueLabels[d].replace(/\s+/g, '\\s*')}\\s*$`, 'i') }).first();
      await safeClick(tab, 'data');
    }
    await snap(`02-sessoes-dia-${d + 1}`);
    report.films.push({ day: d + 1, label: uniqueLabels[d], text: (await page.innerText('body').catch(() => '')).slice(0, 8000) });

    // "$" = botão com popover de detalhes (a[data-toggle=popover][data-sessionid]); o horário (a.btn-hour) NÃO é clicado.
    const infos = page.locator('a[data-toggle="popover"][data-sessionid]');
    const nT = Math.min(await infos.count(), 3);
    if (nT === 0) step('  (nenhum botão "$" com data-sessionid nesta data)');
    for (let k = 0; k < nT; k++) {
      current = `sessoes-dia-${d + 1}-cifrao-${k + 1}`;
      if (await safeClick(infos.nth(k), 'cifrao')) {
        await snap(`03-cifrao-${d + 1}-${k + 1}`);
        const pop = await page.evaluate(() => [...document.querySelectorAll('.popover, #detailMovie')].map((e) => e.outerHTML).join('\n\n')).catch(() => '');
        writeFileSync(new URL(`03-popover-${d + 1}-${k + 1}.html`, OUT), pop);
        report.films.push({ day: d + 1, session: k + 1, popover: pop.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 3000) });
        await page.keyboard.press('Escape').catch(() => undefined);
        await page.mouse.click(5, 5).catch(() => undefined);
        await sleep(500);
      }
    }
  }

  // Página de cada sessão (mapa de poltronas "somente para consulta"): abre 1 sessão por sala, só olha.
  // O endereço de cada sessão vem do JSON de sessões (campo `url`). Não clica em nada.
  current = 'mapa';
  const sessionsApi = (date) => `https://www.veloxtickets.com/Parceiro/P-Moviecom/AjaxService/LocalDetail/ServiceGetSessions?date=${date}&localCode=AR2&cityCode=araraquar`;
  const picked = [];
  for (let i = 0; i < 4 && picked.length === 0; i++) {
    const date = new Date(Date.now() + i * 864e5 - 3 * 3600e3).toISOString().slice(0, 10);
    const txt = await page.evaluate(async (u) => (await fetch(u, { headers: { 'x-requested-with': 'XMLHttpRequest' } })).text(), sessionsApi(date)).catch(() => '');
    let data; try { data = JSON.parse(txt); if (typeof data === 'string') data = JSON.parse(data); } catch { data = []; }
    const seenRooms = new Set();
    for (const ev of data) for (const room of ev.rooms ?? []) for (const sc of room.schedules ?? []) {
      if (sc.disable || sc.isSessionInitiated || !sc.url || seenRooms.has(room.roomCod) || picked.length >= 6) continue;
      seenRooms.add(room.roomCod);
      picked.push({ date, film: ev.event?.eventTitle, room: room.roomName, time: sc.startTime, url: new URL(sc.url, 'https://www.veloxtickets.com').href });
    }
  }
  step(`  ${picked.length} páginas de sessão para abrir (uma por sala)`);
  for (const [i, ps] of picked.entries()) {
    current = `mapa-${i + 1}`;
    step(`  Sessão ${ps.film} ${ps.time} (${ps.room}): ${ps.url}`);
    await page.goto(ps.url, { waitUntil: 'networkidle', timeout: 45_000 }).catch(() => undefined);
    await sleep(PAUSE * 2);
    await snap(`07-mapa-${i + 1}`);
    report.films.push({ mapa: ps, text: (await page.innerText('body').catch(() => '')).slice(0, 6000) });
  }

  // Mapa de poltronas (iframe do modal "$"): busca direto o layout de 1 sessão por sala e grava. Somente leitura.
  current = 'layout';
  for (const [i, ps] of picked.slice(0, 3).entries()) {
    const sid = ps.url.split('/').pop();
    const html = await page.evaluate(async (u) => (await fetch(u, { headers: { 'x-requested-with': 'XMLHttpRequest' } })).text(), `https://www.veloxtickets.com/Chairs/PreviewLayoutPartial/?type=simple&sessionId=${sid}`).catch(() => '');
    writeFileSync(new URL(`08-layout-${i + 1}.html`, OUT), html);
    step(`  layout da ${ps.room}: ${html.length} caracteres`);
    await sleep(PAUSE);
  }

  // bomboniere: cada aba
  current = 'bomboniere';
  step(`Abrindo ${VELOX_BOMB}`);
  await page.goto(VELOX_BOMB, { waitUntil: 'networkidle', timeout: 45_000 }).catch(() => undefined);
  await sleep(PAUSE * 2);
  await snap('05-bomboniere');
  // abas lidas da própria página (assim categorias novas, como ENERGÉTICO, não são perdidas)
  const tabNames = (await page.locator('[role="tab"], .nav-tabs a').allInnerTexts().catch(() => [])).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const cats = [...new Set(tabNames.length ? tabNames : CATEGORIES)];
  step(`  ${cats.length} abas: ${cats.join(' | ')}`);
  for (const cat of cats) {
    const tab = page.locator('[role="tab"], .nav-tabs a, a, button').filter({ hasText: new RegExp(`^\\s*${cat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i') }).first();
    if (!(await tab.count())) { step(`  aba ${cat}: não encontrada`); continue; }
    current = `bomboniere-${cat}`;
    if (await safeClick(tab, cat)) {
      await snap(`06-bomb-${slug(cat)}`);
      report.bomboniere.push({ categoria: cat, text: (await page.innerText('body').catch(() => '')).slice(0, 8000) });
      step(`  aba ${cat}: ok`);
    }
  }
} catch (e) {
  step(`ERRO: ${e.message}`);
} finally {
  writeFileSync(new URL('_relatorio.json', OUT), JSON.stringify(report, null, 2));
  await browser.close();
  console.log(`\nPronto. Zipe a pasta collector/debug/explore/ e me mande (${report.requests.length} requisições gravadas).`);
}
