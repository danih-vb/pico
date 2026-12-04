# Arquitetura

## Visão geral

```
┌──────────────────────────── Navegador / PWA ────────────────────────────┐
│  src/pages/*  (telas)  ─►  src/store.tsx (estado + localStorage)         │
│        │                           │                                     │
│        └────────►  src/domain/*  (regras puras, sem React/DOM)           │
│                                    ▲                                     │
│        public/data/sessions.json ──┘ (opcional, gerado pelo coletor)     │
└──────────────────────────────────────────────────────────────────────────┘
        ▲
        │ npm run collect (Node, fora do app)
   collector/ (adaptadores → normalização → JSON)
```

## Camadas

| Camada | Pasta | Responsabilidade | Depende de |
|---|---|---|---|
| Domínio | `src/domain` | Regras de negócio puras: escala, vouchers, estresse, preços, recomendação | nada |
| Estado | `src/store.tsx` | Estado global, persistência (localStorage), backup, mesclagem de catálogo | domínio |
| Interface | `src/pages`, `src/components` | Telas e componentes | estado, domínio |
| Coletor | `collector/` | Busca dados públicos e gera `data/sessions.json` | independente do app |

**Regra de ouro:** nada em `src/domain` importa React, `window` ou `localStorage`. Isso torna as regras testáveis (`test/domain.test.ts`) e reaproveitáveis (ex.: num app nativo).

## Pastas

```
src/domain/    dates, types, titles, schedule, vouchers, stress (modelo + aprendizado), feedback, report, catalog, pricing, recommend, demo
src/pages/     Today, Schedule, Sessions, Reports, Cinema, Prices, Notes, Calculator, Settings
src/components ui.tsx (Badge, Meter, Field…), FeedbackForm.tsx, image.ts (compressão da foto)
collector/     index.mjs (orquestra), lib/{http,titles,hype}.mjs, sources/{moviecom,adorocinema,tmdb,news,youtube}.mjs
.github/       workflows/atualizar.yml (coleta + build + publicação diária)
public/        manifest, ícone, service worker (offline), data/sessions.json (gerado pelo coletor)
test/          domain, collector (fixtures sintéticas), render (todas as telas, com dados)
docs/          esta documentação
```

## Decisões

- **Sem backend.** App pessoal: dados no aparelho, sem conta, sem custo, privado. Troca de aparelho = exportar/restaurar backup (Ajustes).
- **Datas como `YYYY-MM-DD` (strings)**, sem fuso: evita erros de horário de verão e de "dia anterior". Ver `src/domain/dates.ts`.
- **Estresse heurístico e transparente** em vez de modelo opaco: cada sessão mostra os motivos do score. O "aprendizado" ajusta multiplicadores dos componentes, um viés por (dia da semana × período) e o histórico de venda avulsa, tudo a partir do seu feedback diário (recompensa +1 … −1).
- **Coletor separado do app.** Sites mudam; isolar a coleta evita quebrar o app. O app só lê um JSON e o *mescla* (`catalog.ts`) sem apagar o que você digitou. Cada fonte é independente: se uma falha, as outras seguem.
- **PWA simples** (manifest + service worker próprio, sem dependências extras): instalável e offline.
- **Navegação por hash** (`#hoje`, `#escala`…): funciona em hospedagem estática sem configuração de rotas.

## Limites e evolução

- **localStorage (~5 MB):** fotos de escala são reduzidas (≤900 px), mas muitas fotos podem encher. Evolução: IndexedDB.
- **Notificações com app fechado:** exigem Web Push (servidor + chaves VAPID) ou app nativo (ex.: Capacitor + notificações locais agendadas).
- **Multi-aparelho/sincronização:** exigiria backend (ex.: Supabase/Firebase). Fora do escopo da v1.
- **OCR da escala por foto:** possível com Tesseract.js ou um modelo de visão; não incluído.
- **Sinais de público:** o hype vem de TMDB, notícias e YouTube (opcionais). Evoluções: bilheteria (Ancine), Google Trends, fontes locais.

## Como estender

- **Nova regra de estresse:** edite `scoreSession` em `src/domain/stress.ts` e adicione teste em `test/domain.test.ts`.
- **Nova tela:** crie `src/pages/NovaPage.tsx` e registre em `TABS` no `src/App.tsx`.
- **Nova fonte de dados:** crie um adaptador (ver `COLETA-DE-DADOS.md`).
