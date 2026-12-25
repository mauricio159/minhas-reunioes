import { zero } from "../nucleo/texto.ts";
import * as Regras from "@sprintos/regras";
import { atrasada, notas, tarefas } from "./agenda.ts";
import {
  cardsDe,
  membros,
  metaDe,
  notaMembro,
  projetoDa,
  projetoDoCard,
  reunioesDaSprint,
  sprintsDe,
  tarefasDaSprint,
} from "./sprints.ts";
import { banco } from "../dados.ts";
import type { Pessoa } from "./pessoas.ts";
import type { Card, Combinado, Equipe, Membro, Origem, Projeto, Sprint, Tarefa } from "@sprintos/regras";

/** O que aconteceu numa sprint, para comparar com as outras. */
export interface Ponto {
  s: Sprint;
  eq: Equipe;
  feitos: number;
  /** Cards assumidos, contando os que passaram para a seguinte. */
  assumidos: number;
  /** Parte do assumido que foi entregue, de 0 a 100. */
  entrega: number | null;
  tempo: number | null;
  nota: number | null;
  bugs: number;
  /** Tarefas que apareceram no caminho. */
  fora: Tarefa[];
}

const bugsDe = (cs: Card[]) => cs.reduce((a, c) => a + (c.retrabalhos?.length || 0), 0);

export function pontoDa(s: Sprint, eq: Equipe): Ponto {
  const cs = cardsDe(s.id),
    ok = cs.filter((c) => c.status === "DONE"),
    assumidos = cs.length + (s.levou || 0);
  return {
    s,
    eq,
    feitos: ok.length,
    assumidos,
    entrega: assumidos ? Math.round((ok.length / assumidos) * 100) : null,
    tempo: Regras.media(ok.map((c) => Regras.tempos(c, eq).conta).filter((x) => x > 0)),
    nota: notaMembro(ok, eq, metaDe(s)),
    bugs: bugsDe(cs),
    fora: tarefasDaSprint(s, reunioesDaSprint(s, eq)),
  };
}

/** Da mais antiga para a mais nova, só as que já começaram. */
const emOrdem = (l: Sprint[], n: number) => {
  const hoje = Regras.chave(Date.now());
  return l
    .filter((s) => s.inicio <= hoje)
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.criado - b.criado)
    .slice(-n);
};

export const evolucaoEquipe = (eq: Equipe, n = 8) => emOrdem(sprintsDe(eq), n).map((s) => pontoDa(s, eq));

export const evolucaoProjeto = (p: Projeto, n = 8) =>
  emOrdem(
    banco.todos("sprint").filter((s) => s.projeto === p.id && banco.um("equipe", s.equipe)),
    n,
  ).map((s) => pontoDa(s, banco.um("equipe", s.equipe)!));

/** Quantos cards o projeto tinha no fim de cada sprint, contando o backlog. */
export function escopoEm(p: Projeto, l: Ponto[]) {
  const nasceu = banco
    .todos("card")
    .filter((c) => projetoDoCard(c)?.id === p.id)
    .map((c) => Regras.nasceu(c, inicioDa(banco.um("sprint", c.sprint))));
  return l.map((x) => {
    const fim = Math.min(Date.now(), Regras.deChave(Regras.mais(x.s.fim, 1)));
    return nasceu.filter((q) => q < fim).length;
  });
}
const inicioDa = (s: Sprint | null) => (s ? Regras.deChave(s.inicio) : 0);

/** Projetos em que a equipe já trabalhou, os abertos primeiro. */
export const projetosDaEquipe = (eq: Equipe) =>
  [...new Set([...sprintsDe(eq)].reverse().map((s) => projetoDa(s)))].filter((p) => p !== null);

/** Quantas tarefas de cada origem e as horas previstas delas. */
export const porOrigem = (l: Tarefa[]) =>
  (Object.keys(Regras.ORIGENS) as Origem[]).map((o) => {
    const x = l.filter((t) => Regras.origem(t) === o);
    return { o, nome: Regras.ORIGENS[o], n: x.length, h: x.reduce((a, t) => a + (t.minutos || 0), 0) / 60 };
  });

const VARIAS: Record<Origem, [string, string]> = {
  reuniao: ["de reunião", "de reunião"],
  sustentacao: ["de sustentação", "de sustentação"],
  melhoria: ["de melhoria", "de melhoria"],
  pontual: ["pontual", "pontuais"],
};
/** "2 de reunião, 1 pontual" */
export const textoOrigens = (l: Tarefa[]) =>
  porOrigem(l)
    .filter((x) => x.n)
    .map((x) => `${x.n} ${VARIAS[x.o][x.n === 1 ? 0 : 1]}`)
    .join(", ");

/** A pessoa numa sprint, no lugar que ela tem naquela equipe. */
export interface Participacao {
  s: Sprint;
  eq: Equipe;
  m: Membro;
  projeto: Projeto | null;
  meus: Card[];
  prontos: Card[];
  testados: Card[];
  tempo: number | null;
  horas: number;
  nota: number | null;
  bugs: number;
  barrados: number;
}

export function participacoes(p: Pessoa): Participacao[] {
  return p.lugares
    .flatMap((m) => {
      const eq = banco.um("equipe", m.equipe);
      return !eq
        ? []
        : sprintsDe(eq).flatMap((s): Participacao[] => {
            const cs = cardsDe(s.id),
              meus = cs.filter((c) => c.dev === m.id),
              testes = cs.filter((c) => c.qa === m.id && c.qaIni);
            if (!meus.length && !testes.length && !s.time?.some((x) => x.m === m.id)) return [];
            const prontos = meus.filter((c) => c.status === "DONE"),
              h = prontos.map((c) => Regras.tempos(c, eq).conta).filter((x) => x > 0);
            return [
              {
                s,
                eq,
                m,
                projeto: projetoDa(s),
                meus,
                prontos,
                testados: testes.filter((c) => c.qaFim),
                tempo: Regras.media(h),
                horas: h.reduce((a, b) => a + b, 0),
                nota: notaMembro(meus, eq, metaDe(s)),
                bugs: bugsDe(meus),
                barrados: bugsDe(testes),
              },
            ];
          });
    })
    .sort((a, b) => a.s.inicio.localeCompare(b.s.inicio) || a.s.criado - b.s.criado);
}

/** Tudo o que a pessoa fez, somado. Médias por card, não por sprint. */
export function somar(l: Participacao[]) {
  const n = l.flatMap((x) => x.prontos.map((c) => Regras.notaCard(c, x.eq, metaDe(x.s)))).filter((x) => x != null),
    comTempo = l.flatMap((x) => x.prontos.map((c) => Regras.tempos(c, x.eq).conta)).filter((x) => x > 0),
    soma = (f: (x: Participacao) => number) => l.reduce((a, x) => a + f(x), 0);
  return {
    sprints: l.length,
    prontos: soma((x) => x.prontos.length),
    cards: soma((x) => x.meus.length),
    testados: soma((x) => x.testados.length),
    horas: soma((x) => x.horas),
    bugs: soma((x) => x.bugs),
    barrados: soma((x) => x.barrados),
    nota: Regras.media(n),
    tempo: Regras.media(comTempo),
  };
}

export const idsDe = (p: Pessoa) => new Set(p.lugares.map((m) => m.id));

export const combinadosDe = (p: Pessoa): Combinado[] => {
  const ids = idsDe(p);
  return banco
    .todos("combinado")
    .filter((c) => ids.has(c.membro))
    .sort((a, b) => (a.prazo || Infinity) - (b.prazo || Infinity) || a.criado - b.criado);
};

/** O prazo de card e combinado é o dia: só passa quando o dia acaba. */
export const passou = (prazo: number) => prazo > 0 && prazo < zero(Date.now()).getTime();
export const vencido = (c: Combinado) => !c.estado && passou(c.prazo);

export const tarefasDe = (p: Pessoa) =>
  tarefas((t) => t.responsavel && Regras.pessoa({ n: t.responsavel, e: t.contato }, p.lugares));

export type NomeFiltro = "tudo" | "cards" | "tarefas" | "conversas" | "ausencias";
/** Um acontecimento na linha do tempo da pessoa; `ate` quando ele dura. */
export interface Fato {
  de: number;
  ate: number;
  aberto?: boolean;
  filtro: Exclude<NomeFiltro, "tudo">;
  tipo: "card" | "teste" | "bug" | "tarefa" | "feedback" | "conversa" | "combinado" | "ausencia";
  nome: string;
  titulo: string;
  /** Projeto e sprint. */
  onde: string;
  horas?: number;
  situacao?: string;
  ruim?: boolean;
  textos: string[];
  id: string;
}

/** Tudo o que envolveu a pessoa, do mais novo para o mais antigo: início e fim de cada etapa, conversas e combinados. */
export function fatosDe(p: Pessoa): Fato[] {
  const l: Fato[] = [],
    ids = idsDe(p),
    agora = Date.now(),
    onde = (projeto: string | undefined, sprint: string | undefined) => [projeto, sprint].filter(Boolean).join(" · ");
  for (const c of banco.todos("card")) {
    const s = banco.um("sprint", c.sprint),
      eq = banco.um("equipe", c.equipe),
      lugar = onde(projetoDoCard(c)?.nome, s?.nome),
      t = ids.has(c.dev) || ids.has(c.qa) ? Regras.tempos(c, eq) : null;
    if (!t) continue;
    if (ids.has(c.dev) && c.inicio) {
      const fim = c.qaIni || c.fim,
        n = Regras.notaCard(c, eq, metaDe(s));
      l.push({
        de: c.inicio,
        ate: fim || agora,
        aberto: !fim,
        filtro: "cards",
        tipo: "card",
        nome: "Card",
        titulo: c.nome,
        onde: lugar,
        horas: t.conta,
        situacao: !c.sprint
          ? "No backlog"
          : Regras.bloqueado(c)
            ? "Bloqueado"
            : c.status === "DONE"
              ? n == null
                ? "Pronto"
                : "Nota " + n
              : fim
                ? "Entregue ao QA"
                : "Em andamento",
        ruim: (!!c.sprint && Regras.bloqueado(c)) || n === 4,
        textos: [],
        id: c.id,
      });
      for (const b of c.retrabalhos || [])
        l.push({
          de: b.i,
          ate: b.f || agora,
          aberto: !b.f,
          filtro: "cards",
          tipo: "bug",
          nome: "Correção",
          titulo: b.m || "Bug",
          onde: [c.nome, lugar].filter(Boolean).join(" · "),
          horas: Regras.horas([[b.i, b.f || agora]], eq),
          textos: [],
          id: c.id,
        });
    }
    if (ids.has(c.qa) && c.qaIni)
      l.push({
        de: c.qaIni,
        ate: c.qaFim || agora,
        aberto: !c.qaFim,
        filtro: "cards",
        tipo: "teste",
        nome: "Teste",
        titulo: c.nome,
        onde: lugar,
        horas: t.qa,
        situacao: c.qaFim ? "Testado" : "Em teste",
        textos: [],
        id: c.id,
      });
  }
  for (const t of tarefasDe(p))
    l.push({
      de: t.criado,
      ate: t.estado ? t.fim : t.prazo > t.criado ? t.prazo : t.criado,
      aberto: !t.estado,
      filtro: "tarefas",
      tipo: "tarefa",
      nome: "Tarefa",
      titulo: t.titulo,
      onde: onde(banco.um("projeto", t.projeto)?.nome, Regras.ORIGENS[Regras.origem(t)]),
      situacao: ["Aberta", "Concluída", "Cancelada"][t.estado],
      ruim: atrasada(t),
      textos: [],
      id: t.id,
    });
  for (const f of banco.todos("feedback"))
    if (ids.has(f.membro) && f.texto) {
      const s = banco.um("sprint", f.sprint);
      l.push({
        de: f.criado,
        ate: Regras.chave(f.mudado) > Regras.chave(f.criado) ? f.mudado : 0,
        filtro: "conversas",
        tipo: "feedback",
        nome: "Feedback",
        titulo: s?.nome || "Feedback",
        onde: onde(projetoDa(s)?.nome, undefined),
        textos: [f.texto],
        id: f.id,
      });
    }
  for (const r of banco.todos("reuniao"))
    if (Regras.membroDa(r, p.lugares) && r.inicio <= agora && (r.tipo === "1:1" || r.membro))
      l.push({
        de: r.inicio,
        ate: r.fim,
        filtro: "conversas",
        tipo: "conversa",
        nome: "Conversa 1:1",
        titulo: r.titulo,
        onde: onde(banco.um("projeto", r.projeto)?.nome, undefined),
        textos: notas((n) => n.reuniao === r.id && n.texto).map((n) => n.texto),
        id: r.id,
      });
  for (const c of combinadosDe(p))
    l.push({
      de: c.criado,
      ate: c.estado ? c.fim : c.prazo,
      aberto: !c.estado,
      filtro: "conversas",
      tipo: "combinado",
      nome: "Combinado",
      titulo: c.texto,
      onde: onde(undefined, banco.um("sprint", c.sprint)?.nome),
      situacao: c.estado === 1 ? "Cumprido" : c.estado === 2 ? "Não cumprido" : vencido(c) ? "Venceu" : "Em aberto",
      ruim: c.estado === 2 || vencido(c),
      textos: [],
      id: c.id,
    });
  for (const a of banco.todos("ausencia"))
    if (ids.has(a.membro))
      l.push({
        de: Regras.deChave(a.de),
        ate: Regras.deChave(a.ate || a.de, 23),
        filtro: "ausencias",
        tipo: "ausencia",
        nome: "Ausência",
        titulo: a.horas + " h por dia",
        onde: "",
        textos: [],
        id: a.id,
      });
  return l.sort((a, b) => b.de - a.de || b.ate - a.ate);
}

/** Pessoas ativas da equipe que ainda não têm feedback na sprint. */
export const semFeedback = (s: Sprint, eq: Equipe) =>
  membros(eq).filter(
    (m) =>
      m.status === "ATIVO" &&
      (!s.time?.length || s.time.some((x) => x.m === m.id)) &&
      !banco.todos("feedback").some((f) => f.membro === m.id && f.sprint === s.id && f.texto),
  );
