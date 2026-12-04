# Pico — rotina e estresse no cinema

> **v3.0** — versão pessoal: escala 5x2 mensal, folga comprada, troca com autorização, ponto em 4 batidas, backup com fotos. Para publicar de graça: `docs/GUIA-GITHUB-PAGES.md`. Regras: `docs/REGRAS-DE-NEGOCIO.md`.

App pessoal (PWA, React + TypeScript) para organizar a rotina de trabalho em um cinema e **prever picos de estresse**: escala 5x1 com folgas automáticas, vouchers, filme da semana, sessões com ocupação, preços/meia-entrada, notas e calculadoras.

> Uso pessoal. Os dados ficam **somente no aparelho** (localStorage). Nada é enviado para servidores.

## O que já funciona (v1)

| Área | O que faz |
|---|---|
| **Hoje** | Seu dia (trabalho/folga, função), estresse previsto, próximos 7 dias, vouchers, filme da semana, feedback "acertou/errou" |
| **Escala** | **Escala semanal da equipe (cole o texto do papel)**: sua função e folga automáticas, tamanho da equipe no estresse, domingo de folga do mês. Calendário mensal; 5x1 calculado a partir de uma folga real; ajustes e trocas; função do dia (caixa/apoio) manual ou com foto anexada |
| **Lançar** | **Lançamento rápido**: preset de 5 salas (lugares e etiqueta 3D, preenchidos uma vez); em cada sessão você escolhe a sala em um toque e digita só **vendidos** e **bloqueados**; mostra livres, estresse ao vivo e avisa se passar da lotação |
| **Decorar** | Filmes do dia com classificação, duração, horários por sala, versão e sinopse; busca; copiar a grade; **modo teste de memória** |
| **Sessões** | Sessões por dia com ocupação, estresse por sessão/hora/dia; entrada manual, importação JSON ou coletor automático |
| **Relatórios** | **Diário** (picos por horário, sessões que mais pesam, previsto × real) e **semanal** (dias puxados, horários que se repetem, estreias, causas, o que o modelo aprendeu), com texto para copiar |
| **Filmes** | Em cartaz (sinopse, gênero, expectativa), recomendações por gosto, vouchers (2/mês, não acumulam), filme semanal, diário e relatório "fora do padrão" para a gerência |
| **Preços** | Tabela de preços editável, regras de meia-entrada, planos (fidelização) |
| **Notas** | Bloco de anotações com busca |
| **Calc** | Calculadora e calculadora de preços (meia, desconto, troco) |
| **Ajustes** | Vouchers, avisos, atualização de dados, backup/restauração |

## Rodando

Requer Node 18+.

```bash
npm install
npm run dev        # desenvolvimento (http://localhost:5173)
npm test           # testes (regras de negócio + renderização das telas)
npm run build      # gera ./dist (site estático)
npm run preview    # serve o build para testar
```

### Instalar no celular
Publique a pasta `dist/` em qualquer hospedagem estática com **HTTPS** (GitHub Pages, Netlify, Cloudflare Pages…) e use "Adicionar à tela inicial" no navegador. Funciona offline depois do primeiro acesso.

Para testar só na rede local: `npm run preview -- --host` e abra o endereço no celular (instalação como app exige HTTPS; o uso normal funciona).

## Primeiros passos no app

1. **Escala** → informe uma folga real. O resto do ciclo 5x1 é calculado.
2. **Ajustes → Carregar dados de exemplo** para ver a previsão funcionando (ou cadastre sessões/filmes reais).
3. **Preços** → preencha os valores reais (vêm zerados de propósito).
4. Em **Lançar**, informe os **lugares de cada sala** (uma vez só). Depois, nos horários de movimento, lance vendidos e bloqueados.
5. Ao fim de cada dia, registre o **feedback** em "Hoje" — é assim que o modelo aprende.

## Visual

Tema azul Moviecom com claro/escuro (Ajustes → Aparência), ícones próprios em SVG e telas com menos blocos (o que não é urgente fica recolhido). Para usar ícones gerados por você: `docs/PROMPTS-ICONES.md`.

## Documentação

- [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) — camadas, pastas, decisões e limites
- [`docs/REGRAS-DE-NEGOCIO.md`](docs/REGRAS-DE-NEGOCIO.md) — escala, vouchers, fórmula de estresse, aprendizado
- [`docs/COLETA-DE-DADOS.md`](docs/COLETA-DE-DADOS.md) — coletor automático (fontes, hype, configuração, `--probe`)
- [`docs/AUTOMACAO.md`](docs/AUTOMACAO.md) — atualização diária na nuvem (GitHub Actions)
- [`docs/PROMPTS-ICONES.md`](docs/PROMPTS-ICONES.md) — prompts para gerar ícones/ilustrações e como plugá-los
- [`docs/USABILIDADE.md`](docs/USABILIDADE.md) — heurísticas aplicadas no layout

## Coleta automática (resumo)

```bash
export TMDB_API_KEY=sua_chave     # opcional, mas é o que dá sinopse, estreias e expectativa de público
npm run collect                   # Moviecom (em cartaz) + AdoroCinema (horários) + TMDB + notícias
npm run collect -- --probe        # primeira vez: salva o HTML cru para conferir/ajustar
```

Detalhes e limites em [`docs/COLETA-DE-DADOS.md`](docs/COLETA-DE-DADOS.md).

## Limites conhecidos

- O coletor foi conferido nos sites reais (Moviecom e AdoroCinema); notícias só com `newsFeeds` configurado.
- **Lotação, sala e vendas não existem em fonte pública**: o coletor traz filme, horário e versão; **sala, vendidos e bloqueados você lança** na tela Lançar.
- **Sem leitura de redes sociais** (termos de uso/bloqueios). O sinal de público vem de notícias, TMDB e YouTube.
- O AdoroCinema só traz a data exibida por padrão, a menos que você configure `adorocinemaDateUrlTemplate`.
- **Aprendizado** é um ajuste online simples: precisa de semanas de feedback para ficar bom.
- **Notificações** só disparam com o app aberto (uma vez por dia).
- **Foto da escala** é anexada ao dia, mas o texto não é lido automaticamente (sem OCR).
- Regras de meia-entrada e planos são pontos de partida editáveis — confirme com o treinamento.
- Testado por testes automatizados e build; **não foi testado em aparelhos reais**.
