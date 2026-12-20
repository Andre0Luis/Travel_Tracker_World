/** Garante que Plus Jakarta Sans e Inter estejam prontas antes de desenhar texto no canvas. */
export async function ensureFonts(): Promise<void> {
  try {
    await Promise.all(
      ["800 32px 'Plus Jakarta Sans'", "700 32px 'Plus Jakarta Sans'", '600 20px Inter', '400 20px Inter'].map((f) => document.fonts.load(f)),
    )
  } catch {
    /* segue com a fonte do sistema */
  }
}
