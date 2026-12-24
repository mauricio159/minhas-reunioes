/** Textos digitados que ainda não foram gravados. */
export const pendentes = new Map<string, { t: ReturnType<typeof setTimeout>; grava: () => void }>();

/** Grava já o que estiver esperando, antes de sair ou fechar a página. */
export function gravarPendentes() {
  for (const p of [...pendentes.values()]) {
    clearTimeout(p.t);
    p.grava();
  }
}
