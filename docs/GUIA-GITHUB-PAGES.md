# Guia: publicar o Pico de graça no GitHub Pages

> Resultado: um endereço `https://SEU-USUARIO.github.io/pico/` que abre no celular e no computador. Pode instalar como app ("Adicionar à tela inicial").

**Aviso importante:** o Pages gratuito exige repositório **público**. O código ficará visível, mas **seus dados não**: eles ficam só no seu aparelho (e no arquivo de backup, que você nunca sobe). Se quiser repositório privado, use Netlify ou Cloudflare Pages (ver final).

## 1. Criar conta e repositório
1. Crie conta em github.com (grátis).
2. Clique em **New repository**. Nome: `pico`. Marque **Public**. Não marque README. **Create**.

## 2. Subir o código (pelo navegador, sem instalar nada)
1. Descompacte `pico-codigo-fonte.zip` no computador.
2. No repositório vazio, clique em **uploading an existing file**.
3. Arraste **o conteúdo** da pasta (não a pasta em si). Precisa subir a pasta oculta `.github`; se o navegador não mostrar, use o jeito 2B.
4. **Commit changes**.

**2B (pelo terminal, mais seguro):**
```
cd pasta-do-pico
git init && git add . && git commit -m "Pico v3.0"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/pico.git
git push -u origin main
```
Confira que `pico-dados-pessoais.json` **não** foi junto (o `.gitignore` cuida disso).

## 3. Ligar o Pages
1. No repositório: **Settings → Pages**.
2. Em **Build and deployment → Source**, escolha **GitHub Actions**.
3. Aba **Actions**: o fluxo "Atualizar dados e publicar" roda sozinho (leva 1–3 min). Se não rodar, clique nele → **Run workflow**.
4. Ao ficar verde, o endereço aparece em Settings → Pages.

Se o passo de testes falhar, abra o log: o publicar só acontece com testes passando.

## 4. (Opcional) Coleta automática de sessões
Em **Settings → Secrets and variables → Actions → New repository secret**, crie `TMDB_API_KEY` (e `YOUTUBE_API_KEY` se usar). Nunca escreva a chave dentro de arquivos do código. Sem as chaves, o app publica do mesmo jeito, sem dados novos.

## 5. Primeiro acesso
1. Abra o endereço no celular. Usuário `danih`, senha temporária do arquivo `LOGIN-TEMPORARIO.md`. O app pede para criar sua senha.
2. **Ajustes → Backup → Restaurar de um arquivo** e escolha `pico-dados-pessoais.json` (escala de dezembro, pontos de novembro, preferências).
3. Em **Ponto**, veja as pendências de novembro e justifique.

## 6. Atenção: dados por aparelho
Os dados ficam no navegador de cada aparelho. Para usar no celular e no PC, faça **Exportar backup** num e **Restaurar** no outro. Limpar dados do navegador apaga tudo: exporte backup de vez em quando.

## 7. Atualizar o app depois
Substitua os arquivos no repositório (ou `git push`). O Actions publica sozinho. Se o celular mostrar versão antiga, feche e reabra o app (o cache muda a cada versão).

## Alternativa privada: Netlify / Cloudflare Pages
Crie conta, **Add new site → Import from Git** (repositório privado), comando `npm run build`, pasta `dist`. Também grátis.
