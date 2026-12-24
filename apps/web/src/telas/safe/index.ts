import type { Projeto } from "@sprintos/regras";
import { h } from "../../nucleo/dom.ts";
import { dependencias } from "./dependencias.ts";
import { features } from "./features.ts";
import { objetivos } from "./objetivos.ts";
import { quadro } from "./quadro.ts";
import { riscos } from "./riscos.ts";

/** Planejamento do PI: objetivos, quadro, features, dependências e riscos. */
export const planoDoPi = (p: Projeto) => [
  objetivos(p),
  quadro(p),
  features(p),
  h("div.dupla.topo-igual", dependencias(p), riscos(p)),
];
