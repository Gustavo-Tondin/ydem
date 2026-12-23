# Changelog antigo

Contagem usada durante a construção, de 2026-11-03 a 2026-12-23 (0.1.0 a 0.130.0), antes da primeira versão pública. A contagem recomeçou na 0.1.0 de 2026-12-23: `CHANGELOG.md`.

## 0.130.0 · 2026-12-23

### Added
- **Aviso de versão nova:** no AppImage, a barra de título diz quando há uma versão mais nova. Update baixa, Restart troca o arquivo e reabre as mesmas abas, Not now deixa para o dia seguinte. Substitui os dois diálogos.
- **Check for updates daily:** no menu do app, ligado por padrão. A busca passa de "a cada abertura" para uma vez por dia; desligado, o app não procura versão nenhuma.
- **A versão do app** aparece no fim do menu.
- **Página de release:** cada tag `v*` monta o AppImage no GitHub, num rascunho com as instruções de instalação.

## 0.129.0 · 2026-12-23

### Added
- **Home em cartões:** cada projeto recente aparece com a miniatura da página principal, o nome e a data; o caminho aparece ao parar o mouse. Com a página principal ainda vazia, a miniatura é o primeiro frame desenhado. As imagens se atualizam quando a Home aparece, só as dos projetos que mudaram.
- **New project…:** na Home e no menu do app. Pede nome e lugar, cria a pasta no formato e abre num canvas de desenho vazio.
- **Menu de cada projeto** (⋯ ou botão direito): Open, Show in folder e Remove from list, que tira o cartão e não mexe na pasta.

## 0.128.0 · 2026-12-23

### Added
- **Projetos em abas:** cada pasta aberta é uma aba na barra de título, numa janela só. Abrir uma pasta (pela Home, pelo menu, por outro início do app ou pelo MCP) cria a aba ou volta à que já existe. Fecha no ×, no botão do meio ou com Ctrl+W; Ctrl+Tab e Ctrl+Shift+Tab passam por elas.
- **Home:** a aba da casa, à esquerda, lista as pastas abertas antes, a última primeiro, com Open folder…. O app aberto sem pasta começa nela, no lugar do diálogo, e fechar o último projeto volta a ela. A lista começa vazia: conta a partir desta versão.

### Changed
- O menu da pasta (Export…, Organize…, Show in folder) abre no quadrado do app, no canto esquerdo da barra, e ganhou Open folder….
- MCP: `show` traz a aba da pasta para a frente; `open` a abre atrás do projeto em uso; o `project_info` lista as abas e diz qual está na frente.

## 0.127.0 · 2026-12-22

### Added
- **Breakpoints do componente na instância:** com uma instância selecionada, o painel mostra em que larguras o componente muda sozinho ("Desktop, Mobile ≤ 768"). Só para ver: a edição segue no canvas Components.
- **Aviso de variação que devia ser breakpoint:** o `check` aponta a variação com nome de aparelho (`mobile`, `tablet`, `desktop`…) e a que só muda layout. São avisos, não travam nada.
- **Renomear página e canvas pelo MCP:** o comando `rename` também troca o nome do arquivo de uma página (os quadros dela em todos os canvases e os links das outras páginas acompanham) e o de um canvas de breakpoints. Um Ctrl+Z desfaz tudo. Uma `index.html` mantém o nome, porque links como `./` dependem dele.

### Fixed
- Um Text criado num quadro fora da fonte volta a avisar que só aparece naquela largura ("At 768 only").

## 0.126.1 · 2026-12-22

### Fixed
- Um duplo clique que entra num elemento e cai num texto só seleciona o texto, como no Figma; antes já abria a edição. O duplo clique num texto que já estava selecionado segue abrindo.
- O painel não registra mais erro quando a página que ele lia é apagada ou a janela fecha.

## 0.126.0 · 2026-12-22

### Added
- **Color picker:** um clique na bolinha de cor de qualquer campo do painel (Fill, Border, texto, Background da página, variável de componente, Selection colors) abre o seletor ao lado do painel: área de saturação e brilho, barras de matiz e opacidade, valor em Hex, RGB ou HSL e opacidade em %. O arrasto aparece na página na hora e grava uma vez, ao soltar (um Ctrl+Z); Esc no meio do arrasto desfaz, Esc ou o × fecha. As setas movem 1, com Shift 10. Em Selection colors a página só muda ao soltar.
- **Tokens e Page:** embaixo do seletor, a lista das variáveis de cor do projeto (um clique grava a variável) ou das cores que a página já usa (um clique grava o valor).
- **Gradient no Fill:** a aba Gradient traz a barra, o ângulo e a posição da parada, e o seletor edita a parada escolhida. A bolinha de uma parada abre direto nela.
- **Conta-gotas:** pega a cor de qualquer ponto da janela do app, com a cor sob o ponteiro num disco ao lado.

### Changed
- Num campo que mostra uma variável, o seletor muda a variável, como já fazia o valor digitado, e avisa "Changes color-bg".

### Fixed
- O painel do degradê volta a mostrar o que está no arquivo depois de um Ctrl+Z.

## 0.125.0 · 2026-12-16

### Added
- **Ferramenta Text como no Figma:** com o Text da dock (ou a tecla T), um clique na página abre uma caixa de texto já com o cursor piscando, que cresce com o que você digita; arrastar abre uma caixa da largura do arrasto, que fica fixa. Enter, Esc ou um clique fora gravam o texto (um passo de Ctrl+Z) e a ferramenta volta ao Select; uma caixa que ficou vazia some sem gravar nada. A caixa entra onde um Frame entraria: dentro do que está sob o ponteiro, se ele aceita filhos, ou logo depois dele. No canvas de desenho, só dentro de um frame (fora deles, o aviso "Text goes in a frame").
- **Duplo clique num texto edita o texto:** o cursor vai para onde você clicou; Enter, Esc ou um clique fora gravam só o texto, o resto do arquivo fica igual. Apagar o texto inteiro apaga a camada, como o Delete (fora da fonte, esconde naquela largura). Texto com negrito ou link no meio não abre para edição.

### Changed
- O Text da dock deixou de inserir um "Texto" pronto na seleção; virou uma ferramenta, como Select e Hand.

## 0.124.0 · 2026-12-16

### Added
- **Seleção por arrasto (marquee),** como no Figma: arrastar no vazio desenha um retângulo azul e seleciona, enquanto você arrasta, o que ele cruza. O vazio é o fundo da página, o espaço vazio do pai do elemento selecionado (com um card selecionado, o vão ou o padding da seção dos cards seleciona entre os cards) e, no canvas de desenho, o mundo fora dos frames (seleciona frames) ou um frame não selecionado que tem algo dentro (seleciona entre os filhos dele; para mover um frame não selecionado, arraste pelo nome ou clique antes). Shift + arrasto soma à seleção; Esc no meio desiste; um clique sem arrasto seleciona como antes.
- **Margem automática à vista:** um `margin-*: auto` aparece no canvas com marca própria, uma linha tracejada petróleo com a etiqueta "auto", no elemento selecionado e, num pai flex ou grid, nos filhos. No painel do pai, a seção Layout ganha uma linha **Auto margin** com o filho que empurra e de que lado.

### Fixed
- O tick de gap de um flex ou grid fica no gap de verdade (entre as margens dos filhos), não no meio do espaço que uma margem automática abriu.

## 0.123.0 · 2026-12-16

### Added
- **Alt + arrastar deixa uma cópia** onde o elemento estava, e ele vai para onde você soltou, selecionado (como no Figma). Vale com Alt no clique sobre o elemento já selecionado ou com Alt apertado no meio do arrasto; num elemento absoluto também. Alt no resto da página continua movendo o quadro inteiro. Um Ctrl+Z.
- **Ctrl+D duplica o elemento selecionado** logo depois dele, a cópia selecionada; com vários, cada um. Num quadro que não é a fonte, a cópia aparece só naquela largura, como as formas da dock. Com um frame do canvas de desenho selecionado, segue duplicando o frame.
- **Ctrl+Alt+G põe um Frame em volta da seleção** (irmãos, no lugar do primeiro), selecionado; **Ctrl+Backspace tira um frame e deixa os filhos no lugar dele**, selecionados (o estilo próprio do frame vai junto, e o aviso diz). No canvas de desenho, os dois também valem para os frames: um frame novo em volta, do tamanho deles, ou os frames de dentro de volta ao canvas onde estavam. Só no quadro da fonte; nos outros, o aviso diz onde fazer. Um Ctrl+Z cada.

## 0.122.0 · 2026-12-16

### Added
- **Ferramenta Image na dock,** no menu das formas (ao lado de Rectangle e Ellipse, como o Image/video do Figma): escolha uma ou mais imagens no diálogo e cada uma entra na seleção como Image, no tamanho dela até a largura do quadro, copiada para `img/`.
- **`+` no cabeçalho das Layers:** cria um Frame da largura do elemento selecionado (`width: 100%`, 160 px de altura, sem fundo), dentro dele.
- **Duplo clique no resto da linha de uma camada** (ícone do tipo, espaço vazio) enquadra a camada no canvas: centrada na área livre entre os painéis e com zoom para preencher, até 400%.

### Changed
- **Ctrl+V cola a imagem logo depois da camada selecionada, como irmã** (como no Figma); antes entrava dentro dela. Num frame do canvas de desenho, continua entrando dentro do frame. Várias imagens coladas de uma vez ficam na ordem em que vieram.
- **Duplo clique renomeia só no nome da camada;** no resto da linha, enquadra.
- **Ímã mais fraco:** puxa a 2 px de tela de uma linha, antes 4 px (alças de tamanho, mover um elemento absoluto, frame pelo nome no canvas de desenho, placa de página). Ctrl segue desligando.

## 0.121.0 · 2026-12-16

### Changed
- **O painel grava px no lugar de rem:** W, H e Gap com número digitado, Fixed width/height, Add min/max, as alças de tamanho, de padding e de gap, o arrasto no rótulo de um campo, as setas num elemento absoluto, o Fluid de um Estilo, as formas da dock (Frame 160 × 160 px, Rectangle e Ellipse 100 × 100 px), a imagem colada, o principal novo e a variação. Os números saem inteiros (o tamanho que o painel mostra); fração só quando você digita ou quando o ímã encosta numa borda que já é fracionária.
- **Alças, setas e arrasto no rótulo andam 1 px; com Shift, 10 px** (antes 4 px, e Shift 16 px).
- **Uma pasta em rem abre e edita como antes,** sem migração: o valor que você não toca fica como está, e o que o app escreve sai em px (numa alça de padding, as duas palavras saem em px).
- **Organize e Mixed contam `1rem` e `16px` como o mesmo valor:** um padding de 16px é ligado a um token de `1rem`, e dois elementos com `1rem` e `16px` não mostram Mixed. O Organize mostra o valor em px.
- **Effects:** sombra nova `0 4px 16px`, sombra interna `inset 0 2px 4px`, Layer blur `4px`, Background blur `8px`.

## 0.120.1 · 2026-12-16

### Fixed
- **Convert this folder e Convert to a copy numa pasta com canvas de desenho:** o canvas de desenho agora é convertido junto com as páginas, com cada elemento levando o próprio estilo, e cada frame dele entra na comparação em pixels da cópia. Antes ele era copiado como estava, enquanto o Convert esvaziava as folhas: na cópia, os frames perdiam o estilo das classes (o lint acusava cada classe como desconhecida).
- **Um elemento que já tem nome de camada não ganha um segundo `data-name` no Convert** (o nome da classe era posto ao lado do nome que ele já tinha, como o de um frame).

## 0.120.0 · 2026-12-16

### Changed
- **Frame novo no canvas de desenho nasce branco,** como o do Figma (`background-color: #ffffff` no `<style>` dele); o Fill do painel troca por um token.
- **Com um frame selecionado, a etiqueta azul (`div.page · 1440 × 900`) fica dentro dele,** no canto de cima: o nome do frame acima continua à vista.
- **O painel de um elemento do canvas de desenho não mostra mais Desktop** ao lado do nome: o desenho não tem aparelho nem breakpoint.
- **Campo com dica no painel** (W e H com Fixed, Auto…): o número fica sempre inteiro e a dica é que cede, cortada no fim (`1024px Fi…`); antes o número era cortado (`1024¦ Fixed`).
- **O nome de um frame estreito no canvas de desenho fica inteiro** (`Home 390`, `Contato 390`), até uns 11 caracteres; só nomes mais longos que isso ainda cortam com reticências.

### Fixed
- **Ctrl+D duplica o primeiro frame de um canvas de desenho.** O primeiro frame do arquivo (o primeiro que se desenha num canvas novo) era ignorado; os outros duplicavam. Com um elemento de dentro do frame selecionado, Ctrl+D agora avisa "press Esc to select the frame" em vez de não fazer nada.
- **Arrastar um frame pelo nome não deixa mais rastro:** o nome e o contorno azul acompanham o frame (antes ficavam no lugar antigo, com o frame vazio por dentro), o frame passa por cima dos outros enquanto vai, e ao soltar o canvas de desenho não pisca mais em branco (por um instante ele mostrava o documento vazio que o iframe novo carrega antes da página).

## 0.119.2 · 2026-12-16

### Fixed
- **Um elemento inserido enquanto a página recarrega não some mais do quadro.** Se a página mudava no disco (a IA, outro programa) e logo depois um Rectangle, Text ou Frame entrava pela dock, o quadro podia terminar mostrando a versão de antes, sem o elemento novo e com a seleção vazia, até a próxima mudança.

## 0.119.1 · 2026-12-16

### Fixed
- **Arrastar numa página que rola dentro do quadro** (um celular com a página mais alta que a tela) não faz mais a página rolar sozinha a cada troca de lugar: o elemento ficava fugindo do ponteiro e o arrasto terminava recusado, sem gravar.
- **Numa grade de uma coluna,** soltar na metade de baixo de um item põe depois dele, como numa coluna; antes decidia pela metade da largura.

## 0.119.0 · 2026-12-16

### Changed
- **Um detalhe de formato não tranca mais a pasta.** Só trava o que o app estragaria ao gravar: uma folha que não abre, falta ou está fora do `@layer` tranca a pasta inteira (como antes, com a barra View only); um `<style>` de elemento fora da forma, um `style=""` ilegível ou os dois juntos trancam só aquela página. O resto (classe que nenhuma folha define, `<script>`, texto solto, `!important`, a cascata antiga `max-width`…) vira aviso: a pasta edita.
- **Aviso ao lado do nome da pasta,** na barra do topo: "14 warnings" em ocre quando só há avisos, ou "index.html · view only" quando uma página ficou trancada; o painel de estilo fica inerte com um elemento dessa página selecionado, e o que gravaria nela responde "view only: index.html is not in the format".
- **Componente com breakpoint no canvas de desenho:** a top-bar (ou qualquer parte com `@media` no `<style>`) entra num desenho e o `check` só avisa (`design-media`); gravar nesse elemento recusa com uma mensagem que diz o que fazer, sem mexer no arquivo, e o resto do frame edita.
- **MCP:** `project_info` e `check` dizem `format: clean`, `N blocking (…)` e `N warnings (the app still edits)`, com os que trancam primeiro e marcados `(blocks)`.
- **Convert:** a cópia convertida e o Convert this folder contam só os problemas que trancam.

## 0.118.0 · 2026-12-16

### Added
- **AppImage** (`npm run dist`, electron-builder 26): `ydem-linux.AppImage`, ~123 MiB, abre nativo no Wayland; nas distros que restringem user namespaces o próprio AppImage abre com `--no-sandbox`.
- **O MCP pelo app empacotado:** `ydem-linux.AppImage --mcp [pasta]` é o servidor stdio (o mesmo do repo), e com o app fechado ele sobe o próprio AppImage em segundo plano. O registro do MCP pode apontar para o AppImage em vez do repo.
- **Atualização no lugar:** o AppImage procura versão nova no GitHub Releases ao abrir; pergunta antes de baixar e antes de reiniciar, troca o próprio arquivo e reabre com as pastas que estavam abertas. Desliga com `{"updates": false}` no `settings.json` da pasta de dados do app (a tela de configurações vem depois).
- **Várias pastas na linha de comando** abrem uma janela cada.

### Fixed
- **Nenhuma conexão ao abrir:** o corretor ortográfico do Chromium baixava o dicionário do Google na primeira janela; agora fica desligado.

## 0.117.0 · 2026-12-16

### Changed
- **Os painéis flutuam sobre o canvas.** Abrir, recolher ou alargar um painel não move mais o desenho nem muda o tamanho do canvas (era a causa do "painel preto" quando um painel fechava); o F, a primeira abertura e o − e + do zoom usam a área que fica à vista, e o dock e o zoom acompanham os painéis abertos. A janela de variáveis passa por cima dos painéis, e maximizada ocupa o canvas inteiro.
- **Seção Canvas** (era Canvases) com a altura do que tem: com três canvases ela fica do tamanho das três linhas; arrastar a linha de baixo só define até onde ela pode crescer.
- **Duplo clique na miniatura da aba Components leva ao componente;** um clique só marca a miniatura, sem sair da tela (Enter pelo teclado continua levando).
- **Radius por canto na ordem em que se vê:** em cima ↖ ↗, embaixo ↙ ↘.
- **Menu do breakpoint:** o toggle `≤ Max width` / `≥ Min width` aparece com qualquer número de larguras (com duas ou mais, troca o sentido da página na hora, com o menu aberto) e o campo de largura fica sempre à vista, no lugar do "Other width…".

## 0.116.8 · 2026-12-15

### Interno
- **Bateria do smoke em 4 min em vez de 25:** `npm run battery -- --out <dir>` faz um `vite build` e divide as flags em processos paralelos (a `site-formato` em 4, pelo tempo de cada módulo; um por fixture; o cliente MCP junto; o `--fps` sozinho no fim), com resumo em `<dir>/summary.txt`. `--quick` roda só o caminho crítico (7 flags e o MCP) em 1 min.
- **O smoke não para na primeira falha de um módulo:** imprime `ok` ou `FAIL` com o tempo de cada um e sai com 1 no fim se algum falhou.
- **Três smokes sem corrida de tempo:** o `--export` esperava o botão + de Export da seleção anterior, ainda na tela, e o clique caía no painel vazio entre as duas seções (falhava 1 em 2 depois do `--components`); o `--image` lia a seleção do retângulo uma vez só, logo depois da gravação; o `--frames` lia o contorno durante o arrasto 80 ms depois do último movimento. Os dois últimos só falhavam com a máquina carregada, como na bateria paralela; agora esperam o que leem.

## 0.116.7 · 2026-12-15

### Interno
- **O código na forma da arquitetura modular (P0, 0.114.2 a 0.116.7), sem mudança na tela.** O núcleo em módulos com contrato e em camadas sem ciclo, o disco por uma porta só, o host fino, o editor em `shell/`, `features/` e `ui/` com o CSS em folhas por função e as cores em papéis sobre um tema, e nenhum arquivo acima de 800 linhas; cada passo provado em pixel contra a versão de antes (0.114.1 e, depois do canvas livre, 0.116.1, também no estilo computado).

## 0.116.0 · 2026-12-10

### Added
- **Frame desenha frame no canvas de desenho.** A ferramenta Frame (A) arma o cursor em cruz: arrastar no vazio cria uma tela do tamanho arrastado, um clique solto cria uma de 1440 × 900, chamada "Frame 1", "Frame 2"…, já selecionada; clicar ou arrastar dentro de um frame põe um Frame (div) no elemento clicado. A Page sai da dock no desenho; Esc desarma.
- **Mover e duplicar frame:** arrastar pelo nome (ou pelo frame já selecionado) leva o frame inteiro, grudando nos lados e no meio dos outros frames, com a guia na tela (Ctrl solta o ímã); Alt + arrastar leva uma cópia; Ctrl+D duplica à direita; o botão direito no nome abre Duplicate e Delete. Cada gesto é um Ctrl+Z.
- **Tamanho do frame pelas alças e pelo painel:** as alças e os campos Width e Height gravam em px no frame; duplo clique na alça de baixo (ou Hug na Height) deixa o frame em Fit content, e uma altura de novo o volta a Fixed.

### Changed
- **Clique noutro frame com um frame selecionado** entra direto no elemento clicado, como com nada selecionado; antes selecionava o outro frame inteiro.

## 0.115.0 · 2026-12-10

### Added
- **Canvas livre: um HTML por canvas, frames de qualquer tamanho, sem breakpoint.** O `+` de Canvases cria um canvas de desenho (`.ydem/design/<nome>.html`); ele aparece na lista com o ícone `#` e o número de frames, e abre como um mundo só: cada frame onde o arquivo o põe, com o nome acima do canto esquerdo, sem placa nem barra de breakpoint, o canvas visível entre os frames.
- **Seleção no desenho:** o clique entra direto num filho do frame, como no Figma; o nome do frame seleciona o frame e o duplo clique nele o renomeia; fora dos frames não seleciona nada; Esc sobe até o frame e depois solta.
- **Layers do desenho:** os frames no topo, com os filhos, sem linha de página nem de breakpoint; renomear, ocultar e arrastar como antes.
- **Painel no desenho:** o valor que você põe é o valor (o `:scope` do elemento), sem faixa, sem Primary, sem Apply to…
- **MCP `show` com `frame`:** mostra um canvas de desenho inteiro ou um frame pelo nome, trocando de canvas se preciso.

### Changed
- **Canvas de breakpoint novo** nasce pelo menu da página (Move/Copy to canvas › New canvas…); o `+` cria o de desenho.

### Fixed
- **Troca de canvas:** o primeiro enquadramento esperava o canvas novo ser lido; antes podia enquadrar os quadros do anterior por um instante.

## 0.114.10 · 2026-12-10

### Added
- **MCP no canvas de desenho:** `project_info` lista os canvases de `.ydem/design/` com os frames (nome e tamanho); `screenshot`, `tree`, `rules` e `check` aceitam `frame` (o nome) e mostram o frame sozinho, no tamanho dele; o `check` avisa as unidades de viewport (`vw`, `vh`) que num frame valem o canvas, e o `check` sem página passa por todo frame. As instruções dizem para desenhar telas num canvas de desenho, um frame por tela, e deixar breakpoint para quando for pedido.

### Fixed
- **Desfazer num canvas de desenho que já existia ao abrir a pasta:** a primeira edição do app nele era desfeita apagando o arquivo; agora volta ao texto de antes.
- **`rules` do MCP numa página de grupo de componentes:** o `<style>` do elemento saía sem o nome do arquivo (`:12`); agora `own :scope · .ydem/components/<grupo>.html:12`.

## 0.114.9 · 2026-12-10

### Changed
- **Fluid de um Estilo:** grava `cqw` no lugar de `vw` (`clamp(1rem, 0.8333rem + 0.7407cqw, 1.5rem)`); no site dá o mesmo tamanho, e num frame do canvas de desenho vale a largura do frame. Um Fluid antigo, em `vw`, continua sendo lido como Fluid.

## 0.114.1 · 2026-12-08

### Fixed
- **Height em mais de um canvas:** pôr, copiar ou mover uma página com Height Fixed para outro canvas, ou adicionar lá uma largura que é Fixed noutro, recusava a edição (`page-height`) ou perdia a altura; agora a seção nova leva a altura da página.
- **Campo Height:** um número digitado com o menu aberto vale como número (antes o Enter escolhia a linha do menu que o continha); valor fora de 100 a 16000 é recusado com aviso e o campo volta ao que era.

## 0.114.0 · 2026-12-08

### Added
- **Height na seção Page, por breakpoint:** Auto (a altura do conteúdo, como antes) ou Fixed (a altura da janela que a largura representa, padrão 900; `100vh` vale nela e o quadro corta ali). O campo é o do W/H: o número em cinza no Auto, o menu escuro com Fixed height e Auto. A seção Page mostra a largura do quadro selecionado por último. Grava `data-height="1440 900, 360 760"` na seção do canvas, em todo canvas que tem a página; remover ou arrastar a largura leva a altura junto; o Duplicate page copia.
- **MCP:** `breakpoint` com `op: "height"` (número = Fixed, `null` = Auto); `screenshot`, `tree`, `check` e `compare` renderizam na altura Fixed, e a captura diz "Height Fixed: a N px window".

### Changed
- **Quadro sem barra de rolagem:** a página que rola por dentro não mostra mais a barra, e a largura útil volta a ser a do quadro (antes 15 px a menos), igual ao render do MCP.

## 0.113.1 · 2026-12-08

### Fixed
- **Painel vazio num componente com duas variações de mesmo nome:** selecionar o principal de um componente que tem dois principais da mesma variação (um estado, como `.is-on`, desenhado como outro principal) deixava o painel direito em branco; agora o painel aparece.

### Added
- **`check` avisa `duplicate-variant`:** dois principais da mesma variação no grupo; as instâncias seguem o último. Um estado se vê pelo State, outro visual é uma variação nova.

## 0.113.0 · 2026-12-08

### Changed
- **W, H e Gap como no Figma:** o valor aparece como texto mesmo quando é o calculado (em cinza), então dá para selecionar; o primeiro clique seleciona tudo, o segundo põe o cursor. Um número sem unidade é px e grava em rem (`900` → `56.25rem`). Arrastar o `W`/`H` parte do tamanho calculado e mostra os px ao vivo. A seta troca de lugar com o modo (Fill, Hug, Fixed) ao passar o mouse.
- **Menu escuro da seta:** Fixed width (N), Hug contents e Fill container, com ícone e o modo atual marcado; uma linha; Add min width… e Add max width…; depois as variáveis. No H os ícones giram; no Gap, Auto, Around e Evenly.
- **Fit virou Hug** no modo do W/H.

## 0.112.2 · 2026-12-08

### Fixed
- **Pad de alinhamento do Layout:** as três barras têm a mesma altura (na coluna, a mesma largura).

## 0.112.1 · 2026-12-08

### Fixed
- **Painel direito fechado sem seleção:** o canvas ocupa o lugar dele, em vez de deixar uma faixa preta; o botão de reabrir só aparece quando há algo para mostrar.

## 0.112.0 · 2026-12-08

### Added
- **Seção Page:** um clique no nome da página no topo da placa (ou na linha dela em Layers) seleciona a página, com a placa em azul. O painel direito mostra Title, Language e Background da página e a lista de breakpoints: a estrela marca a Primary e torna outra a Primary, o `−` tira o breakpoint, o `+` abre o mesmo Add breakpoint do menu do quadro.
- **Duplicate page:** no botão direito do nome da página (na placa e em Layers). A cópia é `<nome>-copy.html` (depois `-copy-2`), igual à original com " copy" no título, ao lado dela no mesmo canvas, com os mesmos breakpoints. Ctrl+Z apaga a cópia.
- **MCP:** o comando `page` duplica uma página com `duplicate`.

### Changed
- **Painel direito fecha sozinho sem seleção** (como no pen.dev) e volta ao selecionar; recolhido à mão, só volta pelo botão. As variáveis ficam só na aba Assets.

## 0.111.0 · 2026-12-08

### Added
- **Seção Image (numa imagem, no lugar da Typography):** Source (a lista de imagens do projeto, com Import…), Fit (Cover, Contain, Stretch, None), Focus (Center, os lados e os cantos) e Alt, que sai da Accessibility.
- **Seção Form field (campo, área de texto, lista):** Type (Text, Email, Number, Phone, URL, Password, Search, Date, Time, Checkbox, Radio), Placeholder, Name e Required.
- **Fill em camadas:** cada imagem ou degradê numa linha, de cima para baixo, com a cor embaixo; o `+` da seção aberta põe uma camada em cima, um clique na linha escolhe a que os controles editam, o `−` da linha tira só ela.
- **Effects por linha:** o `+` abre uma lista embaixo dele, com Drop shadow, Inner shadow, Layer blur e Background blur; cada efeito numa linha, com o seu `−`. Um `filter` que não é só blur continua no Other.

### Changed
- **Fill sem o botão Solid:** a cor fica sempre na linha de baixo; Linear e Image trocam a camada escolhida.
- **Nome de imagem comprido** termina em `…` no seletor, em vez de quebrar a linha.

## 0.110.0 · 2026-12-08

### Changed
- **Painel direito no padrão do desenho:** Selection (ícone do tipo, nome, breakpoint), Position (X, Y, rotação, Z), Layout (Block, Stack para a direita ou para baixo, Grid, e Wrap), Appearance (olho para ocultar, opacidade, raio por canto), Typography, Fill, Border (sempre aberto), Effects, Other e Accessibility. Cada linha com o rótulo, os campos e o botão da linha ao passar o mouse; o que não está declarado aparece em cinza (o valor que o Chrome calculou).
- **W e H com Fill, Fit e Fixed:** Fill grava `100%`, Fit tira a declaração, Fixed grava o tamanho atual em rem. Min e Max na mesma lista.
- **Padding e raio por lado:** o botão da linha abre os quatro lados; Clip content liga e desliga o `overflow: hidden`.
- **Typography fechada num contêiner** (o texto dentro herda dela) e aberta num texto ou quando o elemento declara uma propriedade de texto.
- **Sem campo de margin:** espaço por gap e padding, centrar pelo alinhamento do pai. A margin que já existe aparece no Other.
- **Linhas de nível das camadas mais claras.**

### Added
- **Other:** as declarações do `<style>` do elemento que não têm campo, com nome e valor como texto; a linha fica riscada quando o Chrome não aceita. O `+` abre uma linha nova já em edição; o `−` tira a declaração.
- **Accessibility (recolhida):** Tag numa lista pelo tipo (Frame: div, section, header, footer, nav, main, article, aside, figure; Text: p, span, blockquote, figcaption, label; os títulos ficam na Typography), Name (`aria-label`, vazio mostra None) e Alt (só numa imagem).
- **MCP:** as instructions dizem para usar gap e padding e nunca margin.

## 0.109.0 · 2026-12-04

### Changed
- **Aba Layers no desenho:** cada página numa caixa cinza, com seta para dobrar e o nome em negrito; os breakpoints como linhas de camada (ícone do aparelho, nome e a largura no fim, `≤ 768`). A linha Body saiu: o breakpoint é ela, e clicar nele seleciona a página inteira naquela largura.
- **Só a seleção fica marcada, sempre em azul:** sai o preto do quadro e da página abertos. O canvas aberto na lista Canvases continua em cinza.
## 0.108.0 · 2026-12-04

### Changed
- **Camadas com nome, sem tag nem classe:** a árvore mostra o nome da camada (`data-name`) com o ícone do tipo (Stack, Grid, Frame, Text, Image, Link, Input). Sem nome, aparece em cinza o começo do texto (num texto) ou o tipo; instância e grupo de variações em magenta com o nome do componente; uma parte, o nome dela. O olho no fim da linha (ao passar o mouse) oculta ou mostra a camada naquela largura. Linhas no desenho `layer-row`: mais altas, guias coloridas por nível, seleção em azul.
- **O que nasce no app vem com nome e número:** Frame 3, Rectangle 1, Text 12, Image 5 (dock e Ctrl+V), um a mais que o maior daquele tipo na página.
- **Camada antiga ganha nome no primeiro toque:** a primeira edição pelo painel numa camada sem nome grava também o nome pelo tipo (Text 1), no mesmo Ctrl+Z.

### Added
- **Renomear camada:** duplo clique na linha ou Enter na linha com foco; Enter grava, Esc ou nome vazio desistem. Só o `data-name` muda no arquivo.
- **MCP:** comando `rename` (o mesmo do duplo clique); o `check` avisa as camadas sem nome (`layers: N layers with no name`, sem tirar a pasta do formato, também nas páginas de grupo do canvas Components); `tree` e `selection` mostram o nome.
- **Organize e Export** não tiram nome de classe de um nome que o app deu pelo tipo (Text 12, Frame 3); um nome dado (Painel) segue virando a classe.

## 0.107.1 · 2026-12-03

### Fixed
- **Aba Assets abre sem travar:** o Organize lia a página inteira de novo para cada elemento; numa pasta como a `design/ydem-ui` (44 páginas) isso parava o app por mais de 3 s ao entrar na aba (e antes, na Styles). Agora lê cada página uma vez: ~0,1 s, com as mesmas propostas.

## 0.107.0 · 2026-12-03

### Changed
- **Painel esquerdo com Layers · Components · Assets:** Canvases fica sempre em cima e a aba troca só a parte de baixo. As abas têm ícone e nome, todas da mesma largura; no painel estreito (abaixo de ~24rem, e no padrão de 16rem) ficam só os ícones, com o nome ao passar o mouse.
- **Aba Assets (antes Styles):** busca no topo, Variables (cada coleção numa caixa que dobra, o modo no cabeçalho, o botão da tabela), Styles (um grupo dobrável por seção) e Organize fechado no fim.
- **Aba Components:** busca, grupos dobráveis em grade de miniaturas. Clicar numa miniatura leva ao componente; ao passar o mouse, `+` insere uma instância e `⋯` abre o menu. A do componente selecionado fica azul.
- **Botões da janela como no jott:** minimizar, maximizar e fechar sempre à vista, 24 px, com fundo ao passar e o fechar em vermelho; o lado e a ordem vêm do sistema (`button-layout`).
- **Barra de rolagem fina** em todo o editor: só o polegar, sem trilho; no painel esquerdo ela fica no respiro da direita e as linhas não perdem largura.

### Added
- **Janela de variáveis que se move, redimensiona e maximiza:** arrastar pelo cabeçalho, redimensionar pelas bordas e cantos, maximizar sobre o canvas pelo botão ou com duplo clique no cabeçalho. Posição, tamanho e o estado maximizado ficam guardados para a próxima vez.

## 0.106.0 · 2026-12-02

### Added
- **Convert this folder:** no diálogo do Convert, a própria pasta passa para o formato, sem cópia para procurar. Pede confirmação; converte e compara antes de tocar em qualquer arquivo, e só troca se a conversão sai limpa. O original inteiro fica em `.ydem/original/` (o Export não o leva). Pasta sem permissão de escrita é recusada sem mudar nada.

### Changed
- **Convert e Export mostram quanto falta:** o botão diz a etapa e a conta (`Converting 12 of 44`, depois `Comparing 30 of 43`), em vez de um "Converting…" parado por um minuto numa pasta grande.

## 0.105.0 · 2026-12-01

### Changed
- **Contêiner num modo com o texto do modo:** cada regra de coleção do `tokens.css` declara `color: var(--color-text)` (a 1ª linha), e o texto que só herda passa a seguir o modo do contêiner, como no Figma. O fundo continua no Fill do contêiner. O formato aceita só esse `color`, e só como `var()`; o modo novo (`+`, Duplicate), o Rename do padrão sem nome e o Make default copiam a linha do padrão. Pastas de antes seguem no formato; para o texto seguir o modo, a linha vai à mão em cada regra.

## 0.104.1 · 2026-12-01

### Fixed
- **Organize liga ao token que já existe:** com duas variáveis do mesmo valor, cada lugar vai para a que cabe na propriedade (o `0.5rem` de um padding vira `var(--gap)` mesmo com `--radius-tag: 0.5rem` antes no `tokens.css`), em vez de propor uma variável nova.
- **Organize numera os tokens novos por tamanho:** `space-1` é o menor espaço, `text-1` o menor texto; a lista continua com os mais usados primeiro.
- O smoke `--organize` escrevia o `@media` de antes do breakpoint isolado e a pasta saía do formato.

## 0.104.0 · 2026-12-01

### Added
- **MCP vê o canvas Components:** o `project_info` lista os grupos (a página de cada um, as larguras e os componentes); o `screenshot` aceita a página de um grupo (`.ydem/components/<grupo>.html`) e o `check` sem página confere também essas páginas.
- **O que mudou desde o último `check`:** o `screenshot` termina com uma linha dos problemas que apareceram (+) ou sumiram (−) naquela página e largura desde o último `check` ali, os do formato incluídos.

### Changed
- **Instruções do MCP:** a IA trabalha como o app: estrutura por comando, conteúdo por arquivo; uma placa por página, um quadro por breakpoint; breakpoint só onde o layout muda; layout por largura nunca é variação; toda camada com nome. A fonte, o sentido e as larguras de uma placa vêm do comando `breakpoint`.

## 0.103.0 · 2026-11-27

### Added
- **Página como fundo:** cada página do canvas é um fundo com os quadros dos breakpoints dentro. Arraste um quadro pela barra (ou pela página, segurando Alt) e ele fica onde você soltou; o fundo cresce para caber e não encolhe sozinho. As bordas direita e de baixo do fundo, e o canto entre elas, se arrastam; o fundo para nos quadros. **Tidy up**, no botão direito da cabeça da página, volta os quadros para a fileira e o fundo ao tamanho deles. Cada gesto é um Ctrl+Z.
- **No arquivo do canvas:** `data-at="768 1540 200, 360 2400 0"` (largura, x, y a partir do `data-x`/`data-y` da página) e `data-size="4000 1400"` (o fundo). Sem os dois, a fileira de sempre; a IA só os grava a pedido.

## 0.102.2 · 2026-11-27

### Fixed
- **Breakpoints somados:** arrastar a borda de um quadro somado, ou soltar um elemento arrastado, mantém os quadros escolhidos; o Tag volta a funcionar com um elemento só somado em outro breakpoint; a `selection` do MCP responde pelo quadro clicado por último, não por um somado.

## 0.102.1 · 2026-11-27

### Changed
- **Breakpoints escolhidos ficam escolhidos:** com dois ou mais quadros somados, um clique em outro elemento dentro de qualquer um deles (no canvas ou nas Layers) seleciona esse elemento em todos. Para sair, clique fora das páginas; um clique num quadro que não está no conjunto seleciona só ali.

## 0.102.0 · 2026-11-27

### Added
- **Variant avisa:** abaixo do seletor Variant de uma instância, a linha "Applies at every breakpoint": a variação vale em todas as larguras, não só no quadro em que se escolhe.

### Fixed
- **Mixed entre breakpoints só onde o valor difere:** Width, Height e Padding não aparecem mais como Mixed só porque o valor calculado muda com a largura do quadro.

## 0.101.0 · 2026-11-27

### Added
- **Editar em vários breakpoints:** com um elemento selecionado, Shift+clique na barra de outro quadro da mesma página soma aquele breakpoint: as barras escolhidas ficam pretas e o elemento aparece marcado em cada quadro. O que se digita no painel grava em todos numa gravação só, um Ctrl+Z, cada um no `@media` dele. Shift+clique de novo tira o breakpoint.
- **Mixed entre breakpoints:** o campo cujo valor difere entre os quadros escolhidos fica vazio com "Mixed"; o hover lista o valor de cada um (`≤ 768 · 2rem`).

### Changed
- **Apply to…** no lugar de Apply to all, no chip dos valores de uma largura: abre a lista dos outros breakpoints da página e **All**. Um breakpoint recebe os valores desta largura; All os leva para a fonte e tira os dos outros, como o Apply to all fazia.

## 0.100.3 · 2026-11-27

### Fixed
- **Sem tela branca ao soltar a borda:** o quadro continua o mesmo quando só a largura muda. A página regravada carrega por trás e troca quando está pronta, como em qualquer edição; antes, um quadro novo nascia em branco por até meio segundo.

## 0.100.2 · 2026-11-27

### Changed
- **Borda do quadro à vista:** com o ponteiro sobre ela, ou durante o arrasto, a borda direita ganha uma linha na cor de destaque, como no Figma. A área de pegar tem 0,5 rem centrada na linha quando o quadro está selecionado ou não tem nada selecionado; com um elemento selecionado nele, fica do lado de fora, para não roubar a alça do elemento.

## 0.100.1 · 2026-11-27

### Fixed
- **Quadro selecionado (clique na barra):** a borda direita passa a ser a do breakpoint. Antes, a alça de largura do `<body>` ficava por cima dela, e arrastar mudava a largura do `body` em vez do breakpoint, parando no mínimo dele. O `<body>` selecionado não tem mais alças laterais.
- **Arrasto da borda mais leve:** o quadro não remede a altura enquanto a borda está segura, as faixas da prévia são reescritas uma vez por arrasto e o movimento é desenhado uma vez por quadro de tela.

## 0.100.0 · 2026-11-27

### Added
- **Arrastar a borda do quadro muda o valor do breakpoint** (`1080` vira `1024`): cursor de redimensionar na borda direita; durante o arrasto só aquele quadro muda de largura, com a página já no tamanho novo e a largura numa etiqueta junto do ponteiro; para um pixel antes do breakpoint vizinho e em 200–3840. Ao soltar, os quadros da página em todos os canvases, o que está à direita na fileira e os `@media` da página acompanham num Ctrl+Z; cada largura guarda os valores dela. A fonte também se arrasta; a seleção fica no quadro. Esc cancela.
- **MCP:** `breakpoint` com `op: "move"` e `to` (o valor novo, entre os vizinhos).

## 0.99.0 · 2026-11-27

### Added
- **Sentido do breakpoint:** a página nasce só com a fonte; o primeiro **Add breakpoint** (ou **Breakpoint +**) pergunta `≤ Max width` ou `≥ Min width`, e cada largura da lista já mostra a faixa que vai cobrir (`≤ 768  0–768`). Os seguintes seguem o sentido da página.
- **Switch to ≥ / Switch to ≤** no botão direito de um quadro ou da placa: troca o sentido da página, regrava os `@media` dela nos dois sentidos e cada quadro fica igual; um Ctrl+Z.
- **MCP:** `breakpoint` com `op: "sense"` e `sense` (`max`/`min`); `add` aceita o `sense` do primeiro breakpoint.

### Changed
- **Rótulo do quadro:** ícone e `≤ 768` (a fonte só a largura) sempre; o nome quando cabe; a faixa (`361–768`, `769+`, `0–360`) só no quadro selecionado, `Primary` na fonte sem breakpoint. A barra nunca alarga o quadro, em qualquer zoom. A estrela da fonte saiu.
- A fonte se chama **Primary** na interface: `Make primary`, `The primary`. A lista de camadas mostra o breakpoint como a barra (`Desktop  1440`, `Tablet  ≤ 768`).

## 0.98.0 · 2026-11-26

### Added
- **MCP: três comandos de estrutura.** `breakpoint` (`add`, `remove`, `source`), `component` (Create component, pelo seletor ou pelo caminho do elemento) e `page` (uma página nova com o quadro, como a Page da dock). Cada um roda o mesmo código do botão: os `<style>` da página acompanham o breakpoint, o componente vai para o grupo dele no canvas Components. Com a pasta aberta no app, cada comando é um Ctrl+Z; sem janela, grava direto no disco. Pasta fora do formato recusa (`view only`).
- `remove` tira o breakpoint de todos os canvases que mostram a página, num passo só.

## 0.97.0 · 2026-11-26

### Changed
- **Breakpoint isolado:** cada breakpoint herda só da fonte. Mudar um valor no `≤ 1080` não toca mais no `≤ 720`; no disco, cada breakpoint é um `@media` de intervalo (`(720px < width <= 1080px)`, `(width <= 720px)`) que nunca cruza outro, e o quadro ganha `data-range="max|min"` ao lado de `data-source`. Lista, fonte e sentido são da página: a união dos quadros dela em todos os canvases.
- **Add breakpoint** nasce com as regras da faixa onde entra (nada muda na tela); **Remove breakpoint** tira só os valores dele; **Make source** troca a base e guarda o que cada largura mostrava. Pôr ou tirar uma página de um canvas com outras larguras faz o mesmo. Cada um é um Ctrl+Z.
- **Delete** num breakpoint oculta o elemento só nele; inserir só numa largura grava só a faixa dela.
- O Device dos componentes (`components.css`) e os tokens por largura (`tokens.css`) usam as mesmas faixas; componentes com a mesma faixa dividem o `@media`.
- **Convert to a copy** e **Export** escrevem as faixas.
- Uma pasta na forma antiga (`max-width`/`min-width`) abre em View only (`width-cascade`); `node test/isolate.js <pasta> --out <cópia>` a migra para uma cópia igual em pixels.
- **MCP:** as instruções descrevem a forma isolada.

## 0.96.3 · 2026-11-26

### Added
- Modelo do breakpoint isolado (`src/core/width-value.js`, ainda sem uso no app): cada breakpoint vira um `@media` de intervalo (`(768px < width <= 1080px)`) que herda só da fonte. Junto, `node test/isolate.js <pasta> --out <cópia>`, que migra uma pasta da cascata para o isolado numa cópia e dá o canvas de prova para o `same.cjs`.

## 0.96.2 · 2026-11-26

### Fixed
- **Reset** de uma instância devolve o `<style>` do principal às partes e às instâncias dentro dela: os ícones não viram mais quadrados nem o botão perde o tamanho. O fechamento de uma instância aninhada sai na indentação certa.
- **Duplo clique** entra na camada que ocupa a mesma área do pai (o `icon-btn` dentro do `top-bar__more`); cada clique a mais da série desce um elemento, e um clique nela a mantém. Antes só o Ctrl+clique chegava nela.
- **`check`** acusa o mesmo seletor duas vezes no `components.css` (no mesmo `@media`): o app lia só a última regra (`component-repeat`).

## 0.96.1 · 2026-11-26

### Changed
- Código aberto sob a GPL-3.0 ou posterior (`LICENSE`).

## 0.96.0 · 2026-11-24

### Added
- **Organize:** no topo da aba Styles (ou **Organize…** no menu da pasta), o que foi escrito à mão nos elementos e se repete, em propostas que você aceita uma por uma: **Same as a variable** (um valor igual a uma variável que existe, com um valor só em todos os modos: **Link N**), **New tokens** (cor, espaço, tamanho de texto, raio ou fonte em 3 lugares ou mais), **New Styles** (2 ou mais elementos com os mesmos valores de uma seção) e **New components** (blocos com as mesmas tags e valores; texto, imagem e link podem mudar). Cada item: o valor de hoje, quantos lugares (clique: a lista; clique num lugar: ele selecionado no canvas), o nome proposto (clique para renomear antes do Create), **Link N** ou **Create** e × (pula até o próximo Organize). Cada aceite é um Ctrl+Z e os quadros ficam iguais.
- **MCP:** `styles` com `organize` lista as mesmas propostas com os lugares (`arquivo:linha`), para a IA dar nome e fundir editando os arquivos.

## 0.95.0 · 2026-11-24

### Added
- **Export da pasta:** o nome da pasta na barra de título abre o menu da pasta (**Export…**, **Organize…** ainda desligado, **Show in folder**). Export… grava o site em HTML e CSS comuns numa pasta nova ao lado (`<pasta>-site`, ou onde **Change…** escolher) e confere cada quadro em pixels: "10 of 10 frames match the design". O estilo de cada elemento vira uma classe (o nome da camada), estilos iguais viram uma classe só, em `local.css`; cada largura vira um `@media`; Estilos, componentes e tokens mantêm o nome. A pasta do desenho não muda.
- **Export da seleção:** seção **Export** no fim do Design, como no Figma: `+` adiciona uma linha formato × escala (HTML, PNG, JPG, WebP de 1x a 3x, PDF, SVG só para `<svg>`), um arquivo por linha (`cards-1440@2x.png`). Um elemento exporta só ele; o quadro, a página naquela largura. O PDF guarda o texto como texto.

### Changed
- **Aba Code:** mostra a seleção como fica fora do ydem, HTML em cima e CSS embaixo, com **Copy HTML** e **Copy CSS**; elemento em azul, classe em magenta, uma guia por nível. O `<style>` do arquivo não aparece mais ali. O botão direito numa camada também tem Copy HTML e Copy CSS.

### Fixed
- Convert to a copy: num elemento vazio com `::after` (um botão de checkbox), o `<style>` ficava depois do `<span>` do `::after` e a cópia saía fora do formato (2 problemas na `jott-home`).

## 0.94.0 · 2026-11-24

### Changed
- **MCP no formato:** o `check` começa pelo formato (`format: clean` ou a lista do que foge dele, com arquivo e linha) e, embaixo, o que os componentes não aceitam (`components:`): instância diferente do principal, parte fora do componente, variável do componente fora dele. Esses não tiram a pasta do formato.
- **`styles` no lugar de `classes`:** os Estilos com a seção (Typography, Fill, Border, Effects) e os componentes com principal, partes, variações, estados e instâncias.
- **`rules`** diz de onde vem cada regra: `own` (o elemento), `Style`, `component`, `reset`, `tokens`. **`tokens`** sai por coleção: os modos e o valor de cada variável em cada modo.
- As instruções que a IA recebe dizem onde mora o principal de um componente e o que é da instância.

## 0.93.0 · 2026-11-24

### Added
- **Instância travada**, como no Figma (componente com principal no canvas Components): dentro de uma instância nada entra, sai ou muda de lugar; o app diz "Inside an instance of <componente>". **Delete** numa parte a oculta, também na largura fonte.
- **↺** em todo campo com valor próprio da instância, em qualquer largura: volta ao valor do componente.
- Linha **Component** no painel da instância e das partes: o nome do componente, **Make component variable** (com overrides), **Reset** (tira todos os overrides: texto, estilo, ocultos) e **New variant** (na raiz da instância).
- **Make component variable:** cada valor próprio do elemento vira variável do componente (`--alto-text-font-size`), com o valor do componente como padrão; a instância guarda o seu, e a seção Component de toda instância mostra o campo.
- **Variação no lugar:** New variant na instância abre uma variação nova ali mesmo, com borda tracejada magenta e a página esmaecida; edita-se como no canvas Components. A barra no lugar da dock tem o nome, **Cancel** e **Done**. Done leva o que a instância tem para a variação (a última linha no canvas Components) e deixa a instância nela, sem overrides. Um Ctrl+Z desfaz a variação inteira; Ctrl+Z durante a edição é o Cancel.
- Parte nova num principal chega às instâncias de todas as páginas, com o texto de cada uma, no mesmo Ctrl+Z.

## 0.92.0 · 2026-11-24

### Added
- **Variants:** no canvas Components, o principal selecionado mostra a lista **Variants** no painel. Clique seleciona uma variação, duplo clique renomeia, × apaga uma sem uso, `+` (**New variant**) copia a selecionada. A 1ª vira `default`. O que é igual em todas fica no componente, o que difere fica na variação.
- **Multi-edit** (ícone de pilha no título do painel): seleciona a mesma camada em todas as variações; uma mudança grava em todas de uma vez.
- **Variant** na instância: troca a variação na página (muda só a classe; uma linha).
- Elemento inserido dentro de um principal vira parte do componente; a instância que troca para aquela variação ganha a parte.
- **Device property** nas Variants: `Device: Desktop, Mobile 768`, um valor por largura, como a propriedade de variante do Figma. A placa do grupo ganha um quadro por valor; o que se muda no quadro 768 vale até 768 px, e a instância troca sozinha em cada quadro do site.
- **States** (`+`): Hover, Focus, Pressed ou Disabled para o componente inteiro. Clicar no estado o edita preso no canvas; clicar de novo volta ao Default. No modo Use a página responde ao ponteiro.
- **State** na instância: prende aquela instância num estado só neste canvas, para ver a página com ela assim; a página não muda.

## 0.91.0 · 2026-11-24

### Added
- **Dock como a do Figma:** **Move** ▾ (Select, Use, Hand), **Frame** ▾ (Frame, Page), **Shape** ▾ (Rectangle, Ellipse) e **Text**, cada botão com a última ferramenta escolhida. Frame, Rectangle, Ellipse e Text entram dentro da seleção ou logo depois dela (teclas A, R, O e T); fora da fonte, só naquela largura, e o botão direito na ferramenta insere em todas.
- **Page:** com a Page, arrastar no canvas desenha uma página nova; ao soltar, o nome abre no lugar (`page-1` selecionado), Enter cria `<nome>.html` na raiz, no formato, com o quadro da largura arrastada; Esc desiste. Um Ctrl+Z tira a página e o quadro.
- **Tag** no topo da Typography: Paragraph e Heading 1 a 6; trocar regrava só a tag do elemento.
- **Image** no Fill, ao lado de Solid e Linear: escolhe uma imagem da pasta (lista à esquerda do painel, em miniatura) e cobre a caixa (**Fill**) ou cabe nela (**Fit**). **Import…** na lista copia imagens de fora para `img/`.
- **Ctrl+V** no canvas cola uma imagem (arquivo copiado no gerenciador de arquivos ou imagem copiada): vai para `img/` e entra como um Rectangle com ela de Fill, depois da seleção.

### Removed
- A lista de básicos (Section, Box, Heading, Link, Button, Image, List) no fim da aba Components: os básicos estão na dock; título é Tag, imagem é Fill, botão é componente. Link fica para depois.

## 0.90.0 · 2026-11-24

### Added
- **Componentes:** a aba **Components** (no lugar de Insert) mostra cada componente pequeno, por grupo, com quantas instâncias tem e uma busca. Clicar num deles insere uma instância depois da seleção; no hover e no botão direito, **Go to component**; o botão direito também **Select all instances**.
- **Create component** (`+` da aba): a seleção vira componente com o nome da camada e um grupo (Group). Ela fica no lugar como a 1ª instância; os valores próprios dela e das partes vão para `components.css`, e o principal vai para o canvas **Components**, na placa do grupo. Um Ctrl+Z desfaz tudo.
- O canvas **Components** é o 1º da lista em todo projeto, não se renomeia nem recebe página. Editar o principal ali muda a classe do componente: todas as instâncias mudam juntas.
- Componente em magenta: instância, principal e partes nas Layers (o ícone de quatro losangos na raiz) e o contorno da seleção.

### Changed
- Os básicos (Section, Box, Heading, Text…) ficam no fim da aba Components até irem para a dock.

## 0.89.0 · 2026-11-24

### Added
- Variáveis em **coleções**, cada uma com os seus modos (Claro/Escuro, o acento de cada app, densidade…), como no Figma. Na aba Styles e no painel direito sem seleção, as variáveis aparecem por coleção, com o seletor do modo: o canvas mostra aquele modo, só na tela.
- **Tabela das variáveis** sobre o canvas (botão de tabela em Variables): coleções à esquerda, a aberta com uma variável por linha e um modo por coluna, a 1ª com "Default". Célula cinza = sem valor próprio (mostra o do padrão); digitar grava a célula, apagar volta ao padrão. `+` cria coleção e modo, **New variable** cria linha; o ⋯ da coluna: Rename, Duplicate, Make default, Delete (diz quantos contêineres usam). Cada mudança é uma linha de `tokens.css` e um Ctrl+Z.
- **Modes** em Appearance: põe qualquer contêiner num modo de cada coleção (`+`, a coleção, o modo); os filhos seguem até um escolher o seu; `−` volta ao Auto (o do pai). As Layers mostram o modo ao lado do contêiner.
- O campo com variável diz de que modo vem o valor (`color-surface · Escuro`).

### Changed
- `tokens.css`: uma coleção é `:root, [data-<coleção>="<modo padrão>"]` e cada outro modo `[data-<coleção>="<modo>"]`; um contêiner num modo leva `data-<coleção>="<modo>"`. O `[data-mode="…"]` de antes segue valendo, com o padrão sem nome até ser renomeado.
- O seletor "Theme" da lista de tokens saiu: o modo se escolhe por coleção.

## 0.88.0 · 2026-11-24

### Added
- Estilos por seção, como no Figma: o botão no título de Typography, Fill, Border e Effects abre, à esquerda do painel, a lista dos Estilos daquela seção, com busca e `+`. O `+` cria um Estilo com os valores da seção que a camada tem (o nome vem da camada); eles saem da camada para `styles.css` e o Estilo fica aplicado. Clicar num Estilo da lista aplica (no lugar do da mesma seção). No topo da seção, o nome do Estilo e **Detach**, que copia os valores para a camada e tira o Estilo. Cada ação é um Ctrl+Z.
- A aba Assets virou **Styles**: os Estilos por seção, com os valores e quantas camadas usam; clique edita no painel direito (só a seção dele, **Select all uses**), duplo clique renomeia em todas as páginas, botão direito: Edit, Rename, Select all uses, Delete (só sem uso). Os tokens seguem embaixo.
- **Fluid** no Size de um Estilo de texto: um tamanho numa largura, outro noutra (as larguras dos quadros); o app escreve o `clamp()`.
- Apagar um campo numa largura que não é a fonte, quando ele mostra o valor da fonte, grava "sem valor próprio aqui": aparece o do Estilo ou do componente.

## 0.87.0 · 2026-11-24

### Changed
- As três folhas do formato ficam cada uma numa camada: tudo de `tokens.css` em `@layer tokens { … }`, de `components.css` em `@layer components`, de `styles.css` em `@layer styles` (o `lint` acusa `sheet-layer` quando falta). O estilo do elemento vence sempre o que vem das folhas, e "sem valor próprio numa largura" volta ao Estilo, ao componente e ao reset, não mais ao valor do navegador. O Convert to a copy já escreve assim; uma pasta do formato anterior abre em View only até as regras entrarem na camada.
- Painel Code e `rules` do MCP não repetem o `@layer` da própria folha.

## 0.86.1 · 2026-11-23

### Fixed
- Convert to a copy: cada conversão roda os scripts numa sessão própria, apagada no fim (nada que um site guarde chega à conversão seguinte), sem proxy de saída e sem WebRTC para fora.

## 0.86.0 · 2026-11-23

### Changed
- Convert to a copy funciona em site com JavaScript: cada página com script roda uma vez, isolada e sem rede (qualquer pedido para fora da pasta é recusado), e o que o script monta entra na cópia; os scripts não vão. A conferência em pixels compara com o site rodando os scripts.
- `::before` e `::after` com texto viram um `<span>` na cópia (`data-name="<classe>::before"`), com o estilo deles largura por largura; o que é desenhado por `counter()`, `attr()` ou `url()` fica na lista do que não veio.
- O diálogo do Convert mostra o resultado antes de abrir a cópia: quantos quadros batem com o site (e o pior, quando algum não bate), o que não foi convertido e por quê, **Copy list** e **Open the copy**.

## 0.85.0 · 2026-11-23

### Changed
- O app edita só o formato dele (`docs/formato.md`): o estilo de cada elemento vai no `<style>@scope` que é o primeiro filho dele; o `style=""` fica só onde um `<style>` não cabe (`img`, `input`, `pre`…). As folhas (`tokens.css`, `components.css`, `styles.css`) só recebem token pelo app.
- O quadro clicado é a largura: na tela fonte o painel e os gestos gravam a base, noutra largura gravam o `@media` dela, e as larguras mais distantes sem valor próprio seguem. Painel com o chip da largura (`≤ 768 · N`, Apply to all, ↺) e a origem de cada campo (aqui, da fonte, de uma classe, herdado). Uma ação, mesmo com vários selecionados, é um Ctrl+Z.
- Pasta no formato (o `lint` não acha problema) abre editável; qualquer outra abre só para ver, com a barra "View only" e o botão Convert to a copy, que converte o site para uma cópia (a pasta original fica como está) e compara em pixels. Ctrl+Z vale também em View only.
- Scripts do projeto nunca rodam, em nenhum quadro nem no render fora da tela.
- MCP: o `project_info` ganhou a linha `format:` (`clean` ou `N problems (view only in the app until fixed)`, com até 10 problemas); o `check` não tem mais a linha `source-direction`; as `instructions` descrevem o formato.
- Para a IA: escrever direto no formato (`docs/formato.md`); texto solto ao lado de elementos vai num `<span>`; o app recusa `!important`, `if(` e `</` em valor.

### Removed
- Modo Read/Edit, o aviso do 1º Edit, a confiança em JavaScript e o Init git (o `.git` da pasta não é mais tocado).
- "Writes in", estados forçados na tela, classe própria criada sozinha, campo Classes, lista de classes da aba Assets, componentes do Insert com variáveis, variação HTML por largura e o aviso de fonte invertida.
- Pasta-exemplo `site-mobile` e `site-invertido`; no smoke, as flags `--modes --first-edit --clash --classes --name --own --state --variation --vars` (entrou `--read`).

## 0.84.0 · 2026-11-18

### Changed
- O MCP nunca abre janela sozinho. Com a pasta da sessão aberta no app, trabalha naquela janela (com a onda no canvas); uma página numa pasta dentro dela que tem janela própria vai para essa janela (`design/ydem-ui/x.html` = `x.html` da janela de `design/ydem-ui`). Sem janela, as ferramentas trabalham nos arquivos com render escondido e a resposta diz que nada está aberto. Só `open` e `show` abrem janela.
- App fechado: o MCP o sobe sem pasta e sem janela; sem janela aberta, ele sai 10 min depois da última chamada.
- `project_info` lista as janelas abertas no app.

## 0.83.1 · 2026-11-18

### Changed
- Smoke em módulos: um arquivo por flag em `test/smoke/` (marcado `gesture` ou `model`), ajudantes comuns em `test/smoke/helpers.js` e `wrote`, o único lugar que mede o que um passo gravou. Mesmo comando (`npm run smoke`), mesmas conferências.

### Fixed
- Smoke `--multi` na bateria completa: media o CSS contra a fixture (o `--panel` deixa o padding do `.hero`) e herdava Layers abertas pelo `--drag`; agora mede contra o arquivo como o módulo o encontra e começa sem seleção, com as Layers fechadas.

## 0.83.0 · 2026-11-17

### Added
- Conversor de site estático para o formato (`npx electron test/convert.js <pasta> --out <cópia>`): grava a cópia e diz, por página e largura, quantos pixels diferem do original, o que se perdeu (`:hover`, `::before`) e o lint. Nada muda na janela ainda.

### Changed
- Formato: o valor que muda com a largura sai do `if()` e vai para um `<style>@scope` com `@media`, primeiro filho do elemento (`docs/formato.md`). O `if()` do Chrome deixa sem caixa um elemento que reaparece numa largura.

## 0.82.1 · 2026-11-17

### Added
- `docs/formato.md`: o formato do arquivo de design que o app passa a editar na troca (estilo local, valor por largura com `if()`, Estilos, Componentes, tokens e modos, o que é proibido). Nada muda no app ainda.

## 0.82.0 · 2026-11-17

### Changed
- Setas num elemento absoluto andam 1 px (antes 0.25rem); Shift + seta segue 1rem. Sem lado declarado, a 1ª seta parte do passo de 0.25rem mais perto de onde ele está: o valor gravado não tem mais fração do px medido (`left: 12rem`, não `11.9316rem`).
- Painel: na tela fonte, editar um elemento sem classe cria a classe dele e a regra base no CSS (antes gravava no `style=""`). Seguem no `style=""` o elemento que já tem valores nele e o que não tem bloco acima.
- MCP: as instruções mandam a IA perguntar antes de criar `.ydem/` numa pasta de HTML, dizendo o que muda.

## 0.81.0 · 2026-11-17

### Added
- Seleção de vários elementos: Ctrl+clique e Shift+clique (intervalo) nas Layers; Shift+clique no canvas (Ctrl+clique segue selecionando direto o elemento sob o ponteiro; Ctrl+Shift+clique o acrescenta). Contorno em cada um, "N selected" no painel; Esc ou um clique simples volta a um. Só dentro do mesmo quadro.
- Delete, arrastar (nas Layers e no canvas) e as setas valem para todos os selecionados, num Ctrl+Z só. Quem está dentro de outro selecionado vai com o pai.
- Painel com vários selecionados: o valor digitado grava em cada um, no alvo de cada um (regra compartilhada uma vez só), num Ctrl+Z; campo com valores diferentes mostra "Mixed".
- MCP: a `selection` lista também os outros selecionados.

## 0.80.1 · 2026-11-17

### Fixed
- Arrastar no canvas dentro de um flex `row-reverse` ou `column-reverse` solta do lado em que o ponteiro está.
- "Show at this width" em Single grava o `display` que o elemento tem na tela fonte (antes, o da tag: `grid` virava `block`).
- Inserir só numa largura não mostra mais o elemento por um instante nos outros quadros.
- Alças de tamanho: num elemento baixo ou estreito na tela, o meio da caixa volta a receber o clique.
- A janela que o MCP abre aparece sem tomar o foco de onde você digita.

## 0.80.0 · 2026-11-17

### Changed
- Painel: editar um elemento sem classe numa largura que não é a fonte (o `p` de um card no 768) cria a classe dele e grava só naquela largura, no `@media`; não usa mais o `style=""`, que valia em todas. O `body` e o `html` usam a regra da tag.
- Painel: o alvo padrão é sempre uma regra que nomeia o próprio elemento. A regra do pai (`.card p`) deixa de ser o padrão do `p` e segue escolhível no "Writes in"; na tela fonte, sem regra própria, segue o `style=""`.
- Painel: um elemento com variação (`.card--destaque`, `.btn.is-active`) grava na regra da variação; os outros e a base ficam, e a base segue no "Writes in". Variação sem regra própria grava na base.

## 0.79.0 · 2026-11-17

### Added
- Aviso de fonte invertida: a placa de uma página com mais de uma largura, cuja tela fonte é a mais larga sobre um CSS mobile-first (ou a mais estreita sobre um desktop-first), diz `CSS is mobile-first` e oferece `Make 380 the source` (uma linha do canvas, um Ctrl+Z). O `check` do MCP devolve a mesma linha (`source-direction`). O app não muda a fonte sozinho.

## 0.78.0 · 2026-11-17

### Added
- MCP: o servidor diz à IA, ao conectar, como trabalhar no ydem: o ciclo (escrever → `screenshot` + `check` em todas as larguras → corrigir → `show`; nunca "pronto" sem `check` limpo), quando chamar cada ferramenta, 12 regras do sistema de frontend e o que ela pode escrever no arquivo do canvas. Até 3.500 caracteres, com o essencial nos primeiros 1.800.

## 0.77.0 · 2026-11-17

### Added
- Mover absoluto: um elemento `absolute` ou `fixed` arrasta livre no canvas, com o ímã e a guia (Ctrl desliga, Esc cancela), e grava os lados que já declara (`top`/`right`/`bottom`/`left` ou as palavras do `inset`; nenhum = `left` e `top`) em passos de 0.25rem (Shift 1rem), uma escrita ao soltar.
- Setas do teclado na seleção, com o foco no canvas: no absoluto empurram 0.25rem (Shift 1rem), teclas seguidas num Ctrl+Z; no fluxo trocam o elemento com o anterior (← ↑) ou o seguinte (→ ↓), no HTML na tela fonte e pelo `order` numa variação.

## 0.76.0 · 2026-11-17

### Added
- Canvas: arrastar a placa de uma página pela cabeça, e uma referência pela imagem, para qualquer lugar. Com o ímã e a guia das alças (Ctrl desliga), Esc cancela, um Ctrl+Z desfaz; grava só o `data-x` e o `data-y` daquela linha do arquivo do canvas. Mover não recarrega as páginas nem perde a seleção.

### Fixed
- Largura nova não nasce mais em cima do vizinho: o que está à direita na mesma fileira (placas e referências) anda o tanto que a placa cresceu, na mesma gravação; tirar a largura puxa de volta. Página nova entra à direita de tudo na fileira, referências incluídas.
- O `compare` do MCP acha o quadro ao lado de uma referência que não está exatamente no mesmo `y`.

## 0.75.1 · 2026-11-17

### Fixed
- Painel direito: a barra de rolagem deixava o canto de baixo reto. Agora o canto fica redondo como o resto da janela.

## 0.75.0 · 2026-11-17

### Added
- Uma janela por pasta: o app abre cada projeto na sua janela, com o nome da pasta no título. Abrir o app de novo com outra pasta abre outra janela no mesmo app (sem pasta, pergunta qual); com uma pasta que já está aberta, traz a janela dela para a frente.

### Fixed
- Duas sessões de IA em pastas diferentes não se misturam mais: cada sessão do MCP trabalha na pasta dela (a de onde ela roda, ou a do `open`), numa janela própria. Antes o app era um só para todas, e o `open` de uma sessão trocava a pasta que as outras viam.
## 0.74.1 · 2026-11-17

### Fixed
- Arrastar no canvas: ao soltar, o elemento piscava no lugar de antes e só depois aparecia no novo. Agora fica onde você soltou, na fonte e numa variação; se a gravação for recusada, ele volta.

## 0.74.0 · 2026-11-17

### Added
- Guias magnéticas nas alças de tamanho, como no Figma: o lado arrastado (ou o meio da caixa) gruda nos lados e no meio dos irmãos e da área de conteúdo do pai quando passa a 4 px de tela deles, com uma linha vermelho-laranja onde gruda. O valor gravado é o exato, em rem, sem o passo de 0.25rem. Ctrl desliga o ímã.
- Alt mostra as distâncias da seleção, em px: até o elemento sob o ponteiro (na mesma profundidade que um clique escolheria) ou o que está sob o ponteiro nas Layers; sobre a própria seleção ou fora da página, até o pai. Linhas vermelho-laranja com o número numa pílula, tracejado até a borda do alvo quando ele não está em frente, e o alvo contornado. Some ao soltar o Alt ou ao sair da janela; nada é gravado.

## 0.73.0 · 2026-11-16

### Added
- Alças de tamanho na seleção, como no Figma: um quadradinho branco em cada canto e os lados pegos pela linha (só o cursor muda). Arrastar um lado muda a largura ou a altura em passos de 0.25rem (Shift 1rem); um canto muda as duas, num Ctrl+Z. O valor acompanha o ponteiro e é gravado ao soltar; Esc devolve sem gravar.
- O arrasto pode passar do pai: a medida segue até onde você soltar, nunca vira Fill sozinha (Fill continua na lista do campo).
- Duplo clique num lado volta para Hug (tira o `width`; em cima ou embaixo, o `height`).
- Grava onde o painel gravaria: numa variação no `@media` daquela largura, com um estado na regra dele. Valor com `var()` ou `calc()` e elemento `inline` ficam sem alça.

## 0.72.0 · 2026-11-16

### Added
- Arrastar no canvas: aperte um elemento (ele é selecionado como sempre) e, passados 3 px, ele segue o ponteiro. No quadro em que você arrasta os vizinhos abrem espaço e o contorno mostra onde ele entra; uma caixa tracejada acompanha o ponteiro. Soltar grava; Esc devolve tudo sem gravar.
- Na fonte, soltar move o elemento no HTML: entre os irmãos, ou para dentro de outra caixa pelo meio dela (perto da borda ele fica ao lado). Os outros quadros da página mudam ao soltar. Ctrl+Z desfaz.
- Numa variação, só a ordem daquela largura muda (`order` no `@media` dela, como nas Camadas). Pai que não é flex nem grid, ou fora do pai: o cursor mostra a recusa e nada é gravado.

## 0.71.0 · 2026-11-16

### Added
- Largura dos painéis pela borda: arrastar a linha entre um painel e o canvas muda a largura dele (de 12rem a 28rem), e a linha entre Canvases e Layers sobe e desce (cada parte entre 20 % e 80 % do painel). Sobre a linha só aparece o cursor de redimensionar, como no Figma; a área de pegar é mais larga que ela. As páginas não andam na tela.
- Duplo clique numa borda volta ao padrão (16rem, 17.5rem e Canvases com a altura do conteúdo).
- As medidas ficam no app (`ui.json`, ao lado do `projects.json`), não no projeto: valem em todas as pastas e voltam ao reabrir. Um `ui.json` quebrado abre com o padrão.

## 0.70.0 · 2026-11-16

### Added
- Degradê linear no Fill: Solid · Linear no topo da seção, a barra com as paradas (arrastar move, clique na barra cria uma com a cor anterior, Delete ou o − tira, no mínimo duas), Angle em graus do CSS com o mostrador (arrastar o mostrador ou a etiqueta gira) e ↻ +90°, e cada parada com posição em % e cor pela lista de variáveis. Cada mudança é uma linha, a declaração que tem o degradê.
- `to top`, `to right`, `to bottom` e `to left` aparecem como 0°, 90°, 180° e 270°; um ângulo que cai num deles grava a palavra, os outros em `deg`. Ângulo e parada que não mudaram ficam como estavam no arquivo.

### Changed
- Linear a partir de um sólido grava um degradê da cor dele para `transparent`; Solid tira o degradê e mantém a cor. Degradê que os controles não leem (radial, cônico, várias camadas, diagonal como `to top right`, `calc()`) segue como texto, com Solid e Linear apagados.

## 0.69.0 · 2026-11-16

### Added
- Campo que mostra um token muda o token: um valor digitado (ou uma família escolhida na lista) vai para a declaração dele, e todas as páginas e larguras que o usam acompanham. Enquanto digita, o campo ganha o contorno violeta e a linha "Changes font-text" embaixo. Com um tema ativo que declara o token, grava no tema ("Changes color-text · escuro"); senão no `:root`.
- Detach, 1ª linha da lista de um campo com token: grava aqui o valor do token, sem a variável.

### Changed
- Escolher outra variável na lista segue trocando a referência; variável de componente (`--btn-bg`) e `var()` que vem de outra regra ou do pai seguem gravando no elemento.

## 0.68.0 · 2026-11-16

### Added
- Layout no painel com o quadro de alinhamento do Figma: num flex, um clique põe os filhos nos dois eixos (`justify-content` e `align-items`) e grava só o eixo que muda; num grid, põe os itens nas células (`justify-items` e `align-items`). A posição sem nada declarado aparece em cinza.
- Gap de um flex com Auto, Around e Evenly na lista do campo (`justify-content: space-between`, `-around`, `-evenly`); com um deles, o quadro só alinha no eixo cruzado. Um número digitado tira o espaçamento automático e grava o gap, num Ctrl+Z só.
- Botão Stretch (`align-items: stretch`), com o ícone seguindo a direção, e Wrap como 3ª opção do Direction (`flex-wrap: wrap`). Display e Direction numa linha.

### Changed
- Size diz Hug no lugar de Auto, na dica e na lista dos campos.

## 0.67.2 · 2026-11-11

### Fixed
- Uma pasta `.ydem` (ou outra) que é atalho para fora do projeto não recebe mais arquivo: o canvas novo do `+` ia parar fora da pasta, e sem aparecer na lista.
- Uma pasta `.ydem/` sem canvas dentro não esconde mais o canvas do `.canvas.html`: o 1º Edit o move como numa pasta sem `.ydem/`, e o aviso diz isso. Numa pasta em Edit cujo `.ydem/` foi apagado, o 1º canvas criado move o `.canvas.html` antes, em vez de esconder o `main`.
- Em Read, os scripts da página não rodam mais também ao selecionar um elemento nem nas ferramentas do MCP, só nos quadros já não rodavam. Nenhuma página do projeto abre janela.
- Init git sem identidade do git configurada: o aviso mostra o erro e a pasta fica como estava, sem um repositório pela metade que fazia a próxima tentativa entrar em Edit sem o commit.
- Create a copy mantém os atalhos (symlinks) relativos dentro da cópia; antes apontavam para a pasta original e a imagem sumia.
- Um `projects.json` danificado não deixa mais o canvas em branco: a pasta abre em Read, e a gravação dele não deixa mais arquivo pela metade.
- Ctrl+Z depois de renomear o canvas aberto volta ao nome antigo e fica nele, em vez de pular para o `main`.
- Página com `&` ou aspas no nome entra e sai do canvas certo; a linha nova do canvas ganha a indentação da anterior, não a de um comentário.

## 0.67.1 · 2026-11-10

### Fixed
- O MCP não sobe mais o app na pasta pessoal: quando o app está fechado e a sessão do Claude roda na home, a ferramenta responde que a pasta foi recusada e pede o `open` com a pasta do projeto, em vez de abrir o app vigiando a home inteira (travava). O `open` com o app fechado sobe o app já na pasta pedida. `npm start -- ~` também recusa a home e `/`.

## 0.67.0 · 2026-11-10

### Added
- **Classes do projeto na aba Assets**, abaixo dos tokens: cada classe do CSS com quantos elementos a usam nas páginas (`4×`), a nota do componente e o arquivo:linha. As sem uso (nenhuma página tem e nenhum script cita) aparecem marcadas `unused`.
- **Renomear:** o nome é um campo (`hero / text`; ` / ` vira `__`); Enter troca o nome em todos os `.css` e no `class=""` de todas as páginas, só o nome exato (`.hero__text-x` fica). Um Ctrl+Z volta todos os arquivos.
- **Apagar** uma classe sem uso: o `−` da linha, e `Delete` para confirmar, tira as regras dela (de uma lista de seletores, só o dela). Um Ctrl+Z volta.
- Recusa com o motivo na linha: classe citada num script (`is-open` posto por JS), num `<style>` de página, ou nome novo que o projeto já tem.

## 0.66.1 · 2026-11-10

### Changed
- O 1º Edit só pergunta se você confia no projeto quando ele tem JavaScript (um `.js`, um `<script>`, um `onclick=`, um `<iframe>`…). Sem script, o Edit entra no último aviso; numa pasta que já tem `.ydem/`, entra direto.

## 0.66.0 · 2026-11-10

### Added
- **Arrastar página para um canvas:** a linha de uma página das Layers solta sobre um canvas da lista a move para ele; com Ctrl, copia. O canvas sob o ponteiro acende e diz o que vai acontecer ("Move to fluxo", "Copy to fluxo"); um canvas que já tem a página não acende; Esc cancela.
- **Várias páginas em "Not on a canvas":** clique escolhe uma, Shift o intervalo, Ctrl uma a uma. Arrastar, o botão direito (Add to canvas ▸) ou o `+` põem todas as escolhidas num canvas.
- Cada um é um passo do Ctrl+Z, várias páginas também. Só em Edit.

## 0.65.0 · 2026-11-10

### Added
- **Criar e renomear canvas:** o `+` de Canvases abre o campo do nome (Enter grava; vira `rascunho-novo.html` para "Rascunho Novo"), e o duplo clique num canvas o renomeia. Só em Edit.
- **Página entre canvas:** botão direito numa página das Layers: Move to canvas ▸, Copy to canvas ▸ (os outros canvas e "New canvas…"), Remove from `<canvas>`. Numa página de "Not on a canvas": Add to canvas ▸, e o `+` do hover a põe no canvas aberto. A página entra num quadro 1440 à direita da última.
- Ctrl+Z desfaz cada um num passo: o canvas criado some, o renomeado volta ao nome, mover volta os dois arquivos.

## 0.64.0 · 2026-11-10

### Added
- A seção Pages virou **Canvases**: um canvas por arquivo de `.ydem/canvas/`, só o nome e a contagem de páginas, o aberto em cinza. Um clique abre o canvas, e as páginas dele ficam nas Layers. O app lembra o canvas aberto de cada pasta (fora do projeto), em Read também.
- **Not on a canvas**: as páginas do projeto que não estão em nenhum canvas, numa lista à parte embaixo.
- Mudança num canvas que não está aberto atualiza só a contagem; o aberto redesenha como antes.

### Changed
- MCP: `show` de uma página que só está em outro canvas troca a janela para ele e diz qual (`canvas main shows…`). `project_info` lista as páginas fora de qualquer canvas (`not on a canvas`), e `compare` sem argumentos confere as referências de todos os canvas.

## 0.63.1 · 2026-11-10

### Fixed
- O estado do git no aviso 1 não roda mais nada que a config do repositório da pasta peça (fsmonitor, filtros, submódulos): um projeto de fora com `.git/config` montado rodaria um programa já no clique em Edit, antes de qualquer aviso.

### Changed
- A pergunta de confiança ("Trust X? Its scripts will run…") fecha todo 1º Edit, não só o de projeto com `.ydem/`: depois do aviso 1 (e do 2, sem git), e só então o app faz o Init git, a cópia ou o `.ydem/`.

## 0.63.0 · 2026-11-10

### Added
- O 1º **Edit** de uma pasta passa por avisos. Sem `.ydem/`: o aviso 1 diz o estado do git ("N files changed since the last commit", "Everything committed" ou sem git) e o que o app vai criar e mover. Sem git, o aviso 2 oferece **Init git** (repositório e um 1º commit da pasta como está), **Create a copy** (você escolhe o lugar; a cópia abre na mesma janela, já em Edit) ou **Continue without git**.
- Aprovado, o app cria `.ydem/canvas/main.html`: o `.canvas.html` da raiz vai para lá e o da raiz é apagado, com um aviso de uma linha. Sem `.canvas.html`, o canvas padrão é escrito ali.
- Projeto que já tem `.ydem/`: o 1º Edit só pergunta se você confia nele (**Trust and edit** · **Keep reading**).

### Changed
- Em Read, os scripts das páginas não rodam (`sandbox` no quadro): um script do projeto alcançaria o editor, que tem a mesma origem. Aprovado o Edit, os quadros recarregam com os scripts. Site montado por JS aparece incompleto em Read.

## 0.62.0 · 2026-11-10

### Added
- Modo leitura: uma pasta abre em **Read**. Dá para navegar (páginas, camadas, seleção, zoom, aba Code), e o que grava fica esmaecido e sem resposta: o painel Design, as abas Insert e Assets, o `Breakpoint +`, o menu do botão direito, arrastar camadas, Delete, Ctrl+Z e os puxadores.
- A dock em Read mostra só o seletor **Read · Edit**. Edit é de ida: a pasta fica em Edit dali em diante, a dock volta a ser a de sempre e o seletor some. O app lembra isso por pasta, fora do projeto (`projects.json` na pasta de dados do app).

## 0.61.1 · 2026-11-10

### Changed
- MCP: `project_info` lista os canvas do projeto (nome, arquivo e páginas) numa linha `canvases`; o resto continua sendo do canvas padrão.
- O app já lê os canvas de `.ydem/canvas/` quando a pasta existe; sem ela, o `.canvas.html` da raiz, como antes.

## 0.61.0 · 2026-11-10

### Added
- Selection colors trocam a cor, como no Figma: um clique na linha abre a lista de cores (ou se digita a cor); a escolha troca a cor onde a seleção e os filhos diretos a declaram, num Ctrl+Z só, sem mexer no token. Quando a cor vem de uma variável do próprio componente (`--card-border`), troca o valor da variável, não a regra que a usa; o `style=""` de um elemento também entra.
- Cor herdada de fora da seleção (o `color` do `body`) fica como está, com a nota embaixo da lista.

## 0.60.0 · 2026-11-10

### Changed
- Variável pelo nome no painel: `card-pad` no lugar de `--card-pad`, com a marca violeta (◇) no fim do campo. Vale nos campos, nas partes da borda, nas variáveis de componente e nas Selection colors.
- A seta dos campos livres saiu: no hover, o campo mostra a marca em cinza, e um clique nela abre a lista de variáveis. A seta ficou só nas listas de poucos valores (Writes in, estado, estilo da borda).
- A lista de variáveis mostra os nomes sem `--`; digitar `--acc` ou `acc` filtra igual.
- Um nome digitado sem `--` vira a variável quando ela existe (`pad-section` → `var(--pad-section)`); `auto`, `none` e afins ficam como estão.
- Campo vazio mostra `—` e, em cinza ao lado, o valor computado.

## 0.59.0 · 2026-11-10

### Changed
- Painel de estilo na ordem nova: Selection, Layout, Spacing, Size, Appearance, Typography, Fill, Border, Effects, Selection colors.
- Selection: o campo de classes e, embaixo, "Writes in" com a regra, as larguras e o estado numa lista (antes, segmentos). A frase de onde grava saiu da tela e ficou no título de "Writes in".
- Layout só com Display, Direction e Gap (Direction e Gap na mesma linha no flex). A posição virou um botão pequeno no título: acende com o nome fora de `static`, e aí o Inset aparece.
- Spacing (Padding, Margin) e Size (Width e Height lado a lado, Max width) em seções próprias; cada campo de Size com o seu rótulo, que arrasta o número.
- Appearance sempre aberta, com Opacity e Radius; o Radius saiu da Border. Effects ficou com Shadow: o `+` grava o 1º token de sombra do projeto, ou `0 0.25rem 1rem rgb(0 0 0 / 15%)`.
- Typography recolhida num contêiner, com o resumo cinza (família · tamanho · cor); aberta num elemento de texto. Um clique no título abre ou fecha para aquele elemento enquanto o app está aberto.
- Fill, Border e Effects abertos ganham `−`: tira as declarações da seção da regra-alvo, cada uma um passo de Ctrl+Z.
- Rótulos cinza, menores (Geist Mono), colados no campo, sem pílula azul ou âmbar. A origem fica no valor: preto = declarado nesta regra, cinza = vem de outra regra ou do pai.

## 0.58.1 · 2026-11-10

### Changed
- Lista de tokens (painel direito sem seleção e aba Assets): cada grupo mostra até 12 linhas; um grupo maior ganha "Show all N" no fim, que abre o resto e vira "Show less".

## 0.58.0 · 2026-11-10

### Added
- Puxadores no canvas: com um elemento selecionado, a faixa de preenchimento de um lado e o vão do gap (o tracinho magenta) viram alças, com cursor de redimensionar e a faixa tingida sob o ponteiro. Arrastar muda o valor ao vivo em passos de `0.25rem` (`4px` num valor em px; Shift = `1rem`), seguindo o ponteiro na escala da página em qualquer zoom; soltar grava uma vez, onde o painel gravaria (a regra, o `@media` do quadro, a regra do estado). Esc no meio volta o valor.
- Preenchimento de 1 ou 2 palavras move o par (↕ ou ↔), como o painel; de 3 ou 4, só o lado arrastado. Preenchimento com `var()` e gap de duas palavras ficam sem alça.

## 0.57.0 · 2026-11-10

### Added
- Aba Assets ligada, e o painel direito sem seleção mostra o mesmo: os tokens do projeto por grupo (Color, Font, Radius, Size, Other), cada um com amostra e o valor num campo. Enter grava só aquela linha, no `:root`, no tema ou no `@media` onde o token está; Esc devolve o valor.
- Seletor de tema com os `[data-*]` do CSS: troca o tema em todos os quadros, só na tela (o disco não muda), e a lista passa a mostrar e gravar os valores daquele tema. "Default" tira. O tema continua depois de uma recarga.
- Selection colors no fim do painel de estilo: as cores que o elemento e os filhos usam (texto, fundo, borda), cada uma com o token que a dá.
## 0.56.0 · 2026-11-09

### Added
- Painel de estilo com as seções Fill, Border e Effects. Seção sem nada declarado aparece fechada, só o título e o `+`; o `+` grava a 1ª propriedade (`background-color: var(<1º token de cor>)`, `border: 1px solid currentColor`, `opacity: 1`) e põe o foco no campo.
- Fill: cor do fundo com os tokens de cor e amostra; imagem ou degradê no `background` aparece como texto, só leitura.
- Border: `border` de 1 a 3 palavras em largura, estilo e cor (mudar uma parte regrava o `border` inteiro); com bordas por lado (`border-bottom`…) um campo de texto para cada uma; Radius com os tokens `--radius-*`.
- Effects: Opacity arrastável pelo rótulo (0 a 1, passos de 0.05) e Shadow como texto, com os tokens `*shadow*` do projeto.

## 0.55.0 · 2026-11-09

### Added
- Numa variação, arrastar uma camada entre os irmãos de um pai flex ou grid reordena só ali e nas larguras além dela: `order` no `@media` daquela largura, só nos que mudam (o arrastado sozinho quando cabe); o HTML fica como estava, menos a classe própria de quem não tinha uma (`cards__card`). Em pai sem flex/grid a linha de soltar não aparece e o cursor mostra que não pode.
- Nas Camadas, os filhos de um pai flex ou grid aparecem na ordem em que se veem naquela largura (pelo `order`).
- Botão direito numa camada de uma variação: `HTML variant for this width`. O elemento é copiado logo depois dele; cada um ganha um modificador (`hero--1440` no original, `hero--768` na cópia); o original fica oculto naquela largura e além, a cópia só aparece ali. A cópia vem selecionada para mudar à vontade; um Ctrl+Z desfaz tudo.

## 0.54.0 · 2026-11-09

### Added
- Delete (ou Backspace) apaga a seleção. Na tela fonte o elemento sai do HTML, com o comentário colado acima dele; numa variação ele só fica oculto ali e nas larguras além dela (`display: none` no `@media` daquela largura), sem aviso, como no Figma.
- Nas Camadas, o elemento oculto naquela largura fica esmaecido com um olho riscado; botão direito nele: `Show at this width` (tira o override, ou grava o `display` que ele tem na fonte quando uma largura antes o oculta).
- Numa variação, o Insert põe o elemento só naquela largura (oculto na base, visível no `@media` dela); botão direito numa linha do Insert: `Insert at every width`.
- Elemento sem classe que só ele tem na página ganha uma ao ser ocultado ou inserido numa largura (`hero__text-2`, `card__text`), no mesmo Ctrl+Z.

### Changed
- Regra nova dentro de um `@media` que já existe entra com uma linha em branco antes, como as outras regras do arquivo (antes vinha colada na de cima).

## 0.53.0 · 2026-11-09

### Changed
- O painel grava pela tela fonte, não mais pelo quadro mais largo: a fonte grava na regra base, mesmo sendo a mobile; uma variação menor que a fonte grava no `@media (max-width)` dela, uma maior no `@media (min-width)` (ou `width >=`, se o arquivo já usa), criado abaixo do bloco quando falta. Página em mais de uma placa: vale a fonte da primeira.
- O segmentado de larguras do painel marca a fonte com ★ e segue a ordem da fonte (do mais largo com fonte desktop, do mais estreito com fonte mobile); abaixo dele, onde grava: `writes to the base rule (source)` ou `writes in @media (…)`.

### Added
- Numa variação: `N overrides here` (os valores próprios dela na regra) com `Apply to all`, que leva esses valores para a regra base e os tira dos overrides de largura das outras variações (todas as larguras mostram), num Ctrl+Z; ↺ no rótulo azul de um valor da variação o tira (volta o da fonte).
- A barra de cada variação no canvas mostra `N overrides`: as declarações do `@media` daquela largura.

## 0.52.0 · 2026-11-09

### Added
- Botão direito num quadro ou no nome da placa: `Add breakpoint ▸` (1440, 1024, 768, 540, 360, as que a página já tem desligadas, e `Other width…` de 200 a 3840), `Make source` e `Remove breakpoint` (desligado na fonte). O `Breakpoint +` da barra ativa abre direto a lista de larguras.
- O app grava o `.canvas.html`: só o valor de `data-widths` ou `data-source` da `<section>` daquela página, o resto do arquivo como estava; o canvas redesenha na hora e o Ctrl+Z volta cada passo.

## 0.51.0 · 2026-11-09

### Changed
- Cada página do canvas é uma placa com as suas larguras: o nome da página em cima e um botão que recolhe a placa na tela fonte (`+4 breakpoints`); a placa aberta é um ladrilho branco com sombra, as outras só o contorno. As placas não se cobrem: cada uma anda para a direita e para baixo pelo chrome das que estão antes, sem mexer no `.canvas.html`.
- Cada quadro tem uma barra no lugar do rótulo: tipo (Desktop, Tablet, Phone), largura, ★ na fonte e a faixa que cobre (`1025 and up`, `769–1024`, `up to 360`). O quadro selecionado por último fica com a barra preta e `Breakpoint +` (ainda sem ação). Clicar na barra seleciona o `<body>` daquele quadro.
- Dock com as vistas Single (uma largura por página: a última escolhida nela, a fonte no começo) e Side by side (todas).
- Camadas agrupadas por página: o nome da página e as larguras como raízes, com a ★ e a faixa à direita; clicar numa largura escondida (Single ou placa recolhida) a mostra e seleciona.

### Added
- `.canvas.html`: `data-source="<largura>"` na `<section>` marca a tela fonte; sem ele, a maior. Uma largura fora de `data-widths` vira aviso e fica a maior.
## 0.50.1 · 2026-11-09

### Fixed
- Cantos do bloco retos quando o editor recarregava (Vite) sobre um processo principal de antes da 0.50.0: o raio chegava `undefined` e zerava o canto; agora só um número muda o raio.
- Dock e menu com raios concêntricos (botão e caret 0,75rem dentro da ilha de 0,9375rem com 0,1875rem de borda; itens 0,5rem no menu).
- A dica "SELECT (V)" aparece só com o ponteiro ou o foco no botão, como no Figma, em vez de ficar sempre acesa; sem o tooltip nativo duplicado.

## 0.50.0 · 2026-11-09

### Changed
- Os cantos do bloco de painéis e canvas acompanham o raio da janela do sistema: no niri o app lê o `geometry-corner-radius` da config (a `window-rule` sem `match`, seguindo os `include`) e usa esse raio menos o vão, concêntrico ao canto que o compositor recorta (20 px → 14 px). Sem raio conhecido (GNOME, outro compositor) fica o 1,75rem do desenho.
- O vão preto em volta do bloco passou de 10 para 6 px.

## 0.49.0 · 2026-11-09

### Changed
- Dock como a do Figma: um botão com a ferramenta ativa (nome e tecla em cima) e um caret que abre o menu Select (V), Use (P) e Hand (H), com a ativa marcada. Escolher fecha o menu; Esc fecha sem mexer na seleção. As teclas V, P, H e o espaço seguem iguais.

## 0.48.0 · 2026-11-09

### Added
- MCP `project_info` lista as folhas de estilo e os scripts do projeto e as páginas que não estão no canvas.

## 0.47.0 · 2026-11-09

### Added
- MCP `check` sem `page` confere todas as páginas do projeto: problemas agrupados por página e, no fim, as páginas sem nenhum. Leva uns 0,7 s por página e largura (o `portfolio-web`, 75 páginas × 5 larguras, em 4 min 17 s); `widths` encurta.

## 0.46.0 · 2026-11-09

### Added
- MCP `check` acusa `small-target`: link, botão ou campo menor que 24×24 px com outro alvo a menos de 24 px (WCAG 2.2, 2.5.8 AA), com o tamanho e o vizinho. Link dentro de uma frase e checkbox ou radio nativos ficam de fora, como o critério manda.

## 0.45.0 · 2026-11-09

### Added
- MCP `classes`: cada classe do CSS (`.css` ou `<style>` de página) com `arquivo:linha` e quantos elementos a usam em quantas páginas; `unused` quando nenhuma página usa, `only in a script` quando um `.js` ou `<script>` a põe (`classList.add("is-open")`); depois as classes das páginas sem regra. `unused: true` mostra só as sobras. Lido dos arquivos, sem renderizar.

## 0.44.0 · 2026-11-09

### Added
- MCP `screenshot` aceita `state` junto do `selector`: captura o elemento em `:hover`, `:focus-visible` ou com uma classe (`.is-open`), com as transições já no fim (sem isso a captura saía no meio do fade).

## 0.43.0 · 2026-11-09

### Added
- MCP `rules` aceita `state`: uma pseudo-classe forçada no elemento (`":hover"`, `":focus-visible"`) ou uma classe posta nele (`".is-open"`), como a lista de estados do painel. A IA vê a regra de hover sem passar o mouse.

## 0.42.0 · 2026-11-09

### Added
- MCP `check` acusa `duplicate-id` (o mesmo `id` em dois elementos, que quebra o `#link` e o `<label for>`), `no-title` (página sem `<title>`) e `no-lang` (`<html>` sem `lang`).

## 0.41.0 · 2026-11-09

### Added
- MCP `check` acusa `broken-link`: link para um arquivo que não está no projeto (pasta sem `index.html` conta) ou para uma `#âncora` que a página não tem (`#top` e `#` vão para o topo e passam). Link para outro site não é conferido.

## 0.40.0 · 2026-11-09

### Added
- MCP `tokens` diz quantas vezes cada token aparece em `var()` nos `.css`, `.html`, `.js` e `.svg` do projeto (`used 3`), ou `unused` quando nenhum o usa.

## 0.39.0 · 2026-11-09

### Added
- MCP `check` acusa `no-alt` (`<img>` sem `alt`; `alt=""` é decorativa e passa) e `no-name` (link, botão ou campo sem texto, `aria-label`, `title`, `<label>` ou imagem com `alt` dentro; o `placeholder` não conta como rótulo).

## 0.38.0 · 2026-11-09

### Added
- MCP `check` acusa `low-contrast`: texto abaixo do WCAG AA (4,5:1; 3:1 a partir de 24 px ou 18,66 px em negrito) contra a cor que o navegador pinta atrás dele, com a razão, as duas cores em hex e o tamanho. Funciona com qualquer cor CSS (`oklch()`, `color()`); texto sobre imagem, vídeo ou degradê fica de fora.

## 0.37.0 · 2026-11-09

### Changed
- Painel de estilo: a etiqueta de um campo enxerga o shorthand que define a propriedade. O Size de um título cuja regra só tem `font: 400 clamp(…)/1.05 …` diz "comes from .hero__title · styles.css:109 (font)" em vez de "no value"; o campo segue vazio, com o valor computado de dica.
- MCP `rules` e o painel recebem os longhands de cada declaração.

## 0.36.1 · 2026-11-09

### Fixed
- Camadas: depois de arrastar, a camada movida continua aberta ou fechada como estava, e a vizinha que passou para o lugar dela também (antes trocavam: o aberto ficava preso ao lugar).

## 0.36.0 · 2026-11-09

### Added
- MCP `rules` e `selection`: o grupo herdado diz de qual ancestral vem (`inherited from body · body · styles.css:30`, `inherited from article.card · style attribute`), também no "loses to".

## 0.35.2 · 2026-11-09

### Fixed
- `npm run smoke` sem flags na `design/ydem-ui`: o alvo do clique é o 1º título ou parágrafo sem elemento dentro (o Ctrl+clique desce até o mais fundo), não mais o 1º de todos.

## 0.35.1 · 2026-11-09

### Fixed
- O servidor local recusa o que uma página de outra origem pede, mesmo de dentro do app (um iframe de outro site numa página do projeto carregava imagens do projeto): só aceita `Sec-Fetch-Site` `same-origin` ou `none`.

## 0.35.0 · 2026-11-09

### Changed
- Estado forçado no painel com regra composta no arquivo: o `:hover` de um `.icon-btn` lê e grava na `.icon-btn:hover:enabled` que o arquivo já tem, em vez de criar uma `.icon-btn:hover` nova. A regra exata do estado, se existir, continua vencendo.

## 0.34.1 · 2026-11-09

### Fixed
- O token do servidor local vai num cabeçalho só nas requisições do app às próprias portas, não mais num cookie: cookie não separa porta, e iria para qualquer outro servidor em `127.0.0.1` que uma página do projeto chamasse.

## 0.34.0 · 2026-11-09

### Changed
- O servidor local do projeto só responde ao próprio app: cada início sorteia um token, que o app guarda num cookie da sua sessão; sem ele, 403. Outro usuário da máquina, ou uma página aberta no navegador, não lê mais a pasta aberta mesmo sabendo a porta.

## 0.33.0 · 2026-11-09

### Added
- Teclado nas Camadas, como numa árvore: na linha com foco (depois de clicar nela), ↑ e ↓ vão para a linha de cima e de baixo, Home e End para a primeira e a última, → abre a camada fechada ou entra no 1º filho, ← fecha a aberta ou sobe para o pai; cada passo seleciona no canvas.
- Esc durante o arraste de uma camada cancela: nada se move e a seleção fica (antes o Esc subia a seleção e o arraste seguia).
- `npm run smoke`: as setas no passo `layers`; arraste + Esc no `--move`.

## 0.32.0 · 2026-11-09

### Added
- MCP `compare` com as regiões que diferem em caixas `[x,y,w,h]`, cada uma com quanto dela difere: o antialias do texto sai em faixas ralas, um bloco fora do lugar sai numa caixa densa. No mapa, as 10 maiores regiões contornadas em azul.
- MCP `compare` sem página, largura e imagem: cada referência do canvas contra o quadro ao lado dela (à esquerda, na mesma linha), só texto. As 9 telas da `design/ydem-ui` numa chamada.

## 0.31.0 · 2026-11-09

### Added
- MCP `check` acusa `squashed`: campo, `select`, `textarea` ou botão com texto mais baixo que uma linha do próprio texto mais o padding (o `flex: 1` numa coluna que deixou os campos da Janela clara com 16 px). Fixture `quebrada.html` com um campo espremido plantado, um normal e um botão ao lado.

## 0.30.1 · 2026-11-09

### Fixed
- `npm run smoke` com todas as flags numa execução só: o `--code` devolve a classe ao `h1` e volta à aba Design; o teste da mão devolve o canvas ao lugar; `--bp`, `--state`, `--tokens` e `--layout` medem contra o arquivo como o encontram (o `--layout` antes regrava o CSS da fixture); o `--insert` mede de novo o ponto do clique.

## 0.30.0 · 2026-11-09

### Added
- MCP `rules`: a declaração que vence com `var()` mostra o valor depois de `=` (`background: var(--btn-bg) = #305b49`, `color: var(--color-text) = rgb(27, 26, 28)`); longhand e `--*` pelo valor computado do elemento, shorthand com cada `var()` trocada pelo valor da variável (o computado de um `background` soletra todos os padrões).

## 0.29.0 · 2026-11-09

### Changed
- Janela no desenho Mosaico (`design/ydem-ui/janela-mosaico.html`): chão preto com a barra de título em cima e um vão em volta; painéis e canvas num bloco só, arredondado só nos 4 cantos de fora, com fio reto entre eles; canvas cinza-quente pontilhado; abas em trilho com a aberta em relevo; campos do painel brancos com fio; a página aberta em preto nas Camadas (o azul fica para a seleção). No tema escuro os painéis viram `superfície` e o canvas, preto.
- UI em inglês, com o vocabulário do Figma/Framer/CSS: Layers · Insert · Assets, Pages, Design · Code, Display, Position, Direction, Gap, Size (W, H, Max W), Padding, Margin, Typography, Family, Weight, Line height, Color; avisos (Undone, Redone), recusas e dicas também. O conteúdo do site e o texto dos básicos inseridos (`<p>Texto</p>`) não mudam.
- Barra de título: "ydem", o ícone dos projetos abertos (ainda inerte) e o nome do projeto.
- Zoom saiu do painel direito para o canto inferior direito do canvas: `− N% +`, cada botão um dente da roda (×e^0,5) no centro do canvas.

### Added
- Recolher cada painel pelo ícone na borda de fora do topo dele: o canvas ocupa o lugar (e os cantos) sem as páginas pularem na tela; o painel volta pelo mesmo ícone, num botão branco no canto do canvas daquele lado (`design/ydem-ui/janela-mosaico-recolhida.html`).
- Dock embaixo do canvas, numa ilha preta: Select (V), Hand (H) e, depois de um divisor, Use (P); a ferramenta ativa com o nome e a tecla em cima. Hand arrasta o canvas como segurar espaço, que acende a mão enquanto está seguro.
- `npm run smoke`: recolher e reabrir os dois painéis (as páginas não andam), − e + do zoom, H e a captura no tema escuro.

## 0.28.1 · 2026-11-06

### Fixed
- Camadas sem seleção: em vez de "Selecione algo no canvas", a lista mostra sempre os quadros do canvas como linhas de topo (largura · página), como no Figma; cada um abre na sua árvore pela seta, clicar seleciona o `<body>` dele e o ponteiro em cima o contorna. O quadro da seleção abre sozinho e continua aberto depois de clicar fora.
- Recolher tudo fecha também os quadros, menos o da seleção; abrir tudo abre todos os quadros e as árvores inteiras.

## 0.28.0 · 2026-11-06

### Added
- Camadas sempre à vista, como no Figma e no Framer: as abas do painel esquerdo (Páginas · Componentes · Bibliotecas) trocam só a parte de cima, que ocupa no máximo ~metade da coluna; a árvore fica embaixo, com Componentes aberto também.
- Recolher tudo e abrir tudo no título de Camadas: recolher fecha todas as camadas, menos `<body>`, a selecionada e o caminho até ela; abrir abre todas.
- `npm run smoke`: abrir tudo, recolher tudo (a linha da seleção continua à vista e marcada) e a aba Componentes com a árvore à vista.

## 0.27.1 · 2026-11-06

### Fixed
- Lista de fontes travando o app: ela desenhava as 2069 famílias de uma vez, cada uma na própria fonte, e cada prévia do Google que chegava fazia o editor recalcular todas (travadas de ~3 s ao rolar). Agora a lista desenha só as linhas à vista (~22), todas da mesma altura, e a prévia do Google carrega só para a linha que fica 150 ms parada à vista, com `display=swap`: a linha não espera nem pula quando a fonte chega. Medido no app oculto: rolar 20 × 400 px de 14,7 s com 4 travadas de ~3 s para 0,6 s sem travada; a lista inteira rolada até o fim sem travada acima de 50 ms.
- 1ª abertura da lista sem espera: o catálogo do computador e o do Google são lidos quando o campo Família aparece no painel (ao selecionar um elemento), não quando a lista abre.
- Seta ↓/↑ na lista rola até a linha ativa; o ponteiro sobre uma linha não rola mais a lista.

## 0.27.0 · 2026-11-06

### Added
- Seção Layout do painel de estilo completa, como no desenho: **Exibição** em 4 botões com ícone (bloco, flex, grid, nenhum) e **Posição** (`static`, `relative`, `absolute`, `fixed`, `sticky`) na mesma linha. Aceso = o valor computado; outro valor (`inline`, `inline-flex`, `contents`…) não acende nenhum e aparece no fim do segmentado. Clicar grava a declaração; clicar no aceso que está declarado ali tira a declaração.
- **Direção** (linha, coluna) quando o elemento é flex; **Inset** (texto, 1-4 valores, lista de tokens de medida) quando a posição não é `static`.
- **Dimensões**: L, A e máx. L, com a medida computada no campo vazio e, à direita, Fill (o elemento tem a largura do conteúdo do pai) ou Auto (sem declaração), como no Figma. A lista da seta traz Auto (tira a declaração) e Fill (`100%`) antes dos tokens de medida. L, A e máx. L arrastam pelo prefixo.
- `npm run smoke -- <pasta> --layout` (só `site-exemplo`): `.cards` com grid aceso, Fill/Auto do `h1`, flex e coluna no `.hero` (2 linhas), `relative` (1 linha, Inset aparece), L `40rem` (1 linha), Auto da lista (tira), Ctrl+Z ×5.

### Changed
- Campo do painel volta ao início do texto ao perder o foco (um valor maior que o campo não fica cortado à esquerda).
- Etiqueta de um grupo com várias propriedades (Dimensões) mostra a origem mais forte entre elas e a nota de cada uma.

## 0.26.1 · 2026-11-06

### Fixed
- Cópia de fonte para `fonts/`: cada arquivo passa por `resolveInside` e é escrito com `wx` (O_EXCL). Um link deixado em `fonts/` com o mesmo nome (mesmo quebrado) não é mais seguido para fora do projeto: a escolha falha com o erro.

## 0.26.0 · 2026-11-06

### Added
- Lista de tokens nos campos do painel de estilo (D8): a seta à direita do campo (ou ↓/↑ nele) abre os tokens do projeto que cabem ali, cor com amostra e o valor à direita; o que se digita filtra (nome exato e "começa com" primeiro), Enter ou clique grava `var(--x)`. Cor: os tokens de cor; tamanho, entrelinha, gap, preenchimento e margem: os de medida, sem `--radius-*`; variável de componente: cor ou medida, pelo que ela guarda. Digitar `--` também abre a lista.
- Campo Família (`font-family`) na Tipografia, com um seletor de fonte à moda do Figma: os tokens de fonte, as famílias com `@font-face` no projeto, as do Google Fonts (por popularidade) e as instaladas no computador, cada nome desenhado na própria fonte (as do Google carregam só as letras do nome, quando a linha aparece).
- Fonte de fora do projeto entra no site (D13): escolher uma do Google baixa os woff2 latin e latin-ext de todos os estilos para `fonts/` na raiz; uma do computador é comprimida para woff2 (`woff2_compress`), um arquivo por estilo. O `@font-face` de cada um vai para o topo do CSS da regra (sob `/* fonts */` num arquivo seccionado, ou depois do último `@font-face`), e o campo grava `"Família", genérica`. Um Ctrl+Z tira o `@font-face` e o `font-family` juntos; os woff2 ficam em `fonts/`. Arquivo que já existe em `fonts/` não é sobrescrito; família que o CSS já declara não baixa de novo.
- `npm run smoke -- <pasta> --tokens` (só `site-exemplo`, precisa de rede): lista de cor, filtro e Enter, lista de medida, lista de fontes com os três grupos, Lobster do Google e a 1ª família do computador gravadas, Ctrl+Z ×4.

### Changed
- MCP `tokens` lê pela mesma função do painel (`readTokens`); o texto é o mesmo de antes (conferido no `site-exemplo`, na `jott-home` e no `portfolio-web/_site`).
- A lista de sugestões (`.style__suggest`, `.style__option`) saiu do campo Classes para o `base.css`, compartilhada.

## 0.25.0 · 2026-11-05

### Changed
- Estado também grava num quadro mais estreito (D7 revisto): com `:hover` no quadro 768, o valor vai para a regra do estado dentro do `@media` daquela largura (`@media (width <= 768px) { .btn:hover { … } }`), como qualquer override: o `@media` que o bloco já tem ou um novo abaixo dele, na forma do arquivo; etiqueta `@768`; vazio tira só o override. Estado sem regra base (`.btn:focus-visible` nunca escrito) ganha só o override, sem regra base. Sai o aviso "Estado grava na largura base".
- `npm run smoke -- <pasta> --state`: no 768, a cor do `:hover` entra num `@media` novo depois do bloco, o 1440 fica como estava; Ctrl+Z ×4.

## 0.24.0 · 2026-11-05

### Added
- Linha de estados no painel de estilo, abaixo das larguras: Normal · `:hover` · `:focus-visible` · `:active` · os `.is-*` que as regras do bloco usam (`.is-active`). Escolher um estado mostra o elemento nele em todos os quadros da página, só na tela: a pseudo-classe é forçada pelo DevTools Protocol da janela, a classe entra no DOM vivo (o arquivo não muda; a classe não aparece nas Camadas nem no campo Classes).
- Com um estado, o painel lê e grava na regra do estado (`.btn:hover`); se o arquivo não tem, o 1º valor cria a regra logo abaixo do bloco, numa escrita só (um Ctrl+Z). O título do painel mostra a regra (`.btn:hover`).
- Trocar de elemento ou de página volta a Normal. Num quadro mais estreito que o mais largo, o estado só aparece: o painel avisa "Estado grava na largura base" e não grava. O `style=""` não tem estado: o painel avisa.
- `npm run smoke -- <pasta> --state` (só `site-exemplo`): `:hover`, `:focus-visible` e `.is-active` num `a.btn` do `index.html`, com os computados dos quadros 1440 e 768, o diff de cada escrita, o aviso no 768 e o Ctrl+Z.

### Changed
- Arrastar um número numa regra que a folha viva ainda não tem (a do estado) mostra o valor ao vivo numa regra posta no fim da folha até a recarga.
- Fixture `site-exemplo`: `.btn.is-active { text-decoration: underline; }` depois do `.btn:hover` (as linhas abaixo descem 4).

## 0.23.0 · 2026-11-05

### Added
- O painel de estilo grava por largura: o quadro manda. No quadro mais largo da página o valor vai para a regra; num mais estreito (1024, 768, 540…), para a mesma regra dentro do `@media` daquela largura, o que o bloco já tem ou um novo logo abaixo do bloco, no texto que o arquivo já usa (`(width <= 768px)`, `(max-width: 768px)`; nenhum → `(max-width: <W>px)`). O quadro mais largo não muda.
- Etiqueta `@768` no campo cujo valor vem de um override; azul quando é o override em que o painel grava. Campo vazio apaga só o override (e o `@media` que ficar vazio); sem override, nada a fazer.
- O segmentado de larguras ligado: mostra a do quadro, diz onde grava (no `title`) e, clicado, seleciona o mesmo elemento no quadro daquela largura.
- Arrastar um número num quadro estreito mostra o valor ao vivo dentro do `@media`, nos quadros em que ele vale.
- `npm run smoke -- <pasta> --bp` (`site-exemplo` ou `jott-home`): escreve do quadro 768 e confere o diff, os computados dos dois quadros, o arraste, o vazio e o Ctrl+Z.

### Changed
- `style=""` e variáveis de componente seguem valendo em todas as larguras (o atributo não tem `@media`); o campo avisa no `title`.

## 0.22.0 · 2026-11-05

### Added
- Aba Código no painel direito, ao lado de Estilo: o HTML do selecionado como está no arquivo (da tag de abertura à de fechamento) e as regras que pegam nele como estão no CSS, cada uma com `arquivo:linha` e os números de linha reais, da que vence para a que perde (herdadas por último). A regra em que o painel de estilo grava fica em destaque. Só leitura, fonte mono, sem cores de sintaxe.
- Elemento que o JS da página mudou (o arquivo não tem esse elemento ali) ou que não está escrito no arquivo (`<body>` implícito) diz isso no lugar do HTML.
- `npm run smoke -- <pasta> --code` (só `site-exemplo`): a aba no `h1.hero__title` do `sobre.html` (`sobre.html:17` e `styles.css:105` em destaque) e no mesmo `h1` sem a classe no DOM vivo.

## 0.21.0 · 2026-11-05

### Added
- Seção "Componente" no painel de estilo: com uma instância de componente selecionada (`.btn`, `.card`, `.progress`…), as variáveis dele viram campos, as do comentário `vars:` e as `--*` que a regra do bloco declara. O campo vazio mostra o padrão (o da regra, ou o herdado do pai, como o `--icon-size` de um `.icon` dentro de `.icon-btn`); a etiqueta fica azul quando a instância tem valor próprio.
- O valor grava no `style=""` da instância (`style="--btn-bg: var(--color-accent)"`), mesmo com o painel apontando para uma regra; apagar o campo volta ao padrão (sai do `style`, e o atributo some se ficar vazio). Ctrl+Z desfaz.
- Variável com número e unidade arrasta pela etiqueta (1 por passo em `px`, `%` e sem unidade; 0.0625 em `rem`/`em`; Shift × 10), com o quadro mostrando ao vivo; variável de cor tem amostra.
- `npm run smoke -- <pasta> --vars` (só `site-exemplo`): `--btn-bg` nos dois `a.btn` do `index.html` (um já com `style`), vazio, e `--card-pad` arrastado num `.card`; cada escrita confere a única linha mudada.

## 0.20.0 · 2026-11-05

### Added
- Campo Classes no topo do painel de estilo, como o *Selector* do Webflow: as classes do selecionado viram etiquetas (`hero / nota`: `__` aparece como ` / `) e o campo lista as classes do CSS do projeto, cada uma com quantas vezes aparece na página e a nota do comentário logo acima da regra. Digitar filtra; a 1ª sugestão é "criar `bloco / texto`" quando nenhuma regra tem esse nome, depois as classes do bloco, depois as outras; ↑ ↓ e Enter escolhem.
- Escolher uma classe que já existe põe só a classe no elemento (ele passa a usar o estilo dela), sem aviso; o `style=""` fica. Uma nova leva o `style=""` para uma regra nova no CSS, como o nomear da 0.19.0. O campo aceita `/` e `__` (`card / title`); o texto vira kebab-case.
- Clicar numa etiqueta escolhe a regra dela no `em`; o × tira a classe do elemento (a regra fica no CSS). Tudo volta com Ctrl+Z.

### Changed
- O duplo clique na camada e no título do painel não dá mais nome: dar classe mora no campo Classes.
- `npm run smoke -- <pasta> --name` passa pelo campo: "nota" → "criar hero / nota" → Enter, Ctrl+Z, "hero / text" escolhido na lista e o × da etiqueta.

## 0.19.1 · 2026-11-05

### Fix
- Duplo clique dentro do campo de nomear selecionava o bloco sugerido junto (`task__` é uma palavra só para o navegador) e o que você digitava o apagava: `september` virava `.september`, não `task__september`. Agora o duplo clique seleciona só o que vem depois do bloco.

## 0.19.0 · 2026-11-05

### Added
- Nomear um elemento: duplo clique na camada (ou no título do painel de estilo) abre um campo com o bloco do ancestral mais próximo já escrito (`hero__`); digite o resto e Enter. A classe entra no fim do `class` do elemento e o `style=""` dele vira uma regra nova `.hero__nota { … }` no CSS, logo depois das regras do bloco (e do `@media` dele), com a indentação do arquivo; o `style` some do HTML. Sem bloco no CSS, a regra vai para o fim do 1º CSS que a página liga. Sem `style=""`, a regra nasce vazia, pronta para o painel. Os dois arquivos voltam com um Ctrl+Z.
- Nome que alguma regra já usa: só a classe entra, o `style=""` fica e o aviso diz por quê. Esc cancela; o texto vira kebab-case (acento sai, `__` e `--` ficam).
- `npm run smoke -- <pasta> --name` (`site-exemplo`): a "IA" grava um `<p style="padding: 1rem">` no `.hero` do `sobre.html`, o smoke o nomeia `hero__nota` pela camada e confere a regra depois do `.hero__text`, a linha do HTML, o Ctrl+Z dos dois arquivos e o aviso de nome usado pelo título do painel.

### Fix
- Duplo clique numa camada logo depois de arrastá-la não abre o campo de nome.

## 0.18.0 · 2026-11-05

### Added
- Aba Componentes no painel esquerdo: os básicos (seção, bloco, título, texto, link, botão, imagem, lista) e os componentes do seu CSS (comentário de uma linha acima de `.bloco` na seção `/* componentes */`, ou com `vars:` fora dela), com a nota do comentário e, no título, as variáveis e o arquivo:linha. Clicar insere dentro do selecionado (no fim) ou, se ele é texto, logo depois; o novo aparece na hora em todos os quadros da página e fica selecionado. O arquivo ganha só as linhas do novo, na indentação dos irmãos; Ctrl+Z desfaz.
- O componente entra como a 1ª instância dele nas páginas, do jeito que está escrito (com modificador e `style=""`, se ela tiver). Componente sem instância não aparece.
- `npm run smoke -- <pasta> --insert`: põe um `p` e o 1º componente depois do texto selecionado, pela aba, e confere as linhas novas, a seleção e o Ctrl+Z.

## 0.17.0 · 2026-11-05

### Added
- Um elemento que nenhuma regra nomeia (sem classe nem id, como um `<main>`) passa a ser editável no painel de estilo: o valor vai para o `style=""` dele, uma linha do `.html`, e o quadro mostra o valor na hora (~15 ms; a recarga do disco troca atrás) e sem onda. `style=""` é a 1ª opção do `em` nesses elementos e fica escolhível nos outros; a etiqueta "definido aqui" marca o que está no atributo. Arrastar no número mostra ao vivo e grava ao soltar, como numa regra; campo vazio tira a propriedade e um `style` vazio some. Ctrl+Z desfaz.
- `npm run smoke -- <pasta> --panel` também digita e arrasta um preenchimento no `style=""` do 1º filho do `<body>` sem classe nem id e confere uma linha no `.html`, o quadro e a ausência de onda.

### Changed
- Regras só de tag ou `*` (o reset, a tipografia) não são mais o alvo padrão do painel: valem para todo elemento. Continuam no `em`.

## 0.16.1 · 2026-11-05

### Fix
- Reordenar nas Camadas não espera mais a página recarregar: a camada e o quadro mudam em ~35 ms depois de soltar (antes, ~330 ms com a linha de volta no lugar antigo). A recarga do disco chega por trás com o mesmo resultado.
- Ctrl+Z logo depois de soltar uma camada ou gravar pelo painel desfazia nada ("Nada para desfazer") se viesse antes de o app ver a mudança no disco; agora a gravação do próprio app entra no desfazer na hora.

## 0.16.0 · 2026-11-05

### Added
- Arrastar uma camada reordena o HTML: soltando no quarto de cima de uma linha, ela vai antes; no de baixo, depois (numa camada aberta, vira o primeiro filho); no meio, entra no fim dela. Uma linha azul marca o lugar, a camada de destino fica contornada e o elemento pai aparece contornado na página. O arquivo muda só nas linhas do elemento (leva junto o comentário de cima), o quadro troca sem piscar e sem onda, a seleção vai para o elemento movido e Ctrl+Z desfaz.
- O que o navegador não aceitaria (`<div>` ou `<p>` dentro de `<p>`), um elemento que o JS da página mudou ou um nó que não está escrito no arquivo (`<tbody>` implícito) não mexe no arquivo: o aviso sobre o canvas e o título da camada dizem por quê. O `<body>` não se arrasta.
- `npm run smoke -- <pasta> --move`: arrasta o `li` de mais linhas para baixo do seguinte e confere a troca dos dois blocos no arquivo, a seleção, o Ctrl+Z e a recusa de um bloco dentro de um `<p>`.

## 0.15.0 · 2026-11-05

### Added
- Aba Camadas no painel esquerdo: a árvore da página selecionada (`tag .classe`, com guias por nível), como no desenho. Clicar numa camada seleciona o elemento no canvas; selecionar no canvas abre os pais da camada e rola até ela; passar o ponteiro numa camada contorna o elemento na página; a seta fecha e abre sem mudar a seleção. A árvore acompanha a página quando o HTML muda (você ou a IA). Sem seleção, ela fica vazia; o rótulo do quadro seleciona o `body`.
- Abas Camadas · Componentes · Bibliotecas no topo do painel esquerdo (as duas últimas ainda desligadas) e a página da seleção marcada na lista de Páginas.

### Fix
- `npm run smoke -- … --undo` seguia antes de o quadro trocar para a versão desfeita (contava o iframe que carrega atrás); agora espera o da frente.

## 0.14.0 · 2026-11-05

### Added
- Base para editar o HTML (ainda sem tela): achar no arquivo o elemento selecionado, mover, inserir, mudar atributo e uma propriedade do `style=""`, trocando só as linhas do elemento. Um elemento movido leva o comentário de cima (`<!-- header -->`) e toma a indentação dos vizinhos novos; mover e voltar devolve o arquivo idêntico. Recusa o que o navegador desmontaria (`<div>` dentro de `<p>`).

## 0.13.0 · 2026-11-05

### Added
- Ctrl+Z desfaz a última mudança nos arquivos do projeto, seja sua pelo painel ou da IA; Ctrl+Shift+Z refaz. Mudanças em vários arquivos com até 1 s entre elas (o lote que a IA grava numa resposta) voltam juntas. Um aviso curto acima da barra de modos diz o que voltou. Se o arquivo mudou depois daquele passo, nada é desfeito e o aviso diz qual arquivo. Dentro de um campo do painel, Ctrl+Z continua sendo o do campo.
- `npm run smoke -- <pasta> --undo`: grava pelo painel, grava a página "como a IA" 1,5 s depois e confere Ctrl+Z, Ctrl+Z e Ctrl+Shift+Z arquivo por arquivo, sem onda.

## 0.12.0 · 2026-11-05

### Added
- Arrastar para o lado o ícone de um campo (↕ ↔ do preenchimento) ou o nome dele (Gap, Margem, Peso, Tamanho, Linha) muda o número na hora, como no Figma: o quadro mostra o valor enquanto você arrasta e o arquivo só é gravado ao soltar, numa linha. Passos de 0,25rem no espaço, 1px no tamanho do texto, 100 no peso; Shift anda 10 vezes mais.

### Changed
- A onda não passa mais quando é você quem muda pelo painel: ela fica só para quando a IA mexe ou confere, para você saber que não é hora de mexer junto.

### Fix
- Depois de um valor recusado no ↕ ou no ↔, o campo voltava com o preenchimento inteiro (`0.5rem 0.75rem`) em vez do lado dele.

## 0.11.0 · 2026-11-05

### Added
- Painel de estilo à direita, a primeira edição: com um elemento selecionado, ele mostra a regra em que grava (padrão: a classe BEM mais específica, trocável em `em`), com `arquivo:linha`, e os campos de tamanho, peso, entrelinha e cor do texto, gap, preenchimento (↕ e ↔) e margem. Enter grava, Esc desfaz o que foi digitado. O CSS muda só naquela declaração da regra base, e o quadro acompanha sem piscar.
- Cada campo tem a etiqueta de origem: azul quando o valor está definido na regra, âmbar quando vem de outra regra ou de um ancestral (o título diz de onde), sem cor quando não há valor (o computado aparece de dica). `var(--x)` aparece como `--x` e se digita assim.
- Valor que não é uma declaração só (`1rem; color: red`) não grava: o campo fica vermelho e diz por quê. Regra fora de um `.css` do projeto (num `<style>`, de outro site) fica só para leitura.
- O seletor de breakpoint aparece desligado, com a largura do quadro marcada: por enquanto o painel grava só na regra base.
- `npm run smoke -- <pasta> --panel`: digita um padding no painel numa cópia da pasta e confere que o arquivo mudou em uma linha e que o quadro aplicou.

## 0.10.3 · 2026-11-05

### Changed
- Menos paradas até o elemento: o 1º clique na página já pega o filho do quadro, como no Figma (o quadro, o `body`, se seleciona clicando no rótulo `1440 index.html`), e invólucro com a mesma caixa do pai não é parada ao descer nem ao subir com Esc. Na Home do jott, um item da lista caiu de 8 para 6 cliques (`div.window` = `body` some da cadeia).

## 0.10.2 · 2026-11-05

### Changed
- A seleção marca como no Figma: contorno de 1 px e, em vez das faixas coloridas de margem e preenchimento, um tracinho azul no meio de cada padding e um tracinho magenta no meio de cada `gap` entre os filhos (flex e grid). A margem não é mais desenhada; o MCP `selection` continua dando o valor.

## 0.10.1 · 2026-11-05

### Fix
- Clicar rápido desce na seleção como no Figma: cada clique a mais da série entra um nível, já ao apertar o botão. Antes só o 2º clique (o `dblclick`) descia, e a partir do 3º a série travava.

## 0.10.0 · 2026-11-05

### Added
- Seleção no canvas, na ordem do Figma: o clique seleciona o quadro (o `body` da página); com algo selecionado no quadro, o clique pega o elemento sob o cursor na mesma profundidade; o duplo clique desce um nível em direção ao cursor; Ctrl+clique vai direto ao elemento mais fundo; Esc sobe um nível e, no quadro, limpa. Clique fora das páginas limpa.
- O selecionado ganha contorno no acento, a margem em ocre e o preenchimento em verde (em px da página, acompanham o zoom) e a etiqueta `seletor · L × A`. Página que rola por dentro continua rolando com a roda.
- Barra de modo embaixo do canvas: `Selecionar V` (padrão) e `Usar P`. No Usar, cliques e hover vão para a página, os quadros ganham contorno `acento-2` e a seleção fica escondida (e guardada).
- MCP `selection`: o que você selecionou (página, largura, elemento, caixa com padding e margem, um seletor que pega só ele) e as regras dele, como no `rules`. Sem seleção: `nothing selected on the canvas`.
- `npm run smoke` confere a ordem da seleção com clique de verdade, a caixa contra um render fora da tela, o `selection` pelo socket de controle, o `P`/`V` e que a seleção sobrevive à recarga do HTML.

### Changed
- `matchedRules` devolve grupos estruturados (`{count, groups}`: origem, condições, seletor, `arquivo:linha`, declarações com quem vence); o texto do `rules` é montado no MCP e não mudou.

## 0.9.2 · 2026-11-05

### Fix
- MCP `open` resolve links simbólicos antes de conferir a pasta: um link para a pasta pessoal também é recusado, e o app abre o caminho real.

## 0.9.1 · 2026-11-05

### Fix
- MCP `open` recusa a pasta pessoal, `/` e pasta sem nenhum `.html`: o servidor do projeto expõe a pasta aberta em `127.0.0.1`.

## 0.9.0 · 2026-11-05

### Added
- `check` acusa `overlap`: elemento posicionado (`absolute`, `fixed`, `sticky`) por cima de um link, botão ou campo. Usa o teste de clique do próprio navegador em 5 pontos do controle, então empilhamento e `pointer-events` contam como num clique. Na Home do jott sem o `padding-right` do cabeçalho, acusa o ⋯ coberto pelos controles da janela a 1024.
- `screenshot {clip: "x y w h"}`: só aquela área, em px da página, sem mexer no viewport. Área que passa da página é cortada nela, com aviso.
- MCP `open {folder}`: o app aberto passa a mostrar outra pasta na mesma janela (o canvas recarrega); caminho relativo vale a partir de onde o MCP roda. Pasta que não existe volta como erro.

### Fix
- `screenshot` com `maxHeight` não muda mais o layout de página que segue o `vh`: a página é montada na própria altura e só a captura é cortada.

## 0.8.0 · 2026-11-05

### Added
- A onda: uma faixa diagonal do acento passa pelo quadro quando um arquivo dele muda e enquanto o MCP trabalha sobre aquela página (`screenshot`, `compare`, `tree`, `rules`, `check`, `show`). Quadros mais à direita entram depois, como uma onda só pelo canvas; cada um mostra ao menos uma passada inteira. Com `prefers-reduced-motion`, vira um brilho que acende e apaga, sem movimento.
- O quadro fica com `data-busy` enquanto a onda dura; a resposta do `screenshot` diz em que quadros ela passou (`wave on the canvas: index.html 1440`). Largura que não está no canvas marca todos os quadros da página.
- `npm run smoke -- <pasta> --edit <arquivo>` confere que a onda marca só os quadros afetados e termina sozinha, e grava `smoke-onda.png`.

## 0.7.1 · 2026-11-04

### Changed
- Acento do ydem passa a ser o cobalto (`#2e61d9`), decidido no `design/ydem-ui.pen`: o anel de foco do editor muda de roxo para cobalto.

## 0.7.0 · 2026-11-04

### Added
- Imagem de referência no canvas: `<figure class="ref" data-src="img/ref/home.png" data-x="2012" data-y="0">` no `.canvas.html` põe a imagem (export do Figma, print) no lugar, em tamanho real, com o rótulo `ref`. Entra no enquadramento do `F` e recarrega quando o arquivo muda. Caminho fora do projeto ou arquivo que não existe vira aviso com a linha.
- MCP `compare {page, width, image, fuzz?}`: renderiza a página e conta os pixels diferentes da imagem, sem tolerância e com `fuzz` (padrão 10 %), mais o mapa (página clara, diferenças em vermelho). Tamanhos diferentes: compara a interseção a partir do canto e avisa. Mesmos números do `magick compare -fuzz` (Home do jott × Figma: 7,46 % / 1,25 % / 0,50 %).
- `project_info` lista as referências do canvas.

## 0.6.2 · 2026-11-04

### Fix
- Arrastar o canvas com espaço e o pan pela roda ficam fluidos em página pesada: o plano do canvas é sempre uma camada própria e só se redesenha 150 ms depois de um zoom, para voltar nítido. Na `jott-home`: pan de 54 para 239 fps, arrasto de 58 para 146 quadros/s.
- `npm run smoke -- <pasta> --fps` mede também o arrasto com espaço (entrada real) e confere que nada fica selecionado.

## 0.6.1 · 2026-11-04

### Fix
- Mudança gravada não pisca mais no quadro. CSS: só as regras que mudaram são trocadas na folha aberta (fontes e máscaras das outras não recarregam) e as transições da página ficam suspensas durante a troca, então a cor nova entra de uma vez em vez de animar. HTML: a versão nova carrega atrás da atual, com a rolagem já restaurada, e assume o lugar quando está pintada.
- `npm run smoke -- <pasta> --edit <arquivo>` conta os quadros pintados entre o antes e o depois de cada página e falha se houver algum.

## 0.6.0 · 2026-11-04

### Changed
- O editor ganhou a cara da base D do `design/ydem-ui.pen`: janela sem moldura com barra própria (nome do app, pasta aberta e os três botões da janela, que mostram o símbolo ao passar o mouse), lista de páginas à esquerda, canvas como uma janela de cantos arredondados por cima do chrome e, à direita, a área do painel com o zoom atual. Segue o tema claro/escuro do sistema.
- Rótulo do quadro em Geist Mono: largura em destaque, página ao lado; o quadro ganha um contorno fino. Geist e Geist Mono vêm dentro do app.
- Clicar numa página da lista enquadra as larguras dela (o mesmo enquadramento do `show` do MCP).

## 0.5.0 · 2026-11-04

### Changed
- O app agora se chama `ydem` (era `risco`): título da janela, socket do MCP em `$XDG_RUNTIME_DIR/ydem/control.sock` e servidor MCP registrado como `ydem` (`claude mcp add --scope user ydem -- node <repo>/src/mcp/server.js`).

## 0.4.1 · 2026-11-04

### Fix
- `check` não acusa mais `text-clipped` em texto cortado de lado que termina em reticências (`text-overflow: ellipsis`): o corte foi pedido pela página. Corte sem reticências e corte vertical continuam sendo problema.

## 0.4.0 · 2026-11-04

### New
- Ferramenta MCP `rules {page, width, selector}`: as regras de CSS que pegam o elemento naquela largura, da que vence para a que perde, cada uma com `arquivo:linha` e o `@media`/`@supports`/`@container` em volta. Declaração que não vale diz quem a vence (`loses to .card--destaque (styles.css:77)`), inclusive em parte (`partly overridden by …: font-size`). Inclui o `style=""` do elemento e, no fim, a cor e a fonte herdadas que chegam até ele. Os padrões do navegador ficam de fora.
- Núcleo `css-edit` (ainda sem uso pelo app; é a base do painel de estilo da fase 2): muda, cria ou remove uma declaração de um seletor, dentro ou fora de um `@media`, sem mexer em mais nada do arquivo. `@media` novo nasce logo abaixo do bloco do seletor.

## 0.3.1 · 2026-11-04

### Fix
- A pasta do socket do MCP (e do `app.log`) só é aceita se for uma pasta de verdade, do próprio usuário e com permissão 700. Sem `XDG_RUNTIME_DIR`, ela vai para `<tmp>/<productName>-<uid>`, não para uma pasta compartilhada que outro usuário poderia criar antes.

## 0.3.0 · 2026-11-04

### New
- MCP com 6 ferramentas só de leitura para a IA ver e conferir o projeto aberto: `project_info` (pasta, páginas, quadros, avisos do `.canvas.html`), `screenshot` (PNG da página inteira, ou de um elemento, em qualquer largura), `tree` (árvore com caixa e texto, uma linha por elemento), `check` (estouro horizontal, elemento fora do pai, texto cortado, elemento com conteúdo e tamanho 0, imagem quebrada, 404, erro de console e imagem que não carregou, nas 5 larguras), `tokens` (custom properties do `:root` e de `[data-*]` com arquivo:linha) e `show` (o canvas enquadra a página ou só uma largura dela).
- Com o app fechado, a primeira chamada do MCP abre o app na pasta da sessão do Claude.
- A página renderizada para o MCP não tem barra de rolagem e passa por uma rolagem inteira antes da captura, então conteúdo que aparece ao rolar (reveal) entra na imagem.
- `--hidden` abre o app sem janela visível (testes).

## 0.2.0 · 2026-11-03

### New
- A janela virou um canvas com vários quadros vivos: cada página em uma ou mais larguras lado a lado, lidas do `.canvas.html` na raiz do projeto (`<section class="frame" data-src="index.html" data-widths="1440 768 360" data-x="0" data-y="0">`). Sem esse arquivo, um quadro de 1440 por página da raiz, em linha.
- Pan com dois dedos, roda ou espaço + arrastar; zoom com Ctrl + roda ou pinça, ancorado no cursor; `F` enquadra tudo. O canvas abre enquadrado.
- O quadro mostra a página inteira. Página cuja altura depende da janela (`100vh`) fica com 900 px e rola por dentro, como no navegador; o rótulo avisa ("rola por dentro").
- Gravar um arquivo atualiza só os quadros que o usam (a página, ou o CSS/imagem/JS que ela carregou). Gravar o `.canvas.html` refaz o canvas sem recarregar os quadros que continuam.

## 0.1.1 · 2026-11-03

### Fix
- O servidor local recusa pedidos com `Host` diferente de `127.0.0.1:<porta>`: uma página aberta no navegador não consegue ler o projeto por DNS rebinding.

## 0.1.0 · 2026-11-03

### New
- Abrir uma pasta de site e ver a página inicial viva num quadro de 1440: `npm run dev -- <pasta>` (ou `npm start -- <pasta>` com o editor buildado). Sem pasta, o app pergunta qual abrir.
- Gravar um `.css` atualiza o quadro na hora, sem recarregar a página; gravar outro arquivo recarrega o quadro e mantém a rolagem.
