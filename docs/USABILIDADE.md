# Usabilidade — heurísticas aplicadas (Nielsen)

| Heurística | Como aparece no app |
|---|---|
| Visibilidade do status | Tela "Hoje" mostra trabalho/folga, estresse e vouchers de imediato; avisos de ação (toast) após salvar |
| Linguagem do usuário | Português simples ("folga", "caixa", "apoio", "vouchers"), sem jargão técnico |
| Controle e liberdade | Ajustes de escala reversíveis; backup/restauração; confirmação antes de excluir |
| Consistência | Mesmos botões, cores e padrões em todas as telas; navegação fixa |
| Prevenção de erros | Validação (horário, filme/sala, troca trabalho↔folga); aviso ao usar mais vouchers que o permitido |
| Reconhecimento > memória | Calendário com status visível; listas de filmes no campo de sessão; lembrete de voucher |
| Flexibilidade | Entrada manual, importação JSON ou coletor; ajustes de dia e de semana |
| Design minimalista | Cartões curtos, uma ideia por cartão |
| Ajuda a recuperar erros | Mensagens dizem o que fazer ("Informe filme e sala") |
| Ajuda e documentação | Textos de apoio nas telas + estes docs |

## Acessibilidade

- Nível de estresse **sempre com texto** (Tranquilo/Moderado/Puxado/Crítico), não só cor.
- Alvos de toque ≥ 44 px; foco visível por teclado; rótulos em todos os campos; `aria-label` nos botões de ícone.
- Tema escuro/claro automático (`prefers-color-scheme`); respeita "reduzir movimento".
- Layout responsivo: barra inferior no celular, menu lateral no desktop.
