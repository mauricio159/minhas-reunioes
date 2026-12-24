import type { Equipe, Membro, Participante, Reuniao } from "./tipos.ts";

const normas = new Map<string, string>();

export const norma = (s?: string | null) => {
  let r = normas.get((s ||= ""));
  if (r === undefined) {
    if (normas.size > 5000) normas.clear();
    normas.set(s, (r = s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, " ")));
  }
  return r;
};

export function pessoa(p: Participante, membros: Membro[]) {
  const e = norma(p.e),
    n = norma(p.n);
  return (
    membros.find((m) => m.email && norma(m.email) === e) ||
    membros.find((m) => norma(m.nome) === n) ||
    (() => {
      const l = membros.filter((m) => {
        const x = norma(m.nome);
        return x && (n.startsWith(x + " ") || x.startsWith(n + " ")) && n;
      });
      return l.length === 1 ? l[0] : null;
    })() ||
    null
  );
}

/** O que uma reunião precisa ter para se saber de quem ela é. */
export type Encontro = Pick<Reuniao, "pessoas"> & Partial<Reuniao>;
export const presentes = (r: Encontro, membros: Membro[]) => [
  ...new Set(
    (r.pessoas || [])
      .filter((p) => p.r !== 3)
      .map((p) => pessoa(p, membros))
      .filter((m) => m != null),
  ),
];

/** Equipe da reunião: a escolhida, ou a que tem mais gente nela (duas pessoas, ou uma em 1:1). "-" = nenhuma.
    Quem está em várias equipes empata: vale a mais antiga, para o site e o app darem a mesma resposta. */
export function equipeDa(r: Encontro, equipes: Equipe[], membros: Membro[]) {
  if (r.equipe === "-") return null;
  if (r.equipe) return equipes.some((e) => e.id === r.equipe) ? r.equipe : null;
  let melhor: string | null = null,
    n = r.tipo === "1:1" ? 0 : 1;
  const emOrdem = [...equipes].sort((a, b) => (a.criado || 0) - (b.criado || 0) || (a.id < b.id ? -1 : 1));
  for (const e of emOrdem) {
    const k = presentes(
      r,
      membros.filter((m) => m.equipe === e.id),
    ).length;
    if (k > n) {
      n = k;
      melhor = e.id;
    }
  }
  return melhor;
}

/** Em 1:1, com quem foi: o escolhido, ou o único da equipe que participou. */
export function membroDa(r: Encontro, membros: Membro[]) {
  if (r.membro) return r.membro === "-" ? null : membros.find((m) => m.id === r.membro) || null;
  if (r.tipo !== "1:1") return null;
  const l = presentes(r, membros);
  return l.length === 1 ? l[0] : null;
}

/** O que há de comum entre os lugares da mesma pessoa em várias equipes. */
export const chavePessoa = (m: Pick<Membro, "id" | "pessoa">) => m.pessoa || m.id;
