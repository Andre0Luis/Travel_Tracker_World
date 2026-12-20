# Travel Tracker World

**Every Second Counts.** Transforme uma viagem em um vídeo curto do trajeto no mapa, pronto para Stories, Reels e TikTok.

App web (PWA) em português, inglês e espanhol. Tudo roda no navegador: viagens, fotos e vídeos ficam no aparelho (IndexedDB), sem servidor.

## O que já faz

- **Minhas viagens:** lista com miniatura do roteiro, editar, duplicar, apagar, backup em JSON.
- **Editor:** busca de cidades (Photon/OpenStreetMap), ordenar paradas (arrastar ou setas), data por parada, transporte por trecho (avião, carro, van, trem, ônibus, barco, bicicleta, a pé), foto ou vídeo curto (até 10 s) por destino com a data do arquivo.
- **Animação:** câmera segue o veículo, afasta nos trechos longos e mostra a rota inteira no fim; avião em rota de grande círculo, os demais em curva suave; veículos isométricos em 4 diagonais com balanço, rodas/hélice e sombra animados no código (a sombra se afasta quando o avião sobe); nome da cidade e selo de data em cada parada; marca d’água.
- **Prévia e estilo:** mapa claro, escuro ou colorido (OpenFreeMap), cor da rota, velocidade, formato 9:16 ou 1:1.
- **Exportar vídeo:** MP4 H.264 de 1080p até 2K (1440×2560), 30 ou 60 fps, gerado quadro a quadro com WebCodecs (nenhum quadro perdido, mesmo em aparelho lento). Sem WebCodecs, grava em tempo real com MediaRecorder (1080p30). Compartilhar nativo ou baixar.

## Desenvolvimento

```bash
npm install
npm run dev      # servidor local
npm test         # testes (Vitest)
npm run build    # build de produção em dist/
```

Stack: React + TypeScript + Vite, MapLibre GL, mediabunny (MP4/WebCodecs), idb, exifr, vite-plugin-pwa.

```
src/
  anim/      linha do tempo, estado por quadro, desenho por cima do mapa, sprites
  export/    exportação MP4 quadro a quadro
  geo/       distâncias, grande círculo, curvas, busca de lugares
  map/       criação do mapa, estilos do OpenFreeMap
  i18n/      pt, en, es
  screens/   telas
  storage/   IndexedDB, backup, importação de fotos e vídeos
```

## Publicação

O workflow `.github/workflows/deploy.yml` roda testes e build em cada PR e publica no GitHub Pages a cada push na `main`. Na primeira vez, ative em **Settings › Pages › Source: GitHub Actions**.

## Créditos

- Mapas © [OpenFreeMap](https://openfreemap.org) © OpenMapTiles © colaboradores do [OpenStreetMap](https://www.openstreetmap.org/copyright).
- Busca de lugares: [Photon](https://photon.komoot.io) (komoot), dados OpenStreetMap.
- Ícones de transporte da interface: [Lucide](https://lucide.dev) (ISC).
- Veículos isométricos e identidade visual: Travel Tracker World.

## Contas e nuvem (opcional)

- Login (Google, e-mail e visitante anônimo) e banco no Firebase, projeto `travel-tracker-world`.
- A chave pública do app web entra no build pela variável `VITE_FIREBASE_API_KEY` (variável do repositório no GitHub Actions e variável de ambiente na Vercel). Sem ela, o app funciona só no aparelho.
- Regras do Firestore em `firestore.rules`: cada pessoa só lê e grava os próprios dados; o painel de admin só lê contagens e exige um documento `admins/{uid}` criado à mão no console.
- Cabeçalhos de segurança: `csp.ts` (CSP como `<meta>` no build) e `vercel.json` (gerado com `npx tsx scripts/vercel-json.ts`).
