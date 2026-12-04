# Coleta de dados

O app funciona 100% com entrada manual. O **coletor** (`collector/`) preenche filmes, sessões e expectativa de público automaticamente a partir de **fontes públicas**, gerando `public/data/sessions.json`, que o app lê (ao abrir, no máximo 1x a cada 24 h, ou pelo botão "Atualizar").

> **Estado:** rodado no PC da usuária contra os sites reais: AdoroCinema (19 sessões, conferido) e Moviecom funcionam; botões como "DETALHES" já não viram filme. Se algo vier vazio, use `--probe` e me mande a pasta `collector/debug/`.

## O que cada fonte entrega

| Fonte | O que traz | Requer | Observações |
|---|---|---|---|
| **Velox Tickets** (sistema de venda do Moviecom) | **Fonte principal.** Filmes em cartaz, **sala**, **versão** (dublado/legendado/nacional), **etiquetas** (3D, Infinity Vision, poltrona numerada), duração, classificação, estreia, nota do público, horários dos próximos 7 dias e os avisos **"Últimos lugares"** e **"Esgotada"** | nada | O app trata "Últimos lugares" como ≥ 92% vendido e "Esgotada" como lotada, mesmo sem você lançar vendidos. Não traz assentos vendidos exatos nem lotação da sala (isso você lança, ou vem do mapa de poltronas quando for descoberto) |
| **Moviecom** (`moviecom.com.br/cinema/araraquara-jaragua/`) — desligado por padrão | Filmes em cartaz, id do filme, classificação | nada | Não traz horários nem sala. A programação dinâmica e a compra não são coletadas |
| **AdoroCinema** (`/programacao/cinema-F0326/`) — só como reserva se a Velox falhar | Horários por data e versão (dublado/legendado) | nada | Não traz sala, lotação nem vendas. Sem `adorocinemaDateUrlTemplate`, só vem a data exibida por padrão (rodando todo dia você acumula) |
| **TMDB** | Sinopse pt-BR, gêneros, duração, data de estreia, popularidade, nota, "em alta", **estreias a caminho** | `TMDB_API_KEY` (grátis) | API oficial |
| **Notícias (RSS)** | Nº de matérias recentes que citam cada filme ("burburinho") | nada | Só os feeds que você listar em `newsFeeds`. O Google Notícias está **desligado** (o robots.txt dele proíbe a busca RSS); `"newsGoogle": true` religa por sua conta |
| **YouTube** (opcional) | Visualizações do trailer oficial | `YOUTUBE_API_KEY` | API oficial; cada busca gasta 100 da cota diária de 10.000 |

### Redes sociais
**Não há leitura direta de Instagram, X, TikTok ou Facebook.** Eles proíbem coleta automatizada nos termos, exigem login e bloqueiam robôs; fazer isso seria frágil e arriscaria sua conta. O sinal equivalente vem de fontes oficiais: notícias, TMDB (popularidade/trending) e YouTube (trailer).

### Sala, assentos vendidos e bloqueados
**Não existem em nenhuma fonte pública coletável**: ficam dentro do sistema de venda, que não é automatizado (risco de travar assentos de clientes, termos de uso e fragilidade). Por isso o coletor entrega só **filme + horário + versão**, com `estimated: true`, sala "—" e lugares `0` (desconhecido). **Você completa na tela Lançar do app**: escolhe a sala (os lugares vêm do preset de salas) e digita vendidos e bloqueados. O que você lança nunca é apagado por uma nova coleta (ver `mergeSessions`). Sem o "vendidos", o modelo usa uma ocupação estimada por dia da semana e pelo hype.

Se a Moviecom oferecer uma exportação de vendas por sessão ou uma API oficial (peça à gerência/TI), dá para criar um importador sem mexer no sistema de venda.

## Dados que existem no site e ainda não são coletados (descoberta pendente: preços e mapa de poltronas)

A página de venda do Moviecom mostra, por filme e por dia: **sala, tecnologia (3D/Infinity Vision), dublado/legendado, poltrona numerada, "últimos lugares", duração, classificação**, e no "$" de cada sessão o **preço e o mapa de poltronas** (disponível/ocupada/bloqueada, "225 lugares disponíveis"), só para consulta. Esses dados são carregados dinamicamente, então o endereço real das requisições ainda precisa ser descoberto:

```bash
npm i -D playwright && npx playwright install chromium   # uma vez
npm run discover                                         # abre um navegador; você navega normalmente e aperta ENTER no fim
```

**Automático (sem você clicar):** `npm run explore` (ou `-- --show` para ver o navegador) abre a venda, entra em alguns filmes, troca de data, clica no "$" das sessões e percorre as abas da bomboniere, só leitura, com pausa de 1,5 s e lista de botões proibidos (comprar, pagamento, login…). Os seletores são palpites baseados nos prints; a 1ª rodada serve para ajustar. Saída em `collector/debug/explore/`.

O `discover` (manual) só **grava** o que o próprio site carregou (em `collector/debug/network/`); não clica, não compra e não seleciona poltrona. Com isso escreve-se o coletor da venda. Regras previstas: ler só consulta (nunca o fluxo de compra), 1 requisição por vez com pausa, sessões 1x na quinta (virada da semana) + atualização manual sob demanda dos assentos do dia, respeitando `robots.txt`. Vale avisar a gerência/TI; se houver exportação oficial, ela é melhor.

## Todas as datas e a bomboniere

- **Datas:** `npm run collect` varre **~75 dias** à frente (`scanDays` na config), porque o site libera pré-vendas com buracos (ex.: 15–25/nov, depois 15–23/dez e 29/dez). Dias sem sessão são ignorados. `npm run collect -- --near` busca só os próximos `days` (14) e é o ideal para o dia a dia; a varredura longa vale 1x por semana (quinta).
- **Bomboniere:** a página da Velox traz os **91 produtos de todas as abas** embutidos no HTML (uma leitura só, sem navegador). O preço guardado é o de **balcão, sem taxa**: a taxa de serviço só existe na compra online. Itens exclusivos Moviecom+ (M+ Prime/Black/Blue) ficam marcados e escondidos por padrão em Preços. O que você editar à mão não é sobrescrito.

## Como funciona o hype (expectativa de público)

`collector/lib/hype.mjs` normaliza cada sinal para 0–1 e faz a média ponderada **só dos sinais disponíveis**:

| Sinal | Peso | De onde |
|---|---|---|
| Popularidade | 0,30 | TMDB (posição entre os filmes + valor absoluto) |
| Notícias | 0,25 | nº de matérias nos últimos 7 dias |
| Em alta na semana | 0,15 | TMDB trending |
| Trailer | 0,15 | views no YouTube |
| Aclamação | 0,15 | nota TMDB (com ≥150 votos) |

Estreia (lançado nos últimos 10 dias ou nos próximos 3) soma +0,15. **Sem nenhum sinal, o hype fica neutro (0,30).** Se você ajustar o hype de um filme à mão no app, o coletor não sobrescreve (`hypeManual`).

## Configuração (`collector/config.json`)

```json
{
  "cinema": {
    "name": "Moviecom Jaraguá — Araraquara",
    "moviecomUrl": "https://moviecom.com.br/cinema/araraquara-jaragua/",
    "adorocinemaUrl": "https://www.adorocinema.com/programacao/cinema-F0326/",
    "adorocinemaDateUrlTemplate": null,
    "defaultCapacity": 0,
    "defaultRoom": "—"
  },
  "days": 7,
  "sources": { "moviecom": true, "adorocinema": true, "tmdb": true, "news": true, "youtube": false },
  "newsFeeds": []
}
```

- **`adorocinemaDateUrlTemplate`**: `?date=` NÃO funciona nesse site. No site, clique em outro dia da faixa de datas e veja como a URL muda. Se mudar (ex.: `?date=2026-11-14`), preencha `"{url}?date={date}"` e o coletor busca os próximos `days` dias. Se a URL não mudar (carrega por JavaScript), deixe `null`.
- **`newsFeeds`**: URLs de RSS de sites de cinema (ex.: a seção de notícias do AdoroCinema, Omelete…). Confirme a URL do feed no próprio site.

## Rodando

```bash
npm install
export TMDB_API_KEY=sua_chave          # Windows PowerShell: $env:TMDB_API_KEY="sua_chave"
npm run collect                        # gera public/data/sessions.json
npm run collect -- --probe             # também salva o HTML cru em collector/debug/
npm run collect -- --fixtures test/fixtures --out /tmp/saida.json   # teste offline
```

A saída mostra ✔/✘ por fonte. **Fonte que falha não derruba as outras**; só é erro fatal se nem o Moviecom nem o AdoroCinema responderem.

Para agendar no seu PC: Agendador de Tarefas (Windows) ou `cron` (Linux/Mac) chamando `npm run collect` e depois `npm run build`. Para automatizar na nuvem: `docs/AUTOMACAO.md`.

## Boas práticas (e limites)

- Só páginas **públicas**, com `robots.txt` respeitado, 1,5 s entre requisições e identificação do app (`User-Agent`). APIs oficiais usam chave.
- Confira os **termos de uso** de cada site. Em dúvida, desative a fonte em `sources`.
- Não automatize o fluxo de compra, login ou captcha.
- Rode poucas vezes por dia (1–2). A semana do cinema vira na **quinta**: o workflow tem uma rodada extra nesse dia.
- Servidores de nuvem (como o GitHub Actions) às vezes são bloqueados por alguns sites; se acontecer, rode no seu PC.

## Formato do arquivo

```json
{
  "generatedAt": "2026-11-13T12:00:00Z",
  "cinema": "Moviecom Jaraguá — Araraquara",
  "sources": { "moviecom": { "ok": true, "note": "12 filmes em cartaz" }, "tmdb": { "ok": false, "error": "…" } },
  "movies": [
    { "title": "…", "synopsis": "…", "genres": ["Ação"], "rating": "14", "premiere": true, "hype": 0.82,
      "releaseDate": "2026-11-12", "durationMin": 131, "upcoming": false,
      "signals": { "popularity": 210, "voteAverage": 7.4, "trending": true, "news": 18, "trailerViews": 3200000 } }
  ],
  "sessions": [
    { "id": "2026-11-14-19:00-titulo", "date": "2026-11-14", "time": "19:00", "movie": "…", "room": "—",
      "capacity": 0, "sold": null, "durationMin": 131, "version": "Dublado", "estimated": true }
  ]
}
```

O mesmo formato serve para colar em **Sessões → Importar em lote**.

## Quando o site mudar (ou vier vazio)

1. `npm run collect -- --probe` salva o HTML em `collector/debug/`.
2. Ajuste o parser da fonte (`collector/sources/*.mjs`) e acrescente um caso em `test/collector.test.ts` com um trecho do HTML real.
3. O parser do AdoroCinema não usa classes CSS (lê título → data/versão → horários em ordem), então tende a aguentar mudanças visuais; o do Moviecom depende dos links `?filmes=` e `vendafilme`.

## Descoberta: quem vende os ingressos é a Velox Tickets

A página `/venda/` e a `/bomboniere/` do Moviecom são só uma moldura (iframe) do sistema da **Velox Tickets**:
- Sessões: `https://www.veloxtickets.com/Parceiro/P-Moviecom/Local/Cinema/Araraquara/Moviecom-Cinemas-Araraquara/AR2`
- Bomboniere: `https://www.veloxtickets.com/Parceiro/P-Moviecom/Redireciona-Bomboniere/Cinema/Araraquara/AR2`

Os dados (sala, versão, horários, preços, mapa de poltronas, produtos) estão lá, por isso o explorador abre esses endereços direto. A Velox é uma empresa terceira com termos próprios e usa reCAPTCHA em alguns fluxos: o explorador **não contorna verificação anti-robô**. O caminho mais estável é pedir à gerência/TI uma exportação ou acesso oficial.

## Explorador: o "$" e as datas
- O botão do "$" é `a[data-toggle=popover][data-sessionid]` (popover `#detailMovie`). O explorador clica nele e grava o popover em `03-popover-*.html`; o HTML de todos os botões vai em `00-botoes-sessao.html`.
- As datas com sessão (próximos 75 dias) são sondadas pelo JSON e listadas em `_relatorio.json` (`datasDisponiveis`); as abas de data da página também são percorridas (até 12).
- Bomboniere: a aba "REFRIG POST MIX" agora é clicada pelo nome completo.

## Detalhe da sessão (preços e lugares livres)
- Descoberto no `explore`: `GET /Parceiro/P-Moviecom/AjaxService/Tickets/PreviewRoomDetail/?id=<id da sessão>` (o popup do "$"). Devolve HTML com a lista de preços por tipo (Inteira, Meia, MMais Black/Blue/Prime, Pacote Família…) e "N lugar(es) disponível(is)". O id é o último trecho do `url` de cada horário no JSON de sessões.
- O coletor (`veloxDetail.mjs`, passo `detalhes`) lê isso para os próximos `detailDays` (7) dias, 1 pedido por sessão no ritmo educado; falhas seguidas ou robots.txt param o passo sem derrubar a coleta.
- No app: vendidos = lugares da sala − bloqueados − livres. Em Lançar → Salas, o app sugere a lotação (maior número livre visto) para você confirmar.
- Ainda não lido: o mapa de poltronas (`/Chairs/PreviewLayoutPartial/?type=simple&sessionId=…`), que daria bloqueados e lotação exata. O `explore` agora salva 3 desses em `08-layout-*.html`.
- As abas da bomboniere são lidas da própria página (ENERGÉTICO estava fora da lista fixa).

## Mapa de poltronas (lido, v2.1)
- `GET /Chairs/PreviewLayoutPartial/?type=simple&sessionId=<id>` devolve o HTML do mapa com `seats: [{id, pos, kind, status}]`. Status: VAGO, OCUPADO, BLOQUEADO, ESPACOSEG, OUTROSETOR. `kind` marca cadeirante/obeso.
- Passo `mapa` do coletor (`veloxLayout.mjs`, próximos `layoutDays` = 3 dias): capacidade = total de poltronas; vendidos = OCUPADO; bloqueados = BLOQUEADO + reserva + outro setor. Vale por cima do passo `detalhes`.
- Salas lidas na rodada de 17/11: Sala 2 = 116 lugares (8 bloqueados), Sala 3 = 187, Sala 4 = 233. O JSON final traz `rooms` e o app preenche as salas ainda sem lugares; as que você já informou ficam e a diferença aparece em Lançar.
- Fora da janela de 3 dias, os vendidos vêm de "lugares livres" (passo `detalhes`, 7 dias) e a lotação vem do preset.

## Completar pelas salas (v2.2)
- `layoutDays` = 7 (mapa exato por sessão) e `detailDays` = 2 (preços). `applyRoomLayouts` estende a lotação e os bloqueados da sala (menor número visto) para todas as outras sessões; com "lugares livres" calcula os vendidos (lugares − bloqueados − livres). Sessões sem nenhum dado de vendas ficam com `sold = null`.
