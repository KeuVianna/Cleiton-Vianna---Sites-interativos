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

## Cidade real em 3D (fundo do site inteiro)
O fundo fixo do site é uma **foto real com mapa de profundidade**, desenhada em WebGL por `js/cidade3d.js` (sem bibliotecas). Em `assets/cidade/`:

| Arquivo | O que é |
|---|---|
| `plano.jpg` | a foto (1530×2720; também é o plano B, se o WebGL não existir ou com movimento reduzido) |
| `profundidade.png` | mapa de profundidade (claro = perto, escuro = longe) |
| `personagens.png` | as pessoas, em PNG transparente, que andam sobre a rua (com reflexo no asfalto) |

A câmera avança pela rua com paralaxe real por profundidade. Cada seção leva a câmera mais fundo na cidade (veja `STATES` em `js/main.js`) até o fundo "virar a rua"; um véu escuro por cima mantém o texto legível. O mouse (ou o balanço no celular) mexe a câmera. A chuva, as luzes de neon, a neblina e os reflexos do asfalto molhado são calculados em tempo real, e o scroll acelera a chuva. O título "CLEITON" fica *entre* os prédios: some atrás de quem está mais perto.

**Trocar a cidade:** gere os 2 arquivos para a nova foto (o modelo de profundidade usado foi o Depth Anything V2 Small) e ajuste, no topo de `js/cidade3d.js`, `IMG_ASPECT`) e `VP` (ponto de fuga).
**Direitos da foto:** confirme que você pode usar a imagem publicamente.

## Detalhes
- Celular: sem mouse, a câmera balança sozinha e desliza com o scroll; a resolução do WebGL se ajusta sozinha se o aparelho estiver lento; os cartões 3D giram conforme passam pelo centro da tela; o cubo 3D se arrasta com o dedo.
- `prefers-reduced-motion`: foto estática (sem WebGL), sem pin, sem câmera no scroll, texto todo visível, projetos em fila com rolagem lateral nativa.
- GSAP 3.15.1 e a fonte Poppins estão em `vendor/` e `assets/fonts/` (nada depende de CDN).
