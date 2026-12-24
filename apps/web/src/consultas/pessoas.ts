import * as Regras from "@sprintos/regras";
import { banco } from "../dados.ts";
import type { Alocacao, Ausencia, Dia, Equipe, Membro, Sprint } from "@sprintos/regras";

/** Uma pessoa e o lugar dela em cada equipe. */
export interface Pessoa {
  chave: string;
  nome: string;
  email: string;
  lugares: Membro[];
}

/** Todas as pessoas, cada uma uma vez só, com os lugares ativos primeiro. */
export function pessoas(): Pessoa[] {
  const m = new Map<string, Membro[]>();
  for (const x of banco.todos("membro")) {
    if (!banco.um("equipe", x.equipe)) continue;
    const k = Regras.chavePessoa(x);
    m.set(k, [...(m.get(k) || []), x]);
  }
  return [...m]
    .map(([chave, l]) => {
      const lugares = l.sort(
        (a, b) => Number(a.status === "INATIVO") - Number(b.status === "INATIVO") || a.criado - b.criado,
      );
      return { chave, nome: lugares[0]!.nome, email: lugares.find((x) => x.email)?.email || "", lugares };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export const pessoaDo = (id: string | null | undefined) => {
  const m = banco.um("membro", id);
  return (m && pessoas().find((p) => p.chave === Regras.chavePessoa(m))) || null;
};

/** O lugar da mesma pessoa em outra equipe. */
export const naEquipe = (membro: string | null | undefined, equipe: string) =>
  pessoaDo(membro)?.lugares.find((m) => m.equipe === equipe) || null;

/** Ausências de cada pessoa da equipe, inclusive as registradas em outra. */
export function ausenciasDe(ms: Membro[]): Ausencia[] {
  const chave = new Map(banco.todos("membro").map((m) => [m.id, Regras.chavePessoa(m)])),
    aqui = new Map(ms.map((m) => [Regras.chavePessoa(m), m.id]));
  return banco.todos("ausencia").flatMap((a) => {
    const id = aqui.get(chave.get(a.membro) || "");
    return id ? [{ ...a, membro: id }] : [];
  });
}

/** Alocação que vale para as contas: na sprint aberta, quem ficou inativo ou de férias sai. */
export const timeDe = (s: Sprint | null | undefined): Alocacao[] | undefined => {
  if (!s?.time?.length) return undefined;
  if (s.encerrada) return s.time;
  const l = s.time.filter((x) => banco.um("membro", x.m)?.status === "ATIVO");
  return l.length ? l : [{ m: "", h: 0 }];
};

/** Horas por dia que o lugar dá à sprint, com ou sem alocação registrada. */
export const horasNa = (s: Sprint, m: Membro, eq: Equipe) => Regras.porDiaDe(m, Math.min(8, eq.horas), timeDe(s));

export interface Compromisso {
  s: Sprint;
  eq: Equipe;
  h: number;
}
/** Em que sprints abertas a pessoa está entre os dois dias, e com quantas horas por dia. */
export function compromissos(p: Pessoa, de?: Dia, ate?: Dia, menos?: string): Compromisso[] {
  const hoje = Regras.chave(Date.now());
  return banco.todos("sprint").flatMap((s) => {
    const m = p.lugares.find((x) => x.equipe === s.equipe),
      eq = banco.um("equipe", s.equipe);
    if (!m || !eq || s.encerrada || s.id === menos) return [];
    if (s.inicio > (ate ?? hoje) || (de ? s.fim < de : false)) return [];
    const h = horasNa(s, m, eq);
    return h ? [{ s, eq, h }] : [];
  });
}

/** Na conta do projeto a equipe soma as sprints abertas dela, até 8 h por pessoa. */
export function timeAberto(eq: Equipe): Alocacao[] | undefined {
  const l = banco.todos("sprint").filter((s) => !s.encerrada && s.equipe === eq.id);
  if (!l.length || l.some((s) => !s.time?.length)) return undefined;
  const m = new Map<string, number>();
  for (const s of l) for (const x of timeDe(s)!) m.set(x.m, Math.min(8, (m.get(x.m) || 0) + x.h));
  return [...m].map(([id, h]) => ({ m: id, h }));
}
