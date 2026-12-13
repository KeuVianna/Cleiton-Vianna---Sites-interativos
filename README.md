# Cleiton Viana — portfólio 3D em blocos

Uma ilha flutuante feita de blocos, em 3D (Three.js). A câmera voa pela ilha conforme o scroll, e o dia vira noite até a seção de contato. Clicar num bloco quebra o bloco; no **modo Explorar** dá para girar a ilha e construir.

Tudo é gerado em código: o terreno, as construções, as texturas em pixel art, o céu, as nuvens, a cachoeira, as pétalas e os sons. Não há imagens nem vídeos.

## Publicar no GitHub Pages
1. No repositório: **Settings → Pages**.
2. Em *Build and deployment*, escolha **Deploy from a branch**, a branch que você usar e a pasta `/ (root)`.
3. Abra o endereço que o GitHub mostrar.

O site publicado **não precisa de build**: `js/app.js` já vem pronto. Para testar localmente: `python3 -m http.server` e abra `http://localhost:8000`.

## O que editar (sem build)
| O quê | Onde |
|---|---|
| WhatsApp, Instagram, GitHub, e-mail | `js/config.js` |
| Projetos (título, texto, tags, link "Ver site") | cartões `<li class="card">` em `index.html` (há um comentário explicando) |
| Textos | `index.html` |
| Cores e fontes da interface | variáveis `:root` no topo de `css/style.css` |

## Mexer na ilha (precisa de build)
O código 3D fica em `src/` e é juntado em `js/app.js` com o esbuild:

```
npm install
npm run build     # gera js/app.js
npm run watch     # gera de novo a cada alteração
```

| Arquivo | O que tem |
|---|---|
| `src/world.js` | a geração da ilha, os blocos, as construções (cabana, galeria, oficina, farol, praça "CV"), as árvores e a malha com sombreamento |
| `src/textures.js` | as texturas em pixel art de cada bloco e os ícones isométricos |
| `src/main.js` | cena, luzes, céu, ciclo do dia (`SKY`), câmera de cada seção (`KEYS`), modo explorar, sons |
| `src/ui.js` | links de contato, botões magnéticos, avisos, barra de progresso |

- **Câmera de cada seção:** em `KEYS` (`src/main.js`), cada seção tem um alvo (`tgt`, em coordenadas de bloco), a distância, o ângulo (`az`, `el`) e o deslocamento da imagem (`sx` no computador, `msy` no celular) para abrir espaço para o texto.
- **Outra ilha:** troque a semente em `new World(7)`.
- **Projetos na galeria 3D:** as quatro telas usam as texturas `SCR1` a `SCR4` em `src/textures.js`.

## Detalhes
- Modo explorar: arrastar gira, roda/pinça dá zoom, clique usa a ferramenta (quebrar ou colocar), botão direito faz o contrário, teclas 1–9 escolhem o bloco, Esc sai. "Restaurar ilha" desfaz tudo.
- Celular: a câmera se afasta para caber a ilha, o texto fica embaixo e a resolução cai sozinha se o aparelho estiver lento (o brilho das luzes é desligado primeiro).
- `prefers-reduced-motion`: sem balanço da câmera, sem pétalas e sem animação de entrada dos textos.
- Fontes Poppins e Silkscreen (licença OFL) estão em `assets/fonts/`. Nada depende de CDN.
