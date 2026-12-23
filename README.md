# ydem

Editor visual em que o arquivo de design é o próprio site: uma pasta de HTML, CSS e JS
puros, mostrada viva num canvas com vários quadros, editada por mim e pela IA ao mesmo
tempo.

Em construção (fase 2).

## Instalar (Linux)
Baixe o `ydem-linux.AppImage` da [página de releases](https://github.com/Gustavo-Tondin/ydem/releases/latest), dê permissão de execução e abra:

```sh
chmod +x ydem-linux.AppImage
./ydem-linux.AppImage
```

Se não abrir e o terminal falar em FUSE, instale a `libfuse2` (Ubuntu 22.04: `sudo apt install libfuse2`; 24.04: `sudo apt install libfuse2t64`).

O app procura versão nova uma vez por dia e só baixa e troca o arquivo quando você aceita. Para desligar: menu do app, **Check for updates daily**.

MCP pelo AppImage: `claude mcp add --scope user ydem -- /caminho/ydem-linux.AppImage --mcp`.

## Uso (pelo código)
- `npm install`, depois `npm run dev -- <pasta>` (editor no Vite) ou `npm start -- <pasta>` (builda o editor em `dist/` e abre).
- Testes: `npm test` · `node test/mcp-client.js test/fixtures/site-exemplo` · `npm run smoke -- <pasta> --out <dir>`.

## MCP
Registrar uma vez (vale para sessões novas do Claude Code):

```sh
npx vite build   # o MCP abre o app com o editor buildado
claude mcp add --scope user ydem -- node "$PWD/src/mcp/server.js"
```

Sem argumento, o MCP abre no app a pasta em que a sessão do Claude roda (se o app estiver fechado). `node src/mcp/server.js <pasta>` fixa outra. Com o app já aberto, as ferramentas valem para a pasta dele. Socket: `$XDG_RUNTIME_DIR/<productName>/control.sock`; o log do app aberto pelo MCP fica ao lado (`app.log`).

## Licença
GPL-3.0 ou posterior (`LICENSE`). © 2026 Gustavo Tondin.
