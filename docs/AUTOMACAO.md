# Atualização automática (nuvem)

Objetivo: todo dia o coletor roda, o app é reconstruído com `data/sessions.json` novo e publicado no mesmo endereço — sem você fazer nada. Seu celular só precisa abrir o app (ele busca os dados novos, no máximo 1x a cada 24 h, ou pelo botão "Atualizar").

> Este fluxo **não foi testado em um repositório real**. Siga e, se algum passo falhar, me mande a mensagem de erro.

## Passo a passo (GitHub Pages — grátis)

1. Crie uma conta no GitHub e um repositório **privado ou público** (o app não contém dados pessoais; seus dados ficam no celular).
2. Suba o código-fonte (`pico-codigo-fonte.zip` extraído) para o repositório, na branch `main`, incluindo a pasta `.github/`.
3. No repositório: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. (Recomendado) Chave do TMDB: crie conta em themoviedb.org → Configurações → API → peça uma chave (grátis). No repositório: **Settings → Secrets and variables → Actions → New repository secret** → nome `TMDB_API_KEY`.
5. Vá em **Actions → "Atualizar dados e publicar" → Run workflow**. Ao terminar, o endereço aparece no resumo (algo como `https://seu-usuario.github.io/seu-repo/`).
6. Instale o app no celular a partir desse endereço (ver README). Dali em diante ele se republica 2x/dia (08h e 16h, horário de Brasília).

## Observações

- Se o **coletor falhar**, o app é publicado mesmo assim (sem dados novos). Veja o log em Actions → execução → "Coletar dados".
- Alguns sites bloqueiam IPs de nuvem. Se o AdoroCinema ou o Moviecom falharem só no GitHub, rode `npm run collect` no seu PC e publique manualmente, ou me peça para ajustar a estratégia.
- **Seus dados no celular não são afetados** por republicações: o app só *mescla* o que chega, e nunca apaga o que você digitou (vendidos, lugares confirmados, hype manual).
- O endereço precisa continuar o mesmo: mudar de endereço = o navegador trata como outro app e você perde os dados locais (faça backup em Ajustes antes).
- Netlify/Cloudflare Pages também servem, mas o agendamento diário seria configurado de outro jeito (build hook + cron externo).
