/**
 * Configuração pública do Firebase (não é segredo: a proteção está nas regras
 * do Firestore e nos domínios autorizados). Pode ser trocada por variáveis
 * VITE_FIREBASE_* no build. Sem apiKey, o app funciona só no aparelho.
 */
const env = import.meta.env
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'travel-tracker-world.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'travel-tracker-world',
  appId: env.VITE_FIREBASE_APP_ID || '1:757030843754:web:7f1ebdde81d49bce4c6113',
}

export const cloudEnabled = !!firebaseConfig.apiKey && !!firebaseConfig.projectId
