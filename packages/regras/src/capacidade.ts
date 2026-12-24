import type { Alocacao, Ausencia, Dia, Intervalo, Jornada, Membro, Reuniao } from "./tipos.ts";
import { PADRAO, deChave, mais, dias, util } from "./calendario.ts";
import { JORNADA, horas } from "./horas.ts";
import { presentes, type Encontro } from "./pessoas.ts";

/** Horas por dia que a pessoa dá à sprint. Com alocação, só quem está nela conta; sem, todo dev ativo. */
export const porDiaDe = (m: Membro, horas: number, time?: Alocacao[] | null) =>
  time?.length ? Math.min(JORNADA, time.find((x) => x.m === m.id)?.h || 0) : m.status === "ATIVO" ? horas : 0;

/** Horas de dev disponíveis entre dois dias, já sem ausências e reuniões. reunioes = só as da equipe. */
export function capacidade(
  de: Dia,
  ate: Dia,
  eq: Partial<Jornada> | null | undefined,
  membros: Membro[],
  ausencias: Ausencia[],
  reunioes: (Encontro & Pick<Reuniao, "inicio" | "fim">)[],
  time?: Alocacao[] | null,
) {
  const e = { ...PADRAO, ...eq };
  e.horas = Math.min(JORNADA, e.horas);
  const r = { total: 0, ausencias: 0, reunioes: 0, livre: 0, porMembro: new Map<string, number>() };
  if (!de || !ate || ate < de) return r;
  const a = deChave(de),
    b = deChave(mais(ate, 1)),
    uteis = dias(de, ate).filter((s) => util(s, e));
  for (const m of membros) {
    const dia = m.papel === "DEV" ? porDiaDe(m, e.horas, time) : 0;
    if (!dia) continue;
    const bruto = uteis.length * dia;
    let falta = 0;
    for (const s of uteis)
      falta += Math.min(
        dia,
        // Quem divide o dia entre equipes perde em cada uma só a parte dela.
        ausencias
          .filter((x) => x.membro === m.id && x.de <= s && s <= (x.ate || x.de))
          .reduce((t, x) => t + (x.horas * dia) / e.horas, 0),
      );
    const suas = reunioes
      .filter((x) => {
        const l = presentes(x, membros);
        return l.length ? l.includes(m) : true;
      })
      .map((x): Intervalo => [Math.max(a, x.inicio), Math.min(b, x.fim)]);
    const reu = Math.min(bruto - falta, horas(suas, e)),
      livre = Math.max(0, bruto - falta - reu);
    r.total += bruto;
    r.ausencias += falta;
    r.reunioes += reu;
    r.livre += livre;
    r.porMembro.set(m.id, livre);
  }
  return r;
}
