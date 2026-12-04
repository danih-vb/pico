// Ferramenta de DESCOBERTA (uso manual, 1 vez): abre um navegador de verdade, você navega normalmente
// pelo site (programação → filme → "$" da sessão → mapa de poltronas) e o script apenas GRAVA o que o
// próprio site carregou (requisições JSON/HTML). Não clica em nada, não compra, não seleciona poltrona.
// Depois me mande a pasta collector/debug/network/ para eu escrever o coletor certo.
//
//   npm i -D playwright && npx playwright install chromium     (uma vez)
//   npm run discover
import { mkdirSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const START = process.argv[2] ?? 'https://moviecom.com.br/cinema/araraquara-jaragua/venda/';
const OUT = new URL('./debug/network/', import.meta.url);
const MAX_BODY = 600_000;

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Playwright não instalado. Rode: npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: false });
const page = await (await browser.newContext({ locale: 'pt-BR' })).newPage();
const log = [];
let n = 0;

page.on('response', async (res) => {
  try {
    const req = res.request();
    const type = req.resourceType();
    if (!['xhr', 'fetch', 'document'].includes(type)) return;
    const url = res.url();
    if (/google|facebook|doubleclick|analytics|hotjar|gtm/i.test(url)) return;
    const ct = res.headers()['content-type'] ?? '';
    const entry = { n: ++n, method: req.method(), status: res.status(), type, url, contentType: ct, postData: req.postData() ?? undefined };
    if (/json|html|text|xml/i.test(ct)) {
      const body = (await res.text()).slice(0, MAX_BODY);
      const ext = /json/i.test(ct) ? 'json' : 'html';
      const file = `${String(entry.n).padStart(3, '0')}.${ext}`;
      writeFileSync(new URL(file, OUT), body);
      entry.file = file;
    }
    log.push(entry);
    console.log(`  #${entry.n} ${entry.method} ${entry.status} ${type} ${url.slice(0, 110)}`);
  } catch {
    /* resposta já descartada: ignora */
  }
});

console.log(`Abrindo ${START}\nNavegue como se fosse usar o site: escolha um filme, um dia, clique no "$" de uma sessão e abra o mapa de poltronas.\nNÃO clique em "Comprar". Quando terminar, volte aqui e aperte ENTER.\n`);
await page.goto(START);
const rl = createInterface({ input: process.stdin, output: process.stdout });
await rl.question('');
rl.close();

writeFileSync(new URL('_index.json', OUT), JSON.stringify(log, null, 2));
writeFileSync(new URL('_page-final.html', OUT), await page.content());
console.log(`\nGravado em collector/debug/network/ (${log.length} requisições). Mande essa pasta zipada.`);
await browser.close();
