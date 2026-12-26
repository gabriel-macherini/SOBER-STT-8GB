# SOBER-STT-8GB

Ditada por voz local para Windows. Pequeno de propósito: um gesto, um modelo, nada para configurar, zero VRAM quando parado. Ajustado para placa de 8 GB.

![Windows](https://img.shields.io/badge/Windows-10%2F11-0078D4?logo=windows&logoColor=white)
![Node](https://img.shields.io/badge/Node-22+-339933?logo=node.js&logoColor=white)
![AutoHotkey](https://img.shields.io/badge/AutoHotkey-v2-334455?logo=autohotkey&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)
![Local](https://img.shields.io/badge/100%25%20local-no%20cloud-blue)

[English](README.md)

Toque duas vezes no **CapsLock** e segure, fale, solte. A fala é transcrita localmente pelo **Qwen3-ASR-1.7B** e colada na janela em foco. Com o modelo quente, a ditada sai em frações de segundo até poucos segundos conforme o tamanho, numa RTX 3070.

## Foco

Quatro restrições moldam tudo aqui.

- Um gesto. Dois toques no CapsLock e segurar, nada para vincular, nada para abrir antes da primeira ditada. O CapsLock continua sendo CapsLock no resto do tempo, e os tempos do gesto são constantes no topo do `voice-tray.ahk` se você quiser ajustar.
- Plug and play. O instalador traz o runtime, o modelo e os binários do backend escolhido (CUDA 12.4, CUDA 13.5 experimental ou Vulkan experimental), não pede permissão de administrador e grava todos os caminhos da máquina no `config.json`, então a pasta pode ir para outro PC.
- Zero VRAM parado. O servidor de ASR sobe sob demanda e morre 60 s depois da última ditada, ou na hora ao sair. É isso que faz uma placa de 8 GB bastar. O preço é o disco: cerca de 2,5 GB de pesos.
- Poucas peças móveis. Um arquivo Node de runner sem dependência de npm, um host PowerShell de gravação persistente, um módulo de ASR (`lib/asr.js`) controlando o `llama-server`, e a transcrição crua colada como veio, sem um segundo modelo para limpeza. Um formatador determinístico pequeno (`lib/numbers.js`) troca números por extenso em português e inglês por algarismos, sem modelo e sem latência extra.

## Comparado com a 1.0.6

A 1.0.6 rodava três modelos (Parakeet TDT v3 + s1-mini + normalizador Qwen3-4B). A 1.2.0 roda um modelo Qwen3-ASR-1.7B mais um formatador determinístico de números em português e inglês.

| | 1.0.6 | 1.2.0 |
|---|---|---|
| Download do instalador | ~5,1 GB | ~3,3 GB |
| Tamanho instalado | ~6,2 GB | ~3,95 GB |
| VRAM ditando (PT / EN) | ~3,6-3,8 GB / ~1,5-1,7 GB | ~3,7 GB / ~3,7 GB |
| Benchmark de 7 clipes PT, total | 71,8 s | 13,1 s (5,5x mais rápido) |
| Benchmark de 7 clipes PT, WER | 21,1% | 18,5% |

A VRAM em português ficou praticamente igual, em inglês aumentou porque um único modelo multilíngue atende os dois idiomas, e parado continua em zero. O disco caiu cerca de 2,3 GB. Metodologia completa nas [notas da 1.2.0](https://github.com/gabriel-macherini/SOBER-STT-8GB/releases/tag/v1.2.0).

## Trade-offs e próximo passo

- Sem formatação de listas por enquanto. Até a 1.0.6 o normalizador Qwen3-4B transformava comandos falados de lista (`list:`, `lista:`) em listas com marcadores. O caminho de transcrição crua do Qwen3-ASR colado desde a 1.0.7 não faz isso, e o formatador determinístico só reescreve números. Aceito: a transcrição local do Qwen3 é muito superior, então perder a montagem de listas por enquanto vale a pena.
- Inglês usa mais VRAM, e isso também vale a pena. A 1.0.6 rodava um modelo menor só para inglês (~1,5-1,7 GB de pico); a 1.2.0 roda o Qwen3-ASR multilíngue para os dois idiomas (~3,7 GB de pico). O ganho de qualidade e velocidade do Qwen3 vale a VRAM extra.
- Próximo passo: streaming. Hoje a transcrição é colada de uma vez quando você solta a tecla. O próximo desenvolvimento transforma a ditada em stream para o texto aparecer enquanto você fala e, depois, se possível, o stream se autoedita e aplica correções conforme avança.

O NVIDIA é o alvo principal: CUDA 12.4 vem por padrão para GTX 10xx até RTX 40xx, e CUDA 13.5 (experimental) é oferecido para RTX 50. Vulkan (experimental) cobre AMD Radeon, Intel Arc e fallback em NVIDIA; está em teste e GPUs integradas Intel não são suportadas oficialmente. O ajuste para 8 GB e os números medidos abaixo são de uma NVIDIA RTX 3070.

## Instalação

Baixe o `SOBER-STT-Setup-*.exe` em [Releases](https://github.com/gabriel-macherini/SOBER-STT-8GB/releases/latest) e execute. O assistente pede uma pasta (padrão `%LocalAppData%\SOBER-STT-8GB`, sem precisar de administrador), ícones/início automático e um idioma de interface, depois checa sua GPU e oferece o backend correspondente, baixando só esse. Ele lista exatamente o que vai baixar: cerca de 3,3 GB com CUDA 12.4, 3,2 GB com CUDA 13.5 (experimental) ou 2,6 GB com Vulkan (experimental), incluindo os ~2,5 GB dos pesos + projetor do Qwen3-ASR; o que já existe é pulado. Rode o instalador de novo quando quiser para trocar de backend: os modelos são compartilhados e mantidos. Nada mais é necessário na máquina de destino, nem Node, nem AutoHotkey, nem clone.

| Precisa de | Mínimo | Observações |
|---|---|---|
| Sistema | Windows 10/11 x64 | O gravador e a colagem são exclusivos do Windows |
| GPU | NVIDIA GTX 10xx / Quadro série P ou mais nova, 6+ GB de VRAM | CUDA 12.4 padrão; RTX 50: CUDA 13.5 (experimental, driver R620+); AMD Radeon / Intel Arc: Vulkan (experimental). GPUs integradas Intel não são oficialmente suportadas |
| Disco | ~4 GB livres | Cerca de 3,3 GB baixados, ~3,95 GB instalados |
| Microfone | Qualquer entrada padrão do Windows | Veja Configurações > Privacidade > Microfone se nada gravar |
| Shell | PowerShell 7 | Cai para o `powershell.exe` 5.1 sozinho |

## Uso

1. Toque duas vezes no **CapsLock** e segure o segundo toque. O overlay mostra as barrinhas do microfone.
2. Fale.
3. Solte. A transcrição é colada onde está o cursor.

As barrinhas carregam a cor da fase: verde gravando, laranja transcrevendo. O Esc cancela uma gravação. O menu da bandeja tem os toggles, idioma, atalhos de pasta, Copiar última transcrição, Exportar diagnóstico, Ajuda e Sair, que libera a VRAM na hora.

## Como funciona

```
CapsLock (app de bandeja em AutoHotkey)
   │  dois toques e segurar → POST /start
   ▼
rec-host.ps1 ── microfone ──► sober-stt.wav (+ nível 0-100 ao vivo)
   │  soltar → POST /stop (assíncrono, devolve {seq} na hora)
   ▼
llama-server (Qwen3-ASR-1.7B + mmproj) ──► transcrição
   │  GET /result?seq=N
   ▼
clipboard + Ctrl+V ──► janela em foco
```

O app de bandeja e o runner Node conversam só por loopback, atrás de um token por inicialização, então uma página web não alcança seu microfone.

- O `/stop` responde na hora e a bandeja consulta o resultado, então o overlay continua se repintando enquanto o servidor de ASR trabalha.
- A gravação pré-aquece o Qwen3-ASR em segundo plano, escondendo a maior parte da carga fria enquanto você fala.
- O modelo faz a transcrição; o único pós-processamento é o formatador determinístico de números, que reescreve frases numéricas e deixa o resto intacto.

## Privacidade

O áudio nunca sai da máquina. A transcrição roda localmente, e o único acesso à rede é o instalador buscando o modelo e os binários uma vez, no Hugging Face e no GitHub. O WAV é apagado depois de cada ditada. A última transcrição fica em `%TEMP%\sober-stt.last.json` a menos que você desligue o `keepLastJson`. A única saída local de diagnóstico são os logs e a exportação descritos abaixo, compartilhados só se você anexar em uma issue.

## Logs e diagnóstico

Os logs locais ficam sempre ligados, em nível info: `%APPDATA%\SOBER-STT-8GB\logs\runner.log` e `tray.log`, com rotação em 1 MB e 3 backups. Cada sessão do runner registra versão, OS, GPU, driver, backend e configuração; falhas incluem o final da saída do `llama-server`. `VOICE_DEBUG=1` adiciona detalhe de depuração. Transcrições, áudio, conteúdo da área de transferência e tokens nunca são gravados.

Quando algo quebra, **Ajuda > Exportar diagnóstico** (ou **Exportar diagnóstico** no menu da bandeja) grava um único `.txt` em `%APPDATA%\SOBER-STT-8GB\exports\` com as versões, `hardware.txt`, `/health` e o final dos logs, copia o caminho para a área de transferência e seleciona o arquivo no Explorer. Anexe esse arquivo a uma [issue no GitHub](https://github.com/gabriel-macherini/SOBER-STT-8GB/issues/new?template=bug_report.yml). Nada é enviado automaticamente e não há telemetria.

## Documentação

| Doc | O que tem |
|---|---|
| [configuração](docs/configuration.md) | chaves do `config.json`, backends de GPU, constantes do overlay, logs e estado |
| [api](docs/api.md) | endpoints de loopback, o token, exemplo em PowerShell |
| [problemas comuns](docs/troubleshooting.md) | nada grava ou cola, logs, exportação de diagnóstico, troca de backend, conflito de porta |
| [build](docs/building.md) | rodar do código, builds portable e instalador, release, CI |
| [máquina de referência](docs/machine-setup.md) | a máquina em que foi ajustado, latências medidas |

## Créditos e licenças

MIT para este repositório. O instalador baixa pesos e binários de terceiros: Qwen3-ASR-1.7B (veja o model card), builds do llama.cpp (MIT). Confira os termos de cada upstream.

## Licença

MIT, veja [LICENSE](LICENSE).
