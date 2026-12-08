# Regras de negócio

Código correspondente em `src/domain/`. Cada regra tem testes em `test/domain.test.ts`.

## 1. Escala (`schedule.ts`)

- Modalidade configurável (padrão **5x1**: 5 dias de trabalho, 1 de folga; ciclo de 6 dias).
- Você informa **uma folga real** (a "âncora"). Para qualquer data: `posição = (data − âncora) mod ciclo`; se `posição < dias de folga` → folga, senão trabalho. Funciona para datas antes e depois da âncora.
- **Ajustes e trocas** (`overrides`) vencem o cálculo automático.
  - *Troca*: um dia de trabalho vira folga e uma folga vira trabalho.
  - Marcar um dia com o mesmo status do cálculo automático remove o ajuste.
- Mudar a folga real **limpa** os ajustes (a base mudou).
- **Função do dia** (caixa X / apoio / outra) é informada manualmente, com foto opcional anexada.

## 2. Vouchers e filme da semana (`vouchers.ts`)

- **2 vouchers por mês, não acumulam**: só contam os usados no mês corrente.
- **Aviso** quando restam vouchers e faltam ≤ N dias para o fim do mês (padrão 7; configurável).
- **Filme da semana**: um dia fixo (padrão quarta), com possibilidade de mudar só aquela semana (a **semana do cinema vai de quinta a quarta**: quinta saem os lançamentos e a nova programação). Se o dia cai em dia de trabalho, o app sugere a folga mais próxima da semana.
- Cada filme assistido pode ter nota, **observação operacional** e marca **"fora do padrão"**; isso gera o texto de *Feedback para a gerência*.

## 2a. Escala semanal da equipe e domingo de folga (`roster.ts`)

- A escala chega toda semana (quinta a quarta) no formato do papel: **Cx01–Cx04, Apoio e Folga por dia**. Cole o texto em *Escala → Escala da semana* (há um exemplo pronto) e informe o seu nome.
- O app acha **sua função** (caixa N ou apoio) e **sua folga** em cada dia e aplica na sua escala. Se você ainda não tinha informado uma folga real, a **primeira folga que aparecer vira a âncora do 5x1**; daí o app prevê as próximas folgas sozinho. Dia em que seu nome não aparece não é alterado.
- **Entrada:** 14:00 em dias úteis; 13:30 aos sábados, domingos e feriados.
- **Domingo de folga do mês:** todo mês você tem direito a um domingo de folga. Se o 5x1 já cai em algum domingo, está garantido; se não, o app avisa e sugere o domingo mais perto de uma folga do seu ciclo (troca menor).

## 2b. Intervalo de 1 hora (`breaks.ts`)

Compara o estresse previsto de **16h–17h** e **17h–18h**. *Fugir do pico* sugere sair no horário mais puxado; *Ficar para apoiar* sugere sair no mais calmo e ficar disponível no pico. Diferença menor que 5 pontos = empate.

## 3. Estresse (`stress.ts`)

Score da sessão (0–100) = `Σ multiplicador[c] × x[c] + viés`, com os componentes:

| Componente `x` | Valor inicial |
|---|---|
| `occ` ocupação projetada | 40 × ocupação projetada |
| `rush` sessões juntas | 6 por sessão com início/fim a ≤15 min deste (máx. 25) |
| `hype` expectativa de público | 12 × hype (estreia soma +0,3 ao hype) |
| `night` horário nobre | 6 se ≥18h |
| `weekend` fim de semana | 8 se sex/sáb/dom |
| `staff` equipe do dia | 10 × (5 − pessoas na escala) ÷ 2, limitado a ±10; só quando há escala semanal (5 pessoas = neutro) |
| `walk` venda avulsa (histórico) | 10 × (média histórica do bucket − 0,5), só com ≥2 feedbacks informando venda |

- **Sinais do site:** sessão com a etiqueta **"Últimos lugares"** vale ≥ 92% de ocupação; **"Esgotada"** = 100% (mesmo sem você lançar vendidos).
- **Ocupação projetada** = `ocupação + (1 − ocupação) × 0,5 × hype`. Captura "ainda tem lugar, mas o filme tende a lotar". Sem `vendidos`, usa prior (30% dia útil, 50% sex/sáb/dom).
- **Níveis**: <35 Tranquilo · <60 Moderado · <80 Puxado · ≥80 Crítico (sempre com texto, não só cor).
- **Por hora**: pior sessão que começa/termina na hora + até 10 pts por simultaneidade. **Do dia**: `0,6 × pico + 0,4 × média`.
- **Pico** (nos relatórios) = horas consecutivas com score ≥ 60, agrupadas em janelas (ex.: 18h–21h).

### Feedback e aprendizado (`feedback.ts`, `applyFeedback`)

No fim do dia você informa: **estresse real (0–100)**, **horários do pico real**, **venda presencial de ingressos** e **venda avulsa de bomboniere** (baixa/normal/alta), **causas** (fila, sessões juntas, estreia lotou, grupo/evento, promoção, falta de equipe, sistema/TEF, filme fraco, clima, feriado…) e uma **observação** (o que deu errado). O app:

1. calcula `erro = real − previsto` e o **veredito** (acertou ±15 / subestimou / superestimou);
2. calcula a **recompensa**: +1 se acertou; cai linearmente até −1 para erros ≥50;
3. ajusta os **multiplicadores** por gradiente na sessão que mais pesou no dia (passo 0,15, multiplicadores limitados a 0,4–2,0);
4. ajusta o **viés** do bucket *(dia da semana × manhã/tarde/noite)* em 0,15 × erro (limitado a ±25);
5. acumula o **histórico de venda avulsa** do bucket (alimenta o componente `walk`).

Um dia aceita um feedback (o aprendizado não é desfeito). A tendência (melhorando/piorando/estável) compara a recompensa média das últimas 7 avaliações com as 7 anteriores.

> É aprendizado **online simples** (regressão incremental), não um modelo treinado com grande volume de dados. Com poucos feedbacks ele corrige o nível geral; com semanas de dados, passa a refletir seus padrões (dias e horários). Os pesos iniciais são palpites e podem ser trocados em `sessionComponents`.

## 3a. Salas e lançamento rápido (`rooms.ts`)

- **Preset de salas**: 5 salas (Sala 1–5). Você informa os lugares de cada uma e, se quiser, uma etiqueta (ex.: 3D). Mudar nome/lugares de uma sala propaga para as sessões de hoje em diante (o passado não muda).
- **Lançar**: em cada sessão, escolher a sala preenche o nome e os lugares; você digita **vendidos** e **bloqueados**. O app mostra **livres** (= lugares − bloqueados − vendidos), avisa se vendidos + bloqueados passar da lotação e guarda a hora do lançamento.
- **Bloqueados** reduzem a lotação vendável: a ocupação é `vendidos ÷ (lugares − bloqueados)`.
- **Sugestão de sala**: a última usada para o mesmo filme; há um botão para repetir a sala nas outras sessões do filme no dia.
- Sem lugares conhecidos (0), o modelo usa a ocupação inicial por dia da semana e hype.

## 3b. Relatórios (`report.ts`)

- **Diário**: estresse do dia, janelas de pico, sessões que mais pesam (com os motivos), estreias do dia, gráfico por hora, comparação previsto × real (quando há feedback) e texto pronto para copiar.
- **Semanal**: estresse médio nos dias de **trabalho**, dias puxados, dia mais pesado/leve, pico mais forte, **horários que se repetem** (pico em ≥2 dias), estreias da semana, previsão × realidade (acertos, subestimados, superestimados), causas mais citadas e os pesos aprendidos.

## 3c. Catálogo (`catalog.ts`)

Ao receber dados do coletor/importação, o app **mescla** sem apagar o que é seu: `vendidos` nunca é trocado por "desconhecido"; sala/lugares que você confirmou não são trocados por estimativa; hype ajustado à mão é mantido. Sessões com mais de 60 dias são descartadas (limite do armazenamento do navegador).

## 4a. Tabela de ingressos (`tickets.ts`)

Copiada da página de preços do site (2D e 3D; Normal e Moviecom+ Black/Blue; por dia: sex–dom e feriado, seg, ter, qua, qui). Meia = 50%; Prime = 50% da inteira; pré-estreia usa preço de fim de semana. Aparece em **Preços → Ingressos** com o dia de hoje destacado. Dúvida registrada: quinta no Moviecom+ 2D aparece duas vezes no site (Blue R$ 20 e R$ 18); foi usado 17/18.

## 4. Preços e meia-entrada (`pricing.ts`)

- Total = Σ (qtd − meia) × preço + meia × preço × 50% (meia só vale para itens da categoria *ingresso*) − desconto %.
- Troco = valor recebido − total.
- Regras de meia-entrada vêm com **pontos de partida** (estudantes, idosos 60+, PcD e acompanhante, jovens 15–29 de baixa renda — Lei 12.933/2013) e são totalmente editáveis. **Confirme documentos aceitos, limites por sessão e regras locais com o treinamento.**
- Preços vêm **zerados**: preencha com a tabela real.

## 5. Recomendação (`recommend.ts`)

Pontua filmes em cartaz por gêneros que você marcou (+2) e pelos gêneros dos filmes que você nota (nota 4–5 sobe, 1–2 desce); desempata pela expectativa de público; esconde o que você já assistiu.

## 6. Padrão de pico (`stress.ts`, componente `pattern`)
- Cada feedback com horários de pico conta 1 dia para o "dia da semana" e marca cada hora (10h–23h) como pico ou não: `peaks["dow-hora"] = {n, hits}`.
- Chance suavizada: `(hits + 0.6) / (n + 2)`, só vale com n ≥ 2. Componente: `14 × (chance − 0.3)`, limitado a −4…+12, usando a pior entre a hora de entrada e a de saída da sessão.
- O peso (`mult.pattern`) também é aprendido. A ocupação (assentos vendidos, 40 × ocupação projetada) segue sendo o maior componente; estreia, tempo em cartaz, críticas e notícias entram pela expectativa (`hype`).

## 7. Feedback explicado (`feedback.ts`)
- Depois de registrar, o app diz: se acertou o dia (±15), se acertou o horário do pico (±1h), o que mais pesou na previsão e as causas que você marcou.
- `predictedPeak` é guardado no feedback; "acerto do pico" aparece em Ajustes.

## 8. Histórico permanente (`history.ts`)
- Dias passados são arquivados em `history` (sessões compactas, estresse previsto e pico) a cada sincronização e ao abrir o app, antes da poda de 60 dias das sessões. Não é apagado; exporta CSV em Ajustes.
- Reimportar um dia sem vendas não sobrescreve o arquivo que já tem vendas.

## 9. Treino (`training.ts`, `src/data/treino.json`)
- 159 perguntas e 32 resumos extraídos dos manuais digitalizados (OCR); cada item traz a página da fonte.
- Meta diária: 10 perguntas. Revisão espaçada (caixas de 0, 1, 3, 7 e 14 dias): erro volta no dia seguinte.
- XP: +10 certa, +2 errada, +25 ao bater a meta, + bônus de sequência (até +25). Níveis: 0, 150, 450, 900, 1500 XP.
- Pontos ilegíveis/contraditórios ficam na aba "Dúvidas" para confirmar com a gerência.

## 10. Pipoca (`popcorn.ts`)
- Pessoas por sessão = vendidos (ou lugares vendáveis × ocupação projetada, sem venda lida). Porções = pessoas × `attach` (começa em 0,30) × fator do dia/período. 25% são pipoca **doce** (aprendido), o resto **salgada**.
- Salgada: as compras caem nos 30 min antes de cada sessão, em intervalos de 30 min. A panela só é feita se a demanda (menos o estoque que sobrou do intervalo anterior, 50%) enche pelo menos 35% dela; senão atende com o estoque. **Estoura-se 10 min depois do início do intervalo, nunca antes** (entrada 13:30 → estourar 13:40; 14:00 → 14:10).
- Doce: servida fria; o plano diz quantas panelas fazer no começo do expediente (manual: completar a capacidade e ir repondo).
- Panelas: salgada 16 porções, doce 12 (chutes; ajuste em "Ajustes da pipoca"). Receita = porções × preço médio da tabela (doce e salgada separados).
- Aprendizado: o feedback do dia gera um fator real ÷ previsto (0,5–2, suavizado por raiz) no `attach` global e nos baldes dia×período. Prioridade: porções vendidas > panelas salgadas feitas > receita > sobrou/faltou. "Sobrou doce / faltou salgada" move a mistura 3 pontos por sinal.
- Os valores iniciais da v1.9 (0,45 por pessoa, 24 por panela) davam pipoca demais; quem nunca ensinou o app é migrado sozinho.

## 11. Perfis e PIN (`auth.ts`, `auth.tsx`)
- PIN de 4–8 números, guardado só com hash (PBKDF2-SHA256, 150 mil iterações, sal próprio) em `pico:auth`, fora do backup. Espera crescente após 5 erros seguidos. Bloqueio por inatividade (padrão 5 min).
- Perfis: dona (tudo), gerente (escala, sessões, pipoca, relatórios, filmes, preços, calculadora), equipe (hoje, treino, decorar, preços, calculadora). Nunca se remove a última dona.
- É uma trava local: não substitui login de servidor. Perfis diferentes no mesmo aparelho compartilham os mesmos dados.

## 12. Planos Moviecom+
- Os planos vêm do manual (Boas-Vindas, Blue, Black, Prime) e ficam editáveis. No balcão o assinante informa o CPF na bilheteria; vendemos Moviecom+, Prime, Blue e Black. Valores a confirmar com a gerência.

## 13. Ponto (v2.3)
- Quatro batidas por dia de trabalho (entrada, ida e volta do intervalo, saída). Total = soma dos pares; batida sobrando não conta. Carga padrão 7h20 (440 min), editável na própria tela.
- Cada batida aceita comprovante (imagem guardada **só no aparelho**, IndexedDB, reduzida a ~1400 px) ou justificativa: acabou o papel, perdi o comprovante, esqueci de pegar, **esqueci de bater**.
- "Esqueci de bater" e dia com menos de 4 batidas geram **alerta** e texto pronto para pedir o ajuste à gerência; some quando marcado "a gerência já ajustou".
- Folga se justifica sozinha (se trabalhar nela, conta como extra). Falta pede motivo + anexo (atestado etc.); sem motivo fica em alerta.
- Totais por semana do cinema (qui–qua), mês ou período livre. A leitura automática da foto do comprovante **não está no app**: o OCR testado errava horários, então a conferência é manual.
- Os comprovantes têm CPF: as imagens não vão para o JSON exportado e o CPF nunca é salvo como texto.

## 14. Panorama (v2.3)
- Público esperado = ingressos vendidos; sessão sem vendidos usa a ocupação média das que têm (30% se nenhuma). Mostra dia, período (até 14h, 14–18h, 18–21h, depois das 21h) e hora, por semana qui–qua.
- Checklist diário de reabastecimento (CO₂, xarope, gelo/copos, geladeiras, snacks, embalagens, reposição do meio do dia); dia acima de 120% da média avisa para reforçar.

## 15. Ordenação e coleta rápida
- Sessões: horário ↑/↓, filme A–Z, sala, mais vendidos, mais estressantes + filtros de filme/sala/versão. Filmes: primeiro horário, A–Z/Z–A, faixa etária ↑/↓, expectativa.
- `npm run collect:hoje` atualiza só hoje (sessões, vendidos, mapa) em `public/data/hoje.json`; o app mescla ao atualizar.
- Entrada da pipoca: dias úteis 14:00; sáb/dom/feriado 13:00 (escala em papel).

## 16. Logins, cargos e permissões (v2.4)
- Entrada por **Usuário + PIN** digitados (sem lista de nomes). Usuário = nome sem acento/espaço/maiúscula (`daniel`, `anacarolina`, `admin`); o primeiro nome também vale quando só há uma pessoa com ele (a gerente Ana Carolina entra como `anacarolina`; `ana` é a Ana da bilheteria). Mensagem de erro única ("Usuário ou PIN incorretos") e espera crescente depois de 5 erros.
- Em http://IP-da-rede (npm run dev -- --host) o navegador não oferece `crypto.subtle`; o app calcula o hash do PIN em JavaScript puro (mesmo resultado, ~1 s no celular) em vez de travar.
- 14 logins iniciais (PIN temporário de 6 números, **troca obrigatória no primeiro acesso**): Administrador; Ana Carolina (Gerente); Eduarda Viana (Subgerente Operacional); Rodrigo (Subgerente Administrativo); Amanda (Líder); Daniel, Pedro, Isack, Bárbara, Ana (Bomboniere e bilheteria); Nelson, Ariella, Wendy, Sidnei (Portaria). Só os hashes ficam no código; os PINs temporários vão num arquivo à parte.
- O administrador cria pessoas, troca o cargo e gera PIN temporário novo em Ajustes → Meu acesso.
- **Ver ≠ alterar.** Alterar sessões (adicionar/excluir/importar): administrador e gerência. Lugares por sala (fixos: Sala 2 = 116, Sala 3 = 187, Sala 4 = 233, demais pelo mapa do site): só o administrador. Lançar vendidos/bloqueados: todos, menos a portaria. Preços/regras: administrador, gerente e subgerente administrativo. Escala da equipe: administrador e gerência. Estoque: só a líder (gerência vê). Portaria (lentes, entrada/saída das salas): só a portaria (gerência vê). Dados/backup: administrador.
- Portaria: liga/desliga lente por sala e leva cada sessão por Aguardando → Público entrando → Em sessão → Público saindo → Sala vazia, com registro de horário e nome.
- Estoque: cada item fica Ok/Baixo/Acabou; "Repor" lista só o que precisa, com "pedido feito" e texto para copiar. O checklist do dia mudou do Panorama para cá.
- Limite honesto: o PIN protege a tela **deste aparelho**. Trocar/resetar PIN vale só no aparelho onde foi feito, e estoque/portaria/ponto de cada pessoa ficam no aparelho dela. Compartilhar estoque e portaria entre vários celulares exige um servidor.

## 17. Vouchers no diário (v2.4)
- Registro por sessão: dia → filme em cartaz → horário (a sala vem junto) e o que foi feito: fui sozinha(o) (1), fui com alguém (2, com o nome) ou dei para alguém (1, com o nome). Dá para trocar a quantidade (1 ou 2); avisa se passar do que sobra no mês. A sessão fica guardada para localizar a ocorrência depois.
- Fotos da escala e do comprovante abrem a câmera (com botão "Galeria" ao lado).

---

## v3.0 — Escala 5x2, folga comprada, troca, ponto em 4 batidas

### Escala mensal 5x2
- Todo mês chega a **escala mensal em papel**: você marca as folgas do mês na aba Escala ("Marcar as folgas do papel"). O que está no mês **vale sobre o ciclo automático**; o ciclo só é usado quando o mês não foi registrado.
- Regras conferidas (só avisam, não bloqueiam): **2 folgas por semana (segunda a domingo)** e **pelo menos 1 domingo de folga por mês**. Semana cortada pela virada do mês só avisa se passar de 2.
- A **escala semanal** (equipe) define a **função** e o **horário de entrada** conforme as sessões; o app sugere o horário da primeira sessão na tela Hoje.
- Origem do mês: `papel` (copiada do papel) ou `inferido` (deduzida dos pontos, ex.: novembro 13, 19 e 25).

### Folga comprada
Folga em que você trabalha e recebe. O dia passa a contar como trabalho (status "folga comprada" no Ponto) e pode ser desfeita. Só vale para dia que é folga.

### Troca de folga
Só com **pedido e autorização**. O pedido fica "pedida" e **não muda a escala**; ao ser marcada "autorizada" a folga e o dia de trabalho se invertem; "negada" ou cancelada não muda nada. O app registra quem decidiu e quando, mas **não impede** ninguém de decidir: a autorização real é da gerência. Há texto pronto para pedir.

### Ponto: 4 batidas
Entrada, ida ao intervalo, volta do intervalo, saída. Horas trabalhadas = (intervalo 1 − entrada) + (saída − volta). **Dia incompleto** (falta batida) não entra no saldo: fica como pendência para justificar (sem papel, perdeu o papel, esqueceu de pegar, esqueceu de bater). "Primeiro dia com registros" (`startDate`) evita pendências de datas anteriores. Carga padrão 7h20 (440 min).

### Versão pessoal
Um único usuário (administrador), login por **usuário + senha** (4 a 32 caracteres; a temporária exige troca no primeiro acesso; sugestão de 6+ sem sequências). A senha só protege a tela neste aparelho. Preferências iniciais: Fantasia, Animação e Terror.

### Backup com fotos
Ajustes > Backup exporta dados **e fotos dos comprovantes** num único arquivo; restaurar traz tudo de volta. As fotos contêm CPF: **nunca** coloque o arquivo no GitHub (o `.gitignore` já bloqueia `pico-dados-*.json`).

### v3.1
- **Adicionar sessão (aba Sessões):** o filme é escolhido numa lista dos filmes em cartaz (sessões de hoje em diante + catálogo), com "Outro (digitar)" para exceções; a sala vem da lista de salas cadastradas e os **lugares são preenchidos pela sala** (só ficam editáveis se a sala ainda não tem lugares).
- **Coletor:** se o `robots.txt` do site não puder ser lido, a coleta daquele site **não é feita** (antes seguia em frente). O Velox não permite coleta automática; sessões vêm do AdoroCinema e o restante é lançado manualmente.
- **Dados são por aparelho.** Não há servidor: celular e computador não se sincronizam sozinhos. Use Exportar/Restaurar backup para levar os dados de um aparelho ao outro.
- Placeholders dos campos ficam legíveis no modo escuro.
