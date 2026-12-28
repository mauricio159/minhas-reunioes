import type { Card, Sprint, Intervalo, Jornada, Periodo, Status, Tempos } from "./tipos.ts";
import { uniao, menos } from "./intervalos.ts";
import { horas } from "./horas.ts";

type Fase = Exclude<keyof Tempos, "conta">;

/** Em que intervalos o card esteve em cada fase. */
export function trechos(c: Card, agora = Date.now()): Record<Fase, Intervalo[]> {
  if (!c.inicio) return { dev: [], retrabalho: [], qa: [], pr: [], bloqueio: [], lead: [] };
  const fim = c.fim || agora,
    ate = (l?: Periodo[]) => (l || []).map((x): Intervalo => [x.i, x.f || fim]);
  const bloqueio = uniao(ate(c.bloqueios)),
    rw = uniao(ate(c.retrabalhos));
  const retrabalho = menos(rw, bloqueio);
  const dev = menos([[c.inicio, c.qaIni || fim]], [...bloqueio, ...rw]);
  const qa = c.qaIni ? menos([[c.qaIni, c.qaFim || fim]], [...bloqueio, ...rw]) : [];
  // Depois do teste aprovado: espera de PR e deploy. Não entra na nota do dev.
  const pr = c.qaIni && c.qaFim ? menos([[c.qaFim, fim]], [...bloqueio, ...rw, ...qa]) : [];
  return { dev, retrabalho, qa, pr, bloqueio, lead: [[c.inicio, fim]] };
}

/** Horas úteis em cada fase. */
export function tempos(c: Card, eq?: Partial<Jornada> | null, agora = Date.now()): Tempos {
  const t = trechos(c, agora),
    r = {} as Tempos;
  for (const k of Object.keys(t) as Fase[]) r[k] = horas(t[k], eq);
  /** O que gera a nota: desenvolvimento até o QA mais retrabalho. */
  r.conta = horas([...t.dev, ...t.retrabalho], eq);
  return r;
}

export const nota = (h: number, meta: number) => (h <= meta ? 10 : h <= meta * 1.5 ? 7 : 4);

/** Nota do card pronto; null quando não há tempo registrado. */
export function notaCard(c: Card, eq: Partial<Jornada> | null | undefined, meta: number) {
  if (c.status !== "DONE" || !c.fim) return null;
  const h = tempos(c, eq).conta;
  return h > 0 ? nota(h, meta) : null;
}

export const media = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);

export const bloqueado = (c: Card) => c.status !== "DONE" && (c.bloqueios || []).some((b) => !b.f);

/** Muda o status e cuida das datas: cada etapa ganha a hora em que aconteceu. */
export function mover(c: Card, para: Status, agora = Date.now()) {
  const m: Partial<Card> & Pick<Card, "id"> = { id: c.id, status: para };
  const fechar = (l?: Periodo[]) => (l || []).map((x) => (x.f ? x : { ...x, f: Math.max(agora, x.i) }));
  if (para === "TODO") Object.assign(m, { inicio: 0, fim: 0, qaIni: 0, qaFim: 0 });
  else if (!c.inicio) m.inicio = agora;
  if (para === "DOING") {
    m.fim = 0;
    // Voltou do QA sem bug registrado: o teste ainda não valeu.
    if (c.status === "REVIEW" && c.qaIni && !c.qaFim) Object.assign(m, { qaIni: 0, qaFim: 0 });
  }
  if (para === "REVIEW")
    Object.assign(m, { fim: 0, qaIni: c.qaIni || agora, qaFim: 0, retrabalhos: fechar(c.retrabalhos) });
  if (para === "DONE") {
    m.fim = c.fim || agora;
    m.retrabalhos = fechar(c.retrabalhos);
    m.bloqueios = fechar(c.bloqueios);
    if (c.qaIni && !c.qaFim) m.qaFim = m.fim;
  }
  return m;
}

/** Registra um bug: o card volta para Fazendo. */
export function bug(c: Card, motivo: string, agora = Date.now()) {
  return {
    id: c.id,
    status: "DOING" as const,
    fim: 0,
    ...(c.qaIni && !c.qaFim ? { qaFim: agora } : {}),
    retrabalhos: [...(c.retrabalhos || []), { i: agora, f: 0, m: motivo }],
  };
}

const PAUSA = "No backlog";

/** Volta para o backlog. O que já começou guarda datas, dev e QA, com o tempo parado; o que não começou volta limpo. */
export function paraBacklog(c: Card, agora = Date.now()) {
  const m = { id: c.id, sprint: "" };
  if (!c.inicio || c.status === "TODO") return { ...m, equipe: "", dev: "", qa: "" };
  return { ...m, bloqueios: [...(c.bloqueios || []), { i: agora, f: 0, m: PAUSA }] };
}

/** Entra numa sprint, no fim da fila. Dev e QA são os lugares das mesmas pessoas na equipe dela; vazio se não estão lá. */
export const paraSprint = (c: Card, s: Pick<Sprint, "id" | "equipe">, dev: string, qa: string, agora = Date.now()) => ({
  id: c.id,
  sprint: s.id,
  equipe: s.equipe,
  dev,
  qa,
  ordem: agora,
  bloqueios: (c.bloqueios || []).map((b) => (b.f || b.m !== PAUSA ? b : { ...b, f: Math.max(agora, b.i) })),
});

/** Datas fora de ordem, em palavras; vazio quando está tudo certo. */
export function conferir(c: Card) {
  if (c.fim && !c.inicio) return "Falta o início";
  if (c.qaIni && !c.inicio) return "O QA precisa de um início do dev";
  if (c.qaIni && c.qaIni < c.inicio) return "O QA começa antes do dev";
  if (c.qaFim && !c.qaIni) return "Falta o início do QA";
  if (c.qaFim && c.qaFim < c.qaIni) return "O fim do QA está antes do início";
  if (c.fim && c.fim < Math.max(c.inicio, c.qaIni || 0, c.qaFim || 0)) return "O fim está antes de uma etapa anterior";
  for (const x of [...(c.bloqueios || []), ...(c.retrabalhos || [])])
    if (x.f && x.f < x.i) return "Um registro termina antes de começar";
  return "";
}

/** Pontos prontos e pontos no total. Zero no total = a equipe não pontua os cards. */
export const pontos = (l: Pick<Card, "pontos" | "status">[]) => {
  const soma = (x: typeof l) => x.reduce((a, c) => a + (Number(c.pontos) || 0), 0);
  return { feitos: soma(l.filter((c) => c.status === "DONE")), total: soma(l) };
};
