# ydem

Editor visual em que o arquivo de design é o próprio site: uma pasta de HTML, CSS e JS
puros, mostrada viva num canvas com vários quadros, editada por mim e pela IA ao mesmo
tempo.

Em construção (fase 2).

## Uso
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
