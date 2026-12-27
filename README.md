# Cleiton Vianna — portfólio 3D em blocos

Uma ilha flutuante feita de blocos, em 3D (Three.js). A câmera voa pela ilha conforme o scroll, e o dia vira noite até a seção de contato. Clicar num bloco quebra o bloco; no **modo Explorar** dá para girar a ilha e construir.

Tudo é gerado em código: o terreno, as construções, as texturas em pixel art, o céu, as nuvens, a cachoeira, as pétalas e os sons. Só a vitrine de vídeos usa arquivos prontos (`assets/videos/`).

## Publicar no GitHub Pages
Site no ar: https://keuvianna.github.io/Cleiton-Vianna---Sites-interativos/

1. No repositório: **Settings → Pages**.
2. Em *Build and deployment*, escolha **Deploy from a branch**, a branch que você usar e a pasta `/ (root)`.
3. Abra o endereço que o GitHub mostrar.

O site publicado **não precisa de build**: `js/app.js` já vem pronto. Para testar localmente: `python3 -m http.server` e abra `http://localhost:8000`.

## O que editar (sem build)
| O quê | Onde |
|---|---|
| WhatsApp, Instagram, GitHub, e-mail | `js/config.js` |
| Projetos (título, texto, tags, link "Ver site") | cartões `<li class="card">` em `index.html` (há um comentário explicando) |
| Vídeos (arquivos, título, texto) | itens `<li>` da lista `.vids` em `index.html` e a pasta `assets/videos/` |
| Textos | `index.html` |
| Cores e fontes da interface | variáveis `:root` no topo de `css/style.css` |

## Mexer na ilha (precisa de build)
O código 3D fica em `src/` e é juntado em `js/app.js` com o esbuild:

```
npm install
npm run build     # gera js/app.js e os app.js dos três projetos
npm run watch     # gera de novo a cada alteração
```

| Arquivo | O que tem |
|---|---|
| `src/world.js` | a geração da ilha, os blocos, as construções (cabana, galeria, oficina, farol, praça "CV"), as árvores e a malha com sombreamento |
| `src/textures.js` | as texturas em pixel art de cada bloco e os ícones isométricos |
| `src/main.js` | cena, luzes, céu, ciclo do dia (`SKY`), câmera de cada seção (`KEYS`), modo explorar, sons |
| `src/videos.js` | a vitrine de vídeos: prévia sem som e janela do vídeo inteiro |
| `src/telao.js` | o celular gigante de blocos que mostra as capas |
| `src/ui.js` | links de contato, botões magnéticos, avisos, barra de progresso |

- **Câmera de cada seção:** em `KEYS` (`src/main.js`), cada seção tem um alvo (`tgt`, em coordenadas de bloco), a distância, o ângulo (`az`, `el`) e o deslocamento da imagem (`sx` no computador, `msy` no celular) para abrir espaço para o texto.
- **Outra ilha:** troque a semente em `new World(7)`.
- **Projetos na galeria 3D:** as quatro telas usam as texturas `SCR1` a `SCR4` em `src/textures.js`.

## Projetos de demonstração (fictícios)
| Pasta | O que tem |
|---|---|
| `projetos/cafeteria/` | **Torra & Tempo**: xícara 3D com latte art que dá para desenhar com o mouse (ou o dedo, com o botão Desenhar), vapor que reage ao movimento, grãos que fogem do cursor e pulam ao toque; copo 3D que enche conforme a bebida montada; grão 3D que escurece com a torra e "estala" no 1º e 2º crack; cardápio com prévia de foto e item voando até a sacola; galeria arrastável; mapa de mesas na reserva. |
| `projetos/odonto/` | **Lume Odontologia**: arcadas 3D que clareiam com o controle de cor; mapa 3D com os 32 dentes (toque, passe o mouse ou use as setas); alinhadores 3D que endireitam os dentes conforme a rolagem; cartões de tratamento que abrem as etapas; perguntas com animação; confete ao agendar; galeria arrastável. |
| `projetos/academia/` | **Pulso Academia**: kettlebell 3D de ferro fundido que gira ao arrastar, balança com a rolagem e solta magnésio ao toque; boneco 3D que acende os músculos de cada dia do treino (o treino muda com o objetivo e os dias por semana, e o boneco vira de costas ou dá a volta quando precisa); planos com preço calculado na hora; grade de aulas com vagas e reserva; batimentos no topo que aceleram com a rolagem; aula experimental com horários tirados da grade; confete ao agendar. |
| `projetos/PROMPTS-IMAGENS.md` | Os prompts para gerar as fotos no Gemini, com o nome de cada arquivo e o formato. Salve as fotos em `projetos/cafeteria/img/`, `projetos/odonto/img/` e `projetos/academia/img/`; até lá aparece um cartão no lugar. |

Código dos projetos: `src/cafe/main.js`, `src/odonto/main.js` e `src/academia/main.js`, que usam `src/shared/stage.js` (um único canvas WebGL desenha várias cenas, cada uma dentro do seu bloco da página) e `src/shared/fx.js` (cursor, botões magnéticos, título com letras vivas, inclinação com brilho, galeria arrastável). Textos, preços e a lógica dos formulários ficam no próprio `index.html` de cada projeto e não precisam de build. Sem WebGL, as páginas mostram as ilustrações em SVG.

## Detalhes
- Modo explorar: arrastar gira, roda/pinça dá zoom, clique usa a ferramenta (quebrar ou colocar), botão direito faz o contrário, teclas 1–9 escolhem o bloco, Esc sai. "Restaurar ilha" desfaz tudo.
- Celular: a câmera se afasta para caber a ilha, o texto fica embaixo e a resolução cai sozinha se o aparelho estiver lento (o brilho das luzes é desligado primeiro).
- `prefers-reduced-motion`: sem balanço da câmera, sem pétalas e sem animação de entrada dos textos.
- Fontes Poppins e Silkscreen (licença OFL) estão em `assets/fonts/`. Nada depende de CDN.
