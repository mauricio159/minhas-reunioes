export type NomeTema = "auto" | "claro" | "escuro";
const TEMAS: readonly string[] = ["claro", "escuro"];

/** Aparência clara, escura ou igual à do computador. Só esta escolha fica guardada no navegador; nenhum dado da pessoa. */
export const Tema = {
  atual: "auto" as NomeTema,
  usar(v: string | null) {
    this.atual = v && TEMAS.includes(v) ? (v as NomeTema) : "auto";
    if (this.atual === "auto") delete document.documentElement.dataset.tema;
    else document.documentElement.dataset.tema = this.atual;
  },
  escolher(v: string) {
    this.usar(v);
    try {
      localStorage.setItem("tema", this.atual);
    } catch {
      /* vale só até fechar a página */
    }
  },
  restaurar() {
    try {
      this.usar(localStorage.getItem("tema"));
    } catch {
      /* segue o computador */
    }
  },
};
