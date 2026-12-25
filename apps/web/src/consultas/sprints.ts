import * as Regras from "@sprintos/regras";
import { porData, tarefas } from "./agenda.ts";
import { ausenciasDe, timeDe } from "./pessoas.ts";
import { banco } from "../dados.ts";
import { ui } from "../nucleo/estado.ts";
import { ir } from "../nucleo/navegacao.ts";
import { junta } from "../nucleo/texto.ts";
import type { Card, Dia, Equipe, Membro, Reuniao, Situacao, Sprint, Status, Tempos } from "@sprintos/regras";
import type { NomeTela } from "../nucleo/estado.ts";

export const ESTADOS: Record<Status, string> = { TODO: "A fazer", DOING: "Fazendo", REVIEW: "Em QA", DONE: "Pronto" };

export const SITUACOES: Record<Situacao, string> = { ATIVO: "Ativo", FERIAS: "Férias", INATIVO: "Inativo" };

export type NomeFase = Exclude<keyof Tempos, "lead" | "conta">;
export const FASES: [NomeFase, string][] = [
  ["dev", "Desenvolvimento"],
  ["qa", "QA"],
  ["pr", "Espera de PR ou deploy"],
  ["retrabalho", "Retrabalho"],
  ["bloqueio", "Bloqueado"],
];

export const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, "pt-BR");

export const equipes = () => banco.todos("equipe").sort(porNome);

/** A equipe escolhida; sem escolha, a primeira que tem sprint em andamento. */
export const equipe = () =>
  banco.um("equipe", ui.equipeId) ||
  equipes().find((e) => abertas().some((s) => s.equipe === e.id)) ||
  equipes()[0] ||
  null;

export const membros = (eq: Equipe | null) =>
  banco
    .todos("membro")
    .filter((m) => m.equipe === eq?.id)
    .sort(porNome);

export const sprintsDe = (eq: Equipe | null) =>
  banco
    .todos("sprint")
    .filter((s) => s.equipe === eq?.id)
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.criado - b.criado);

export const abertas = () => banco.todos("sprint").filter((s) => !s.encerrada && banco.um("equipe", s.equipe));

/** A sprint escolhida no menu; sem escolha, a mais recente aberta da equipe. */
export const sprintAtual = (eq = equipe()) => {
  const l = sprintsDe(eq).filter((s) => !s.encerrada);
  return l.find((s) => s.id === ui.sprintId) || l.pop() || null;
};

export const projetoDa = (s: Sprint | null | undefined) => banco.um("projeto", s?.projeto);

export const projetoDoCard = (c: Card) => banco.um("projeto", c.projeto) || projetoDa(banco.um("sprint", c.sprint));

export const nomeSprint = (s: Sprint) =>
  junta(projetoDa(s)?.nome, s.nome, equipes().length > 1 && banco.um("equipe", s.equipe)?.nome);

export const irSprint = (s: Sprint, v: NomeTela = "painel") => {
  ui.equipeId = s.equipe;
  ui.sprintId = s.id;
  ir({ v, id: v === "painel" ? s.id : undefined });
};

export const cardsDe = (id: string) =>
  banco
    .todos("card")
    .filter((c) => c.sprint === id)
    .sort((a, b) => (a.ordem ?? a.criado) - (b.ordem ?? b.criado));

export const nomeMembro = (id: string | null | undefined) => banco.um("membro", id)?.nome || "";

export const membroPorNome = (n: string) => (n && Regras.pessoa({ n, e: "" }, banco.todos("membro"))?.id) || "";

export const metaDe = (s: Sprint | null | undefined) => Number(s?.meta) || 8;

export const reunioesDa = (eq: Equipe, de: Dia, ate: Dia) => {
  const es = equipes(),
    ms = banco.todos("membro"),
    a = Regras.deChave(de),
    b = Regras.deChave(Regras.mais(ate, 1));
  return banco
    .todos("reuniao")
    .filter((r) => r.fim > a && r.inicio < b && r.tipo !== "Compromisso" && Regras.equipeDa(r, es, ms) === eq.id);
};

/** Reuniões da sprint: as do projeto e as da equipe que não são de outro projeto, dentro das datas. */
export function reunioesDaSprint(s: Sprint, eq: Equipe) {
  const a = Regras.deChave(s.inicio),
    b = Regras.deChave(Regras.mais(s.fim, 1)),
    daEquipe = new Set(reunioesDa(eq, s.inicio, s.fim).map((r) => r.id));
  return banco
    .todos("reuniao")
    .filter(
      (r) =>
        r.fim > a &&
        r.inicio < b &&
        ((s.projeto && r.projeto === s.projeto) || (daEquipe.has(r.id) && (!s.projeto || !r.projeto))),
    )
    .sort(porData("inicio"));
}

/** Tarefas da sprint: as postas nela, as do projeto com prazo dentro das datas e as que nasceram nas reuniões dela. */
export function tarefasDaSprint(s: Sprint, rs: Reuniao[]) {
  const a = Regras.deChave(s.inicio),
    b = Regras.deChave(Regras.mais(s.fim, 1)),
    ids = new Set(rs.map((r) => r.id));
  return tarefas(
    (t) =>
      t.estado !== 2 &&
      (t.sprint === s.id ||
        (!t.sprint && s.projeto && t.projeto === s.projeto && t.prazo >= a && t.prazo < b) ||
        (!t.sprint && t.reuniao !== null && ids.has(t.reuniao))),
  );
}

/** Quem está na sprint: os alocados e quem tem card nela. Sem alocação, a equipe inteira. */
export function timeDa(s: Sprint, eq: Equipe) {
  const ms = membros(eq);
  if (!s.time?.length) return ms;
  const ids = new Set([...s.time.map((x) => x.m), ...cardsDe(s.id).flatMap((c) => [c.dev, c.qa])]);
  return ms.filter((m) => ids.has(m.id));
}

export const backlogDe = (projeto: string | null) =>
  banco
    .todos("card")
    .filter((c) => !c.sprint && (c.projeto || null) === projeto && c.status !== "DONE")
    .sort((a, b) => (a.ordem ?? a.criado) - (b.ordem ?? b.criado));

export const novato = (m: Membro) => (m.sprints || 0) < 2;

export type Numeros = ReturnType<typeof numeros>;
/** Todos os números da sprint, de uma vez. */
export function numeros(s: Sprint, eq: Equipe) {
  const agora = Date.now(),
    hoje = Regras.chave(agora),
    cs = cardsDe(s.id),
    prontos = cs.filter((c) => c.status === "DONE"),
    meta = metaDe(s),
    ms = timeDa(s, eq);
  const todas = reunioesDaSprint(s, eq),
    daEquipe = new Set(reunioesDa(eq, s.inicio, s.fim).map((r) => r.id));
  // Na capacidade só pesam as que alguém da equipe participa.
  const rs = todas.filter((r) => daEquipe.has(r.id) || (r.equipe !== "-" && Regras.presentes(r, ms).length));
  const porCard = new Map(cs.map((c) => [c.id, Regras.tempos(c, eq, agora)])),
    /** Tempos de um card desta sprint. */
    t = (c: Card) => porCard.get(c.id) ?? Regras.tempos(c, eq, agora);
  const real = Regras.media(prontos.map((c) => t(c).conta).filter((x) => x > 0)),
    de = hoje > s.inicio ? hoje : s.inicio;
  const cap = Regras.capacidade(s.inicio, s.fim, eq, ms, ausenciasDe(ms), rs, timeDe(s));
  const total = Regras.diasUteis(s.inicio, s.fim, eq),
    faltam = hoje > s.fim ? 0 : Regras.diasUteis(de, s.fim, eq);
  return {
    cs,
    prontos,
    meta,
    ms,
    t,
    real,
    lead: Regras.media(prontos.filter((c) => c.inicio).map((c) => t(c).lead)),
    cap,
    total,
    faltam,
    passou: total ? (total - faltam) / total : 0,
    filaQa: cs.filter((c) => c.status === "REVIEW"),
    pr: Regras.media(prontos.filter((c) => c.qaFim).map((c) => t(c).pr)),
    travados: cs.filter(Regras.bloqueado),
    rs,
    reunioes: todas,
    tarefas: tarefasDaSprint(s, todas),
  };
}

export const mediaSprint = (s: Sprint, eq: Equipe) =>
  Regras.media(
    cardsDe(s.id)
      .filter((c) => c.status === "DONE")
      .map((c) => Regras.tempos(c, eq).conta)
      .filter((x) => x > 0),
  );

export const notaMembro = (cs: Card[], eq: Equipe, meta: number) =>
  Regras.media(cs.map((c) => Regras.notaCard(c, eq, meta)).filter((x) => x != null));

export const ehSafe = (id: string | null | undefined) => banco.um("projeto", id)?.modelo === "safe";
