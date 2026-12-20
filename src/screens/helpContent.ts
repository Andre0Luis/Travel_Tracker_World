import type { Lang } from '../i18n'

export interface HelpSection {
  id: string
  icon: 'plus' | 'route' | 'mountain' | 'image' | 'play' | 'upload' | 'share' | 'user' | 'info'
  title: string
  steps: string[]
}

export interface HelpContent {
  title: string
  intro: string
  quick: string
  quickSteps: string[]
  faqTitle: string
  faq: [string, string][]
  sections: HelpSection[]
}

const pt: HelpContent = {
  title: 'Ajuda e como usar',
  intro: 'Tudo o que dá para fazer no Travel Tracker World, passo a passo. Em qualquer tela, passe o mouse ou segure o dedo num botão para ver o que ele faz.',
  quick: 'Seu primeiro vídeo em 1 minuto',
  quickSteps: [
    'Na tela inicial, toque em Nova viagem.',
    'Busque a primeira cidade ou montanha e toque no resultado. Repita para cada parada.',
    'Entre as paradas, escolha o transporte (avião, carro, ônibus, barco...).',
    'Toque em Ver animação para assistir.',
    'Toque em Exportar vídeo e depois em Compartilhar ou Baixar.',
  ],
  sections: [
    {
      id: 'paradas',
      icon: 'plus',
      title: 'Montar o roteiro',
      steps: [
        'Busque cidades, países, montanhas e vulcões pela caixa de busca. Também funciona com coordenadas, como "-25.25, -48.81".',
        'Se a lista não aparecer enquanto você digita, aperte Enter ou toque em Buscar.',
        'Mude a ordem com as setas ou arrastando o cartão da parada. Use Ordenar por data ou Inverter roteiro para reorganizar tudo de uma vez.',
        'Coloque a data de chegada em cada parada. Ela aparece no vídeo e na contagem regressiva da tela inicial.',
        'Para renomear a viagem, toque no nome dela no cartão da tela inicial ou no topo do editor.',
      ],
    },
    {
      id: 'rotas',
      icon: 'route',
      title: 'Transportes e rotas',
      steps: [
        'Cada trecho tem um transporte. Ele muda o veículo e o jeito da linha no vídeo.',
        'Carro, van, ônibus, bicicleta e a pé seguem a estrada ou a trilha de verdade quando "Seguir a estrada" está ligado.',
        'Avião e barco fazem uma curva leve. Arraste o ponto branco no mapa do editor para curvar mais, menos ou para o outro lado.',
        'Quer linha reta? Toque em Curva no trecho para trocar por Reta.',
      ],
    },
    {
      id: 'montanhas',
      icon: 'mountain',
      title: 'Montanhas e relevo',
      steps: [
        'Picos e vulcões encontrados na busca já entram como montanha. Para marcar qualquer parada, toque em Montanha.',
        'A altitude é preenchida sozinha quando possível. Você pode corrigir o valor em metros.',
        'Com o Relevo 3D ligado (na prévia, aba Mapa), a câmera inclina e dá uma volta em torno do pico.',
        'Em Zoom nos lugares, escolha Perto ou Bem perto para chegar mais perto e dar uma volta maior.',
        'Veja todas as montanhas que você já subiu em Minhas montanhas, na tela inicial.',
      ],
    },
    {
      id: 'fotos',
      icon: 'image',
      title: 'Fotos, vídeos e legendas',
      steps: [
        'Cada parada aceita até 3 fotos ou 1 vídeo. Vídeos longos são cortados em 10 segundos.',
        'Eles aparecem no vídeo quando o veículo chega, antes de seguir viagem.',
        'Escreva uma legenda curta na parada, como "cume às 6h". Ela aparece no vídeo.',
        'Em Tempo parado, escolha Rápida, Normal ou Longa para cada lugar.',
        'Fotos e vídeos ficam só no seu aparelho.',
      ],
    },
    {
      id: 'video',
      icon: 'play',
      title: 'Prévia e exportar o vídeo',
      steps: [
        'Na prévia, as abas Mapa, Cor, Velocidade e Formato mudam o vídeo na hora.',
        'Mapas: Claro, Escuro, Colorido e Satélite. A velocidade tem botões prontos e uma barra para ajuste fino.',
        'Formato vertical (9:16) para Stories, Reels e TikTok, ou quadrado (1:1) para o feed.',
        'Exportar gera um MP4 em 30 fps, em 1080p ou 2K. Deixe a aba aberta até terminar.',
        'No computador: espaço pausa, as setas avançam ou voltam e R recomeça.',
      ],
    },
    {
      id: 'google',
      icon: 'upload',
      title: 'Importar do Google Maps',
      steps: [
        'Android: Configurações > Local > Serviços de localização > Linha do tempo > Exportar dados da Linha do tempo.',
        'iPhone: app Google Maps > foto do perfil > Sua Linha do tempo > ⋯ > Configurações de local e privacidade > Exportar dados da Linha do tempo.',
        'Também funciona com o arquivo antigo do Google Takeout (.json ou .zip).',
        'Em Importar do Google Maps, escolha o arquivo. O app acha sua cidade de casa e sugere as viagens.',
        'Use os filtros para escolher o que entra, junte ou separe viagens e toque em Importar.',
        'O arquivo é lido no seu aparelho e não é enviado para lugar nenhum.',
      ],
    },
    {
      id: 'compartilhar',
      icon: 'share',
      title: 'Compartilhar',
      steps: [
        'Link: envia o roteiro para um amigo, que abre a viagem pronta no celular dele (sem as fotos).',
        'Pôster: gera uma imagem do roteiro com mapa, paradas e números.',
        'GPX: baixa a rota para usar no Strava, Wikiloc, Google Earth ou relógio GPS.',
        'Assistentes de IA (como o ChatGPT) podem montar um link pronto. Use o botão "Criar com IA" na tela inicial.',
      ],
    },
    {
      id: 'conta',
      icon: 'user',
      title: 'Conta, backup e app',
      steps: [
        'Sem conta, tudo fica salvo no navegador deste aparelho.',
        'Entrando com Google ou e-mail, suas viagens sincronizam entre aparelhos.',
        'Para guardar uma cópia, use Salvar backup no fim da tela inicial. Restaurar backup traz as viagens de volta.',
        'Instale como app pelo botão Instalar app, ou em Compartilhar > Adicionar à Tela de Início no iPhone.',
      ],
    },
  ],
  faqTitle: 'Problemas comuns',
  faq: [
    ['Não vejo as novidades.', 'O app guarda a versão anterior para funcionar sem internet. Recarregue a página duas vezes.'],
    ['A busca não mostra resultados.', 'Aperte Enter ou toque em Buscar. Se o serviço principal estiver fora, o app usa outro na hora.'],
    ['O login com Google falhou dentro de outro app.', 'Abra o site no Chrome ou no Safari e tente de novo.'],
    ['A exportação está lenta.', 'Use 1080p e deixe a tela ligada com a aba aberta. Vídeos com muitas fotos demoram mais.'],
    ['O mapa ficou sem estrada num trecho.', 'Algumas rotas não são encontradas. A linha vira curva e você pode tentar de novo depois.'],
  ],
}

const en: HelpContent = {
  title: 'Help and how to use',
  intro: 'Everything you can do in Travel Tracker World, step by step. On any screen, hover or press and hold a button to see what it does.',
  quick: 'Your first video in 1 minute',
  quickSteps: [
    'On the home screen, tap New trip.',
    'Search for the first city or mountain and tap the result. Repeat for each stop.',
    'Between stops, pick the transport (plane, car, bus, boat...).',
    'Tap Watch animation to see it.',
    'Tap Export video, then Share or Download.',
  ],
  sections: [
    {
      id: 'paradas',
      icon: 'plus',
      title: 'Build the itinerary',
      steps: [
        'Search for cities, countries, mountains and volcanoes. Coordinates like "-25.25, -48.81" work too.',
        "If the list doesn't show up while you type, press Enter or tap Search.",
        'Reorder with the arrows or by dragging the stop card. Sort by date or Reverse trip rearrange everything at once.',
        'Add the arrival date to each stop. It shows in the video and in the countdown on the home screen.',
        'To rename a trip, tap its name on the home screen card or at the top of the editor.',
      ],
    },
    {
      id: 'rotas',
      icon: 'route',
      title: 'Transport and routes',
      steps: [
        'Each leg has a transport. It changes the vehicle and the line in the video.',
        'Car, van, bus, bike and walking follow the real road or trail when "Follow the road" is on.',
        'Plane and boat draw a gentle curve. Drag the white dot on the editor map to bend it more, less or the other way.',
        'Want a straight line? Tap Curved on the leg to switch to Straight.',
      ],
    },
    {
      id: 'montanhas',
      icon: 'mountain',
      title: 'Mountains and relief',
      steps: [
        'Peaks and volcanoes from the search come in as mountains. Tap Mountain to mark any stop.',
        'Altitude is filled in automatically when possible. You can fix the value in meters.',
        'With 3D relief on (preview, Map tab), the camera tilts and circles the peak.',
        'In Zoom on places, choose Close or Very close to get nearer and circle more.',
        "See every mountain you've climbed in My mountains on the home screen.",
      ],
    },
    {
      id: 'fotos',
      icon: 'image',
      title: 'Photos, videos and captions',
      steps: [
        'Each stop takes up to 3 photos or 1 video. Long videos are trimmed to 10 seconds.',
        'They show when the vehicle arrives, before moving on.',
        'Write a short caption on the stop, like "summit at 6 am". It shows in the video.',
        'In time at stop, choose Quick, Normal or Long for each place.',
        'Photos and videos stay on your device.',
      ],
    },
    {
      id: 'video',
      icon: 'play',
      title: 'Preview and export',
      steps: [
        'In the preview, the Map, Color, Speed and Format tabs change the video instantly.',
        'Maps: Light, Dark, Colorful and Satellite. Speed has presets and a slider for fine tuning.',
        'Vertical (9:16) for Stories, Reels and TikTok, or square (1:1) for the feed.',
        'Export creates a 30 fps MP4 in 1080p or 2K. Keep the tab open until it finishes.',
        'On a computer: space pauses, arrows skip and R restarts.',
      ],
    },
    {
      id: 'google',
      icon: 'upload',
      title: 'Import from Google Maps',
      steps: [
        'Android: Settings > Location > Location services > Timeline > Export Timeline data.',
        'iPhone: Google Maps app > profile picture > Your Timeline > ⋯ > Location and privacy settings > Export Timeline data.',
        'The old Google Takeout file (.json or .zip) works too.',
        'In Import from Google Maps, pick the file. The app finds your home city and suggests trips.',
        'Use the filters to choose what goes in, merge or split trips and tap Import.',
        "The file is read on your device and isn't sent anywhere.",
      ],
    },
    {
      id: 'compartilhar',
      icon: 'share',
      title: 'Share',
      steps: [
        'Link: sends the itinerary to a friend, who opens the ready trip on their phone (without photos).',
        'Poster: creates an image of the itinerary with map, stops and numbers.',
        'GPX: downloads the route for Strava, Wikiloc, Google Earth or a GPS watch.',
        'AI assistants (like ChatGPT) can build a ready link. Use the "Create with AI" button on the home screen.',
      ],
    },
    {
      id: 'conta',
      icon: 'user',
      title: 'Account, backup and app',
      steps: [
        'Without an account, everything is saved in this browser.',
        'Signing in with Google or email syncs your trips across devices.',
        'To keep a copy, use Save backup at the bottom of the home screen. Restore backup brings trips back.',
        'Install it as an app with Install app, or Share > Add to Home Screen on iPhone.',
      ],
    },
  ],
  faqTitle: 'Common issues',
  faq: [
    ["I don't see the new features.", 'The app keeps the previous version to work offline. Reload the page twice.'],
    ['Search shows no results.', "Press Enter or tap Search. If the main service is down, the app switches to another one."],
    ['Google sign-in failed inside another app.', 'Open the site in Chrome or Safari and try again.'],
    ['Export is slow.', 'Use 1080p and keep the screen on with the tab open. Videos with many photos take longer.'],
    ['A leg has no road.', "Some routes can't be found. The line becomes a curve and you can try again later."],
  ],
}

const es: HelpContent = {
  title: 'Ayuda y cómo usar',
  intro: 'Todo lo que puedes hacer en Travel Tracker World, paso a paso. En cualquier pantalla, pasa el mouse o mantén pulsado un botón para ver qué hace.',
  quick: 'Tu primer video en 1 minuto',
  quickSteps: [
    'En la pantalla de inicio, toca Nuevo viaje.',
    'Busca la primera ciudad o montaña y toca el resultado. Repite para cada parada.',
    'Entre paradas, elige el transporte (avión, auto, bus, barco...).',
    'Toca Ver animación para verlo.',
    'Toca Exportar video y luego Compartir o Descargar.',
  ],
  sections: [
    {
      id: 'paradas',
      icon: 'plus',
      title: 'Armar el itinerario',
      steps: [
        'Busca ciudades, países, montañas y volcanes. También funcionan coordenadas como "-25.25, -48.81".',
        'Si la lista no aparece mientras escribes, pulsa Enter o toca Buscar.',
        'Cambia el orden con las flechas o arrastrando la tarjeta. Ordenar por fecha o Invertir viaje reorganizan todo de una vez.',
        'Pon la fecha de llegada en cada parada. Aparece en el video y en la cuenta regresiva.',
        'Para renombrar un viaje, toca su nombre en la tarjeta de inicio o arriba en el editor.',
      ],
    },
    {
      id: 'rotas',
      icon: 'route',
      title: 'Transporte y rutas',
      steps: [
        'Cada tramo tiene un transporte. Cambia el vehículo y la línea del video.',
        'Auto, van, bus, bici y a pie siguen la carretera o el sendero real cuando "Seguir la carretera" está activado.',
        'Avión y barco hacen una curva suave. Arrastra el punto blanco del mapa para curvar más, menos o hacia el otro lado.',
        '¿Quieres línea recta? Toca Curva en el tramo para cambiar a Recta.',
      ],
    },
    {
      id: 'montanhas',
      icon: 'mountain',
      title: 'Montañas y relieve',
      steps: [
        'Picos y volcanes de la búsqueda entran como montaña. Toca Montaña para marcar cualquier parada.',
        'La altitud se completa sola cuando es posible. Puedes corregirla en metros.',
        'Con Relieve 3D activado (vista previa, pestaña Mapa), la cámara se inclina y gira alrededor del pico.',
        'En Zoom en los lugares, elige Cerca o Muy cerca para acercarte más y girar más.',
        'Mira todas las montañas que subiste en Mis montañas, en la pantalla de inicio.',
      ],
    },
    {
      id: 'fotos',
      icon: 'image',
      title: 'Fotos, videos y leyendas',
      steps: [
        'Cada parada acepta hasta 3 fotos o 1 video. Los videos largos se cortan a 10 segundos.',
        'Aparecen cuando llega el vehículo, antes de seguir.',
        'Escribe una leyenda corta, como "cumbre a las 6 a. m.". Aparece en el video.',
        'En Tiempo en el lugar, elige Rápida, Normal o Larga para cada lugar.',
        'Las fotos y videos se quedan en tu dispositivo.',
      ],
    },
    {
      id: 'video',
      icon: 'play',
      title: 'Vista previa y exportar',
      steps: [
        'En la vista previa, las pestañas Mapa, Color, Velocidad y Formato cambian el video al instante.',
        'Mapas: Claro, Oscuro, Colorido y Satélite. La velocidad tiene botones y una barra de ajuste fino.',
        'Vertical (9:16) para Stories, Reels y TikTok, o cuadrado (1:1) para el feed.',
        'Exportar genera un MP4 a 30 fps en 1080p o 2K. Deja la pestaña abierta hasta que termine.',
        'En la computadora: espacio pausa, las flechas avanzan o retroceden y R reinicia.',
      ],
    },
    {
      id: 'google',
      icon: 'upload',
      title: 'Importar de Google Maps',
      steps: [
        'Android: Ajustes > Ubicación > Servicios de ubicación > Cronología > Exportar datos de Cronología.',
        'iPhone: app Google Maps > foto de perfil > Tu cronología > ⋯ > Ajustes de ubicación y privacidad > Exportar datos de Cronología.',
        'También funciona el archivo antiguo de Google Takeout (.json o .zip).',
        'En Importar de Google Maps, elige el archivo. La app encuentra tu ciudad y sugiere los viajes.',
        'Usa los filtros, une o separa viajes y toca Importar.',
        'El archivo se lee en tu dispositivo y no se envía a ningún lado.',
      ],
    },
    {
      id: 'compartilhar',
      icon: 'share',
      title: 'Compartir',
      steps: [
        'Enlace: envía el itinerario a un amigo, que abre el viaje listo en su teléfono (sin fotos).',
        'Póster: genera una imagen del itinerario con mapa, paradas y números.',
        'GPX: descarga la ruta para Strava, Wikiloc, Google Earth o un reloj GPS.',
        'Los asistentes de IA (como ChatGPT) pueden armar un enlace listo. Usa el botón "Crear con IA" en la pantalla de inicio.',
      ],
    },
    {
      id: 'conta',
      icon: 'user',
      title: 'Cuenta, copia y app',
      steps: [
        'Sin cuenta, todo se guarda en este navegador.',
        'Si entras con Google o correo, tus viajes se sincronizan entre dispositivos.',
        'Para guardar una copia, usa Guardar copia al final del inicio. Restaurar copia trae los viajes de vuelta.',
        'Instálala como app con Instalar app, o Compartir > Agregar a inicio en iPhone.',
      ],
    },
  ],
  faqTitle: 'Problemas comunes',
  faq: [
    ['No veo las novedades.', 'La app guarda la versión anterior para funcionar sin internet. Recarga la página dos veces.'],
    ['La búsqueda no muestra resultados.', 'Pulsa Enter o toca Buscar. Si el servicio principal está caído, la app usa otro.'],
    ['El inicio de sesión con Google falló dentro de otra app.', 'Abre el sitio en Chrome o Safari e inténtalo de nuevo.'],
    ['La exportación es lenta.', 'Usa 1080p y deja la pantalla encendida con la pestaña abierta.'],
    ['Un tramo quedó sin carretera.', 'Algunas rutas no se encuentran. La línea queda curva y puedes intentarlo más tarde.'],
  ],
}

export const HELP: Record<Lang, HelpContent> = { pt, en, es }
