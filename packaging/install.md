## Instalar

Baixe o **`ydem-linux.AppImage`**, dê permissão de execução e abra:

```sh
chmod +x ydem-linux.AppImage
./ydem-linux.AppImage
```

Se não abrir e o terminal falar em FUSE, falta a `libfuse2`: `sudo apt install libfuse2` no Ubuntu 22.04, `sudo apt install libfuse2t64` no 24.04.

O app procura versão nova uma vez por dia e só troca o próprio arquivo quando você aceita (menu do app, **Check for updates daily**, para desligar). O `latest-linux.yml` serve a essa busca, não é para baixar.
