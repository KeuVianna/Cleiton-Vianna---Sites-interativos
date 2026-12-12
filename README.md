# Cleiton Viana — portfólio interativo

Site estático (HTML + CSS + JavaScript puros, com GSAP e ScrollTrigger). Sem build, caminhos relativos: funciona direto no GitHub Pages.

## Publicar no GitHub Pages
1. No repositório: **Settings → Pages**.
2. Em *Build and deployment*, escolha **Deploy from a branch**, branch `main` (ou a que você usar) e pasta `/ (root)`.
3. Abra o endereço que o GitHub mostrar.

Para testar localmente: `python3 -m http.server` e abra `http://localhost:8000`.

## O que editar
| O quê | Onde |
|---|---|
| WhatsApp, Instagram, GitHub, e-mail | `js/config.js` |
| Projetos (título, texto, tags, link do botão "Ver site") | cartões `<li class="card">` em `index.html` (há um comentário explicando) |
| Textos | `index.html` |
| Cores | variáveis `:root` no topo de `css/style.css` |

## Cidade em camadas
As 4 camadas ficam em `assets/city/` e são `<img>` dentro de `.layer` no `index.html`. Para usar suas próprias imagens (PNG/WebP/SVG), troque os arquivos ou o `src`. `data-depth` controla o parallax do mouse; `data-zoom` controla o quanto cada camada se aproxima quando a câmera avança no scroll. As camadas 1–2 ficam atrás do nome, 3–4 na frente.
Para regenerar a cidade de exemplo: `node tools/gerar-cidade.mjs`.

## Detalhes
- Celular: sem mouse, o parallax vira balanço suave + deslocamento pelo scroll; os cartões 3D giram conforme passam pelo centro da tela; o cubo 3D se arrasta com o dedo.
- `prefers-reduced-motion`: sem pin, sem câmera no scroll, texto todo visível, projetos em fila com rolagem lateral nativa.
- GSAP 3.15.1 e a fonte Poppins estão em `vendor/` e `assets/fonts/` (nada depende de CDN).
