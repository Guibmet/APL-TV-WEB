# APL TV no GitHub Pages (iPhone / Android)

## 1) Publicar o app
1. Em github.com crie um repositório **público** (ex.: `apltv`).
2. Envie **todo o conteúdo desta pasta** (index.html, css, js, fonts, data, config.js, icon.png, manifest.webmanifest e a pasta proxy) para a raiz do repositório.
3. Settings → Pages → Source: *Deploy from a branch* → branch `main`, pasta `/ (root)` → Save.
4. Em ~1 min o app abre em `https://SEU-USUARIO.github.io/apltv/`.
5. No iPhone (Safari): Compartilhar → Adicionar à Tela de Início. Use com o aparelho na horizontal.

## 2) Proxy (necessário para playlists sem CORS e para playlists http://)
Sem servidor próprio, o Safari bloqueia a leitura de muitas playlists. O Worker gratuito da Cloudflare resolve.
1. Crie conta grátis em dash.cloudflare.com → Workers & Pages → Create → Worker → nome `apltv-proxy` → Deploy.
2. Edit code → apague tudo → cole o conteúdo de `proxy/worker.js` → Deploy.
3. Settings → Variables → adicione `ALLOWED_ORIGIN` = `https://SEU-USUARIO.github.io` (sem barra no final). Assim só o seu site usa o proxy.
4. Copie o endereço do Worker (`https://apltv-proxy.SEU-SUBDOMINIO.workers.dev`).
5. No GitHub, edite `config.js` e coloque: `window.APLTV_HELPER_URL = "https://apltv-proxy.SEU-SUBDOMINIO.workers.dev";`
6. Aguarde ~1 min e reabra o app no iPhone.

## Limites
- **Vídeo http://** continua bloqueado: o Safari não toca stream http dentro de página https. O proxy só resolve a *leitura da lista*, não o vídeo. Peça a versão https ao provedor ou teste trocar `http://` por `https://`.
- Guia de programação (EPG em XMLTV), IMDb, timeshift e editor pelo celular dependem do helper completo e não funcionam neste modo.
- Playlists e favoritos ficam salvos **em cada aparelho** (não sincronizam).
- Só toca o que o Safari toca (HLS/MP4); MKV, AVI e DASH não.
- **Não publique** os arquivos `.pem` nem o `.apk` no GitHub (o `.pem` de chave privada é secreto).
