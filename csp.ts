/**
 * Política de segurança de conteúdo: o navegador só carrega scripts do próprio
 * site (e do Google, para o login), e só conversa com os serviços listados.
 * Bloqueia script injetado, iframe malicioso e envio de dados para outro lugar.
 */
const FIREBASE_AUTH = 'https://travel-tracker-world.firebaseapp.com'

export const CSP = [
  "default-src 'self'",
  "script-src 'self' https://apis.google.com https://pagead2.googlesyndication.com https://*.adtrafficquality.google",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tiles.openfreemap.org https://tiles.maps.eox.at https://s3.amazonaws.com https://*.googlesyndication.com https://*.doubleclick.net https://*.adtrafficquality.google https://*.googleusercontent.com",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  [
    "connect-src 'self' blob: data:",
    'https://tiles.openfreemap.org',
    'https://s3.amazonaws.com',
    'https://tiles.maps.eox.at',
    'https://photon.komoot.io',
    'https://nominatim.openstreetmap.org',
    'https://www.wikidata.org',
    'https://api.open-meteo.com',
    'https://routing.openstreetmap.de',
    'https://firestore.googleapis.com',
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://www.googleapis.com',
    'https://pagead2.googlesyndication.com',
    'https://*.adtrafficquality.google',
    FIREBASE_AUTH,
  ].join(' '),
  // 'self': o login do Google usa /__/auth/iframe no próprio site (repassado ao Firebase).
  `frame-src 'self' ${FIREBASE_AUTH} https://accounts.google.com https://apis.google.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.adtrafficquality.google`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

/** Cabeçalhos para quem permite definir (Vercel). */
export const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP + "; frame-ancestors 'none'; upgrade-insecure-requests",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
}
