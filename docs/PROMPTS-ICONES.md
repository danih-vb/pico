# Prompts de ícones e imagens (para gerar no GPT)

O app já vem com ícones próprios em SVG. Se quiser trocar por arte sua:

1. Gere a imagem, salve como **SVG** (ideal) ou **PNG transparente 256×256** em `public/icons/` (ex.: `hoje.png`).
2. Em `src/components/Icon.tsx`, preencha `CUSTOM_ICONS`, ex.: `{ hoje: 'hoje.png', precos: 'precos.png' }`.
3. `npm run build`. Quem não tiver arquivo continua com o ícone padrão.

**Dica de coerência:** use SEMPRE o mesmo bloco de estilo abaixo no início de cada prompt.

## Bloco de estilo (cole antes de cada pedido)

> Flat icon, rounded geometric shapes, uniform 2px-like outline weight, single solid color on a fully transparent background, no gradients, no shadows, no text, centered with generous padding, 1:1 square, vector look, cinema theme.

Para ícone de menu (herda a cor do tema) peça **monocromático preto**. Para ilustração de destaque peça "two-tone: royal blue #1a4797 and warm yellow #f5b301".

## Ícones do menu (um prompt por arquivo)

| Arquivo | Pedido (depois do bloco de estilo) |
|---|---|
| `hoje.png` | A house shape with a small film-clapper roof |
| `escala.png` | A calendar with a check mark inside one day |
| `lancar.png` | A cinema ticket with a plus sign in the middle |
| `sessoes.png` | A film clapperboard, slightly open |
| `relatorios.png` | A bar chart with three bars and a rising line |
| `filmes.png` | A popcorn bucket with popcorn overflowing |
| `precos.png` | A price tag with a dollar sign |
| `notas.png` | A notepad with a pencil |
| `calc.png` | A pocket calculator |
| `config.png` | A gear with a small film reel in the center |

## Estados do estresse (selos coloridos)

| Arquivo | Pedido |
|---|---|
| `nivel-tranquilo.png` | A calm smiling popcorn kernel, green #15803d |
| `nivel-moderado.png` | A neutral popcorn kernel with a small sweat drop, yellow #a16207 |
| `nivel-puxado.png` | A stressed popcorn kernel, wide eyes, orange #c2410c |
| `nivel-critico.png` | A popcorn kernel exploding with steam lines, red #b91c1c |

## Ilustrações de apoio (telas vazias)

- `vazio-sessoes.png`: *An empty cinema room seen from the back, rows of seats, a lit screen, two-tone blue and yellow, minimal.*
- `vazio-notas.png`: *A sticky note and a pencil on a clean surface, two-tone blue and yellow, minimal.*
- `escala-folga.png`: *A deck chair with a ticket stub next to it, relaxed mood, two-tone blue and yellow.*
- `logo-pico.png`: *A minimalist mountain-peak shape formed by a film strip, royal blue and yellow, app logo, rounded square background.*

## Ícones de sessão (etiquetas)

`3d.png` (óculos 3D), `infinity.png` (símbolo infinito dentro de uma tela), `dublado.png` (balão de fala com microfone), `legendado.png` (balão com linhas de texto), `poltrona.png` (poltrona de cinema com número), `ultimos-lugares.png` (poltrona com ponto de exclamação).

## Já gerados e em uso (v1.5)

Menu (10 ícones), 4 selos de estresse, `escala-folga`, `vazio-sessoes`, `vazio-notas` e o logo (também vira ícone do app e favicon). Ficam em `public/icons/`. Nos títulos dos cartões o app usa o ícone de traço padrão (herda a cor do tema); as artes coloridas aparecem no menu, nos selos e nas telas vazias.

## Ainda faltam (etiquetas das sessões e filmes)

Mesmo bloco de estilo, **uma etiqueta por arquivo, PNG transparente quadrado**. Para etiquetas pequenas, peça ícone simples e bem legível em 32 px:

| Arquivo | Pedido |
|---|---|
| `tag-3d.png` | A pair of 3D glasses (red and cyan lenses) |
| `tag-infinity.png` | An infinity symbol inside a rounded screen frame |
| `tag-dublado.png` | A speech bubble with a small microphone |
| `tag-legendado.png` | A speech bubble with two lines of subtitle text |
| `tag-poltrona.png` | A cinema seat with a small number on the backrest |
| `tag-ultimos-lugares.png` | A cinema seat with an exclamation mark badge |
| `tag-pre-venda.png` | A ticket with a small clock |
| `tag-estreia.png` | A star burst badge with a film clapper |
| `tag-em-breve.png` | A calendar page with a film reel and a small arrow |
| `tag-em-cartaz.png` | A cinema marquee sign (lightbulbs border) |
| `class-livre.png`, `class-10.png`, `class-12.png`, `class-14.png`, `class-16.png`, `class-18.png` | Rounded square badge with the number (or "L"), colors as in Brazil's age rating: green L, blue 10, yellow 12, orange 14, red 16, black 18, white bold numeral |
| `meia.png` | A ticket cut in half |
| `voucher.png` | A gift ticket with a ribbon |
| `sala-3d.png` | A cinema room door with a "3D" plate |
| `clube-m-mais.png` | A rounded badge with a plus sign and a star (loyalty club) |

Depois de salvar em `public/icons/`, me mande o zip que eu ligo no app (etiquetas de sessão, classificação nos filmes, selos de pré-venda/estreia/em breve).

## Novos (v2.0): treino, pipoca, conquistas, bomboniere e acesso

Mesmo bloco de estilo. **Ícones do menu = monocromático preto, PNG transparente 256×256.** Ilustrações = duas cores (azul #1a4797 e amarelo #f5b301). Nome do arquivo na coluna da esquerda.

### Menu (3 que faltam; hoje usam o desenho padrão)
| Arquivo | Pedido |
|---|---|
| `decorar.png` | An open notebook with a bookmark and a small film strip |
| `pipoca.png` | A popcorn machine (cart) with a popcorn kettle on top |
| `treino.png` | A trophy cup with a small star and a graduation cap |

### Treino e gamificação
| Arquivo | Pedido |
|---|---|
| `nivel-1-trainee.png` | A single popcorn kernel with a small "1" ribbon, bronze #b45309 |
| `nivel-2-operadora.png` | A popcorn kernel wearing a cinema usher cap, silver #64748b |
| `nivel-3-caixa-pro.png` | A popcorn kernel holding a cash-register ticket, gold #ca8a04 |
| `nivel-4-referencia.png` | A popcorn kernel with a shield and a star, royal blue #1a4797 |
| `nivel-5-mestre-do-pico.png` | A popcorn kernel with a crown on top of a mountain peak, yellow #f5b301 |
| `streak-fogo.png` | A flame made of popcorn, orange #c2410c |
| `xp-estrela.png` | A star with a small plus sign, yellow #f5b301 |
| `meta-do-dia.png` | A circular target with a check mark in the center, blue #1a4797 |
| `vazio-treino.png` | A cinema seat with an open book on it, two-tone blue and yellow, minimal |
| `treino-concluido.png` | A popcorn kernel celebrating with confetti and a trophy, two-tone blue and yellow |

### Conquistas (8 medalhas, círculo com borda, ícone no centro)
| Arquivo | Pedido |
|---|---|
| `badge-primeira-resposta.png` | A round medal with a check mark |
| `badge-3-dias.png` | A round medal with a small flame and the number 3 |
| `badge-semana.png` | A round medal with a calendar and the number 7 |
| `badge-mes.png` | A round medal with an iron-link chain and the number 30 |
| `badge-100.png` | A round medal with the number 100 |
| `badge-mira-certa.png` | A round medal with an archery target and an arrow in the center |
| `badge-quarto.png` | A round medal with a quarter-filled circle |
| `badge-metade.png` | A round medal with a half-filled circle |
| `badge-bloqueada.png` | A round gray medal with a padlock (for locked achievements) |

### Pipoca
| Arquivo | Pedido |
|---|---|
| `vazio-pipoca.png` | An empty popcorn kettle with a small question mark, two-tone blue and yellow |
| `pipoca-panela.png` | A popcorn kettle (batch) with steam, monocromático |
| `pipoca-sobrou.png` | A popcorn bucket overflowing, monocromático |
| `pipoca-faltou.png` | An empty popcorn bucket, monocromático |
| `pipoca-na-medida.png` | A half-full popcorn bucket with a check mark, monocromático |
| `pipoca-relogio.png` | A popcorn kernel with a clock (best time to pop), monocromático |

### Bomboniere (uma categoria por arquivo, monocromático)
| Arquivo | Pedido |
|---|---|
| `cat-pipoca-salgada.png` | A popcorn bucket with a salt shaker |
| `cat-pipoca-doce.png` | A popcorn bucket with a swirl of caramel |
| `cat-pipoca-mista.png` | A popcorn bucket split in two halves |
| `cat-combo.png` | A popcorn bucket and a soda cup side by side |
| `cat-refrigerante.png` | A soda cup with straw and lid |
| `cat-agua.png` | A water bottle with a drop |
| `cat-suco.png` | A juice box with a straw and an orange slice |
| `cat-energetico.png` | A tall energy-drink can with a lightning bolt |
| `cat-chocolate.png` | A chocolate bar partly unwrapped |
| `cat-bibs.png` | A small bag of candy / sweets |
| `cat-souvenir.png` | A collectible cup with a film-reel pattern |
| `cat-m-prime.png` | A badge with a crown and a plus sign |
| `cat-m-black.png` | A black rounded badge with a plus sign and a star |
| `cat-m-blue.png` | A blue rounded badge with a plus sign |

### Ingressos (tipos que aparecem no detalhe da sessão)
| Arquivo | Pedido |
|---|---|
| `ing-inteira.png` | A full cinema ticket |
| `ing-crianca.png` | A cinema ticket with a small child silhouette |
| `ing-senior.png` | A cinema ticket with a walking cane |
| `ing-pacote-familia.png` | Four cinema tickets fanned out |
| `ing-promocao.png` | A cinema ticket with a percent sign |

### Salas e mapa de poltronas
| Arquivo | Pedido |
|---|---|
| `poltrona-livre.png` | A cinema seat, outline only |
| `poltrona-ocupada.png` | A cinema seat, filled solid |
| `poltrona-bloqueada.png` | A cinema seat with a cross over it |
| `poltrona-cadeirante.png` | A wheelchair access symbol on a cinema seat |
| `sala.png` | The back of a cinema room: screen and three rows of seats |

### Acesso e perfis
| Arquivo | Pedido |
|---|---|
| `lock.png` | A padlock with a small film strip as the shackle, two-tone blue and yellow |
| `perfil-dona.png` | A round avatar with a crown, monocromático |
| `perfil-gerente.png` | A round avatar with a tie and a clipboard, monocromático |
| `perfil-equipe.png` | A round avatar with a cinema usher cap, monocromático |

### Escala e equipe
| Arquivo | Pedido |
|---|---|
| `funcao-caixa.png` | A cash register with a ticket coming out |
| `funcao-apoio.png` | Two hands helping, with a small star |
| `intervalo.png` | A coffee cup with a clock |
| `domingo-folga.png` | A calendar page with a sun and the letter D |
