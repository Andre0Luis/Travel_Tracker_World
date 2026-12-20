/**
 * Configuração pública do Firebase (não é segredo: a proteção está nas regras
 * do Firestore e nos domínios autorizados). Pode ser trocada por variáveis
 * VITE_FIREBASE_* no build. Sem apiKey, o app funciona só no aparelho.
 */
const env = import.meta.env

/**
 * Na Vercel o login passa pelo próprio site (/__/auth é repassado ao Firebase),
 * para o login por redirecionamento funcionar em navegadores que bloqueiam
 * cookies de outros sites (Safari, navegadores dentro de apps).
 */
/** Endereço oficial do app (o mesmo do link do rodapé). Os links das IAs sempre apontam para cá. */
export const SITE_URL = 'https://travel-tracker-world.vercel.app/'

export const PROXIED_AUTH_HOSTS = ['travel-tracker-world.vercel.app']
export function authDomainFor(host: string): string {
  return PROXIED_AUTH_HOSTS.includes(host) ? host : 'travel-tracker-world.firebaseapp.com'
}
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || authDomainFor(typeof location === 'undefined' ? '' : location.host),
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'travel-tracker-world',
  appId: env.VITE_FIREBASE_APP_ID || '1:757030843754:web:7f1ebdde81d49bce4c6113',
}

export const cloudEnabled = !!firebaseConfig.apiKey && !!firebaseConfig.projectId
