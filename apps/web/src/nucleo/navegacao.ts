import { $ } from "./dom.ts";
import { ui } from "./estado.ts";
import type { Tipo } from "@sprintos/regras";
import type { NomePeriodo, Tela } from "./estado.ts";

let pintar: () => void = () => {};
/** Quem monta a tela se apresenta aqui; assim as telas pedem para redesenhar sem depender da casca. */
export const aoDesenhar = (fn: () => void) => {
  pintar = fn;
};
export const desenhar = () => pintar();

export const ir = (t: Tela, s: typeof ui.sel = null) => {
  ui.tela = t;
  ui.sel = s;
  desenhar();
  window.scrollTo(0, 0);
};

export const escolher = (tipo: Tipo, id: string) => {
  ui.sel = { tipo, id };
  desenhar();
  const p = $(".painel");
  if (p && innerWidth < 900) p.scrollIntoView({ block: "start" });
};

export const escolherPeriodo = (p: NomePeriodo) => {
  ui.periodo = p;
  ui.sel = null;
  desenhar();
};
