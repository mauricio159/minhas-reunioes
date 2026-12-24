import * as Regras from "@sprintos/regras";
import type { Feature, Projeto, Sprint, Tratamento } from "@sprintos/regras";
import { banco } from "../dados.ts";
import { projetoDoCard } from "./sprints.ts";

/** Notas relativas usadas na priorização. */
export const NOTAS = [1, 2, 3, 5, 8, 13, 20];

export const TRATAMENTOS: Record<Tratamento, string> = {
  "": "Sem tratamento",
  resolvido: "Resolvido",
  dono: "Com responsável",
  aceito: "Aceito",
  mitigado: "Mitigado",
};

/** Features do PI, da mais prioritária para a menos. */
export const featuresDe = (p: Projeto) =>
  banco
    .todos("feature")
    .filter((f) => f.projeto === p.id)
    .sort((a, b) => Regras.wsjf(b) - Regras.wsjf(a) || a.criado - b.criado);

export const cardsDaFeature = (f: Feature) => banco.todos("card").filter((c) => c.feature === f.id);

export const dependenciasDe = (p: Projeto) =>
  banco
    .todos("dependencia")
    .filter((d) => d.projeto === p.id)
    .sort((a, b) => Number(!!a.feita) - Number(!!b.feita) || a.ate.localeCompare(b.ate));

/** Riscos do PI; primeiro os que ninguém tratou. */
export const riscosDe = (p: Projeto) =>
  banco
    .todos("risco")
    .filter((r) => r.projeto === p.id)
    .sort((a, b) => Number(!!a.tratamento) - Number(!!b.tratamento) || a.criado - b.criado);

export const iteracoesDe = (p: Projeto) =>
  banco
    .todos("sprint")
    .filter((s) => s.projeto === p.id && banco.um("equipe", s.equipe))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));

/** Quadro do PI: uma coluna por período, uma linha por equipe. */
export function quadroDoPi(p: Projeto) {
  const ss = iteracoesDe(p),
    colunas = [...new Map(ss.map((s) => [s.inicio, s])).values()],
    equipes = [...new Set(ss.map((s) => s.equipe))].map((id) => banco.um("equipe", id)).filter((e) => e !== null),
    fs = featuresDe(p);
  const celula = (equipe: string, inicio: string): { s: Sprint; fs: Feature[] } | null => {
    const s = ss.find((x) => x.equipe === equipe && x.inicio === inicio);
    return s ? { s, fs: fs.filter((f) => f.sprint === s.id) } : null;
  };
  return { colunas, equipes, celula, semLugar: fs.filter((f) => !banco.um("sprint", f.sprint)) };
}

/** Features que podem receber um card deste projeto. */
export const featuresDoCard = (c: Parameters<typeof projetoDoCard>[0]) => {
  const p = projetoDoCard(c);
  return p?.modelo === "safe" ? featuresDe(p) : [];
};
