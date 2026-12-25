import * as Regras from "@sprintos/regras";
import { atrasada, tarefas } from "./agenda.ts";
import { ausenciasDe, timeAberto, timeDe } from "./pessoas.ts";
import { abertas, cardsDe, membros, metaDe, numeros, projetoDoCard, reunioesDa, sprintsDe } from "./sprints.ts";
import { dependenciasDe, riscosDe } from "./safe.ts";
import { banco } from "../dados.ts";
import { conta, dataCurta, hs } from "../nucleo/texto.ts";
import type {
  Alocacao,
  Carga,
  Card,
  Dia,
  Equipe,
  Historico,
  Livre,
  Projeto,
  Reuniao,
  Sprint,
  Tarefa,
  Tempos,
  Zona,
} from "@sprintos/regras";

export const gasto = (c: Card, t: Tempos) => t.conta + (Number(c.extra) || 0);

/** O que as sprints encerradas da equipe ensinam sobre custo por card. Iteração de IP não entra. */
export function historicoDa(eq: Equipe, antes: Dia | "", meta: number) {
  const ms = membros(eq),
    au = ausenciasDe(ms);
  return Regras.historico(
    sprintsDe(eq)
      .filter((x) => x.encerrada && !x.ip && (!antes || x.inicio < antes))
      .slice(-3)
      .map((x) => {
        const cs = cardsDe(x.id);
        return {
          livre: Regras.capacidade(x.inicio, x.fim, eq, ms, au, reunioesDa(eq, x.inicio, x.fim), timeDe(x)).livre,
          extra: cs.reduce((a, c) => a + (Number(c.extra) || 0), 0),
          levou: x.levou || 0,
          horas: cs
            .filter((c) => c.status === "DONE")
            .map((c) => gasto(c, Regras.tempos(c, eq)))
            .filter((x) => x > 0),
        };
      }),
    meta,
  );
}

/** Horas livres da equipe em cada dia, de hoje em diante, sem ausências e reuniões. */
export function livrePorDia(eq: Equipe, time?: Alocacao[], folga: (d: Dia) => boolean = () => false) {
  const agora = Date.now(),
    hoje = Regras.chave(agora),
    ms = membros(eq),
    au = ausenciasDe(ms),
    sobra = Regras.sobraHoje(agora, eq),
    porDia = new Map<Dia, Reuniao[]>(),
    feito = new Map<Dia, Livre>();
  for (const r of reunioesDa(eq, hoje, Regras.mais(hoje, 300)))
    for (const d of Regras.dias(Regras.chave(r.inicio), Regras.chave(r.fim - 1)))
      porDia.set(d, [...(porDia.get(d) || []), r]);
  return (d: Dia): Livre => {
    const pronto = feito.get(d);
    if (pronto) return pronto;
    const c = folga(d)
        ? { livre: 0, porMembro: new Map<string, number>() }
        : Regras.capacidade(d, d, eq, ms, au, porDia.get(d) || [], time),
      k = d === hoje ? sobra : 1;
    const r: Livre = { total: c.livre * k, por: new Map([...c.porMembro].map(([m, h]) => [m, h * k])) };
    feito.set(d, r);
    return r;
  };
}

/** Trabalho aberto: cards e as tarefas com horas previstas que são de um dev da equipe. */
export function cargas(cs: Card[], ts: Tarefa[], eq: Equipe, hist: Historico, provavel: boolean): Carga[] {
  const devs = membros(eq).filter((m) => m.papel === "DEV" && m.status === "ATIVO"),
    dono = (t: Tarefa) => (t.responsavel ? Regras.pessoa({ n: t.responsavel, e: t.contato }, devs) : null);
  return [
    ...cs.map((c) => ({
      h: Regras.resta(c, gasto(c, Regras.tempos(c, eq)), hist, provavel),
      quem: c.status === "REVIEW" ? "" : c.dev,
    })),
    ...ts.filter((t) => t.estado === 0 && dono(t)).map((t) => ({ h: (t.minutos || 0) / 60, quem: dono(t)!.id })),
  ].filter((x) => x.h > 0);
}

export const ZONAS: Record<Zona, string> = { seguro: "Seguro", atencao: "Atenção", risco: "Em risco" };

/** O que a etiqueta de situação precisa saber. */
export type Situavel = { vazia: boolean; z: Zona | "" };
/** O que a frase da previsão precisa saber. */
export type Datavel = { vazia: boolean; abertos: number; falta: number; melhor: Dia | ""; provavel: Dia | "" };
export type PrevisaoSprint = ReturnType<typeof prever>;
export type PrevisaoProjeto = ReturnType<typeof preverProjeto>;

/** Até quando a sprint vai, se cabe no prazo e o que pesa. Só informa: nunca impede de incluir mais trabalho. */
export function prever(s: Sprint, eq: Equipe, n = numeros(s, eq)) {
  const hoje = Regras.chave(Date.now()),
    de = hoje > s.inicio ? hoje : s.inicio,
    hist = historicoDa(eq, s.inicio, n.real ?? n.meta),
    noDia = livrePorDia(eq, timeDe(s));
  const a = cargas(n.cs, n.tarefas, eq, hist, false),
    b = cargas(n.cs, n.tarefas, eq, hist, true),
    melhor = Regras.termino(a, de, noDia),
    provavel = Regras.termino(b, de, noDia);
  const abertos = n.cs.length - n.prontos.length,
    falta = a.reduce((x, y) => x + y.h, 0),
    z = Regras.zona(melhor, provavel, s.fim, hoje, abertos || falta, n.travados.length),
    c = Regras.compromisso(n.cap.livre, hist),
    motivos: string[] = [];
  const atrasadas = n.tarefas.filter(atrasada).length,
    ate = hoje > s.fim ? [] : Regras.dias(de, s.fim);
  for (const m of n.ms) {
    const tem = a.filter((x) => x.quem === m.id).reduce((x, y) => x + y.h, 0),
      pode = ate.reduce((x, d) => x + (noDia(d).por.get(m.id) || 0), 0);
    if (tem > pode + 0.05 && hoje <= s.fim)
      motivos.push(
        m.status === "ATIVO" || pode > 0
          ? `${m.nome} tem ${hs(tem)} de trabalho para ${hs(pode)} livres`
          : `${m.nome} não está ativo e tem ${hs(tem)} de trabalho`,
      );
  }
  if (n.travados.length) motivos.push(conta(n.travados.length, "card bloqueado", "cards bloqueados"));
  if (n.cs.length > c.seguro)
    motivos.push(
      `${conta(n.cs.length, "card", "cards")} na sprint, ${n.cs.length > c.limite ? "acima do limite de " + c.limite : "acima do seguro, que é " + c.seguro}`,
    );
  if (atrasadas) motivos.push(conta(atrasadas, "tarefa atrasada", "tarefas atrasadas"));
  if (hoje > s.fim && abertos) motivos.unshift("O prazo da sprint já passou");
  return { z, melhor, provavel, hist, ...c, falta, abertos, motivos, vazia: !n.cs.length && !falta };
}

export const textoPrevisao = (p: Datavel) =>
  p.vazia
    ? "Sem cards para projetar"
    : !p.abertos && !p.falta
      ? "Tudo pronto"
      : !p.melhor
        ? "Sem horas livres para projetar"
        : p.melhor === p.provavel
          ? "Termina por volta de " + dataCurta(p.melhor)
          : p.provavel
            ? `Termina entre ${dataCurta(p.melhor)} e ${dataCurta(p.provavel)}`
            : "Termina a partir de " + dataCurta(p.melhor);

/** Projeto: soma o que as equipes dele têm aberto e o que ainda não virou card; vale a equipe que termina por último. */
export function preverProjeto(p: Projeto) {
  const ss = banco.todos("sprint").filter((s) => s.projeto === p.id && banco.um("equipe", s.equipe)),
    hoje = Regras.chave(Date.now()),
    cs = banco.todos("card").filter((c) => projetoDoCard(c)?.id === p.id),
    feitos = cs.filter((c) => c.status === "DONE").length;
  const ts = tarefas((t) => t.projeto === p.id && t.estado === 0),
    atrasadas = ts.filter(atrasada).length,
    travados = cs.filter((c) => c.sprint && Regras.bloqueado(c)).length,
    total = Math.max(cs.length, Number(p.escopo) || 0),
    // Do backlog ainda não se sabe a equipe: entra como trabalho por vir.
    porVir = total - cs.length + cs.filter((c) => !c.sprint && !c.equipe && c.status !== "DONE").length,
    abertos = total - feitos,
    prazo = p.prazo ? Regras.chave(p.prazo) : "",
    motivos: string[] = [];
  const usadas = ss.some((s) => !s.encerrada) ? ss.filter((s) => !s.encerrada) : ss.slice(-1),
    es = [...new Set(usadas.map((s) => s.equipe))].map((id) => banco.um("equipe", id)).filter((e) => e !== null),
    ip = ss.filter((s) => s.ip),
    fins: [(Dia | "")[], (Dia | "")[]] = [[], []];
  let n = 0;
  for (const eq of es) {
    // A equipe divide o tempo entre tudo o que tem aberto, também de outros projetos.
    const ab = new Set(
        abertas()
          .filter((s) => s.equipe === eq.id)
          .map((s) => s.id),
      ),
      dela = banco
        .todos("card")
        .filter(
          (c) => c.equipe === eq.id && c.status !== "DONE" && (ab.has(c.sprint) || projetoDoCard(c)?.id === p.id),
        ),
      hist = historicoDa(eq, "", metaDe(usadas.find((s) => s.equipe === eq.id)));
    const noDia = livrePorDia(eq, timeAberto(eq), (d) =>
        ip.some((s) => s.equipe === eq.id && s.inicio <= d && d <= s.fim),
      ),
      outros = dela.filter((c) => projetoDoCard(c)?.id !== p.id).length;
    n = Math.max(n, hist.n);
    if (outros) motivos.push(`${eq.nome} também tem ${conta(outros, "card", "cards")} de outros projetos`);
    for (const i of [0, 1] as const) {
      const prov = i === 1;
      const l = cargas(dela, ts, eq, hist, prov);
      for (let k = 0; k < Math.ceil(porVir / es.length); k++)
        l.push({ h: prov ? hist.provavel : hist.melhor, quem: "" });
      fins[i].push(Regras.termino(l, hoje, noDia));
    }
  }
  const ultimo = (l: (Dia | "")[]) => (l.every(Boolean) ? l.sort().at(-1) || "" : ""),
    melhor = ultimo(fins[0]),
    provavel = ultimo(fins[1]),
    vazia = !es.length || !total;
  const esperas = p.modelo === "safe" ? dependenciasDe(p).filter((d) => Regras.dependenciaAtrasada(d)).length : 0,
    riscos = p.modelo === "safe" ? riscosDe(p).filter(Regras.riscoAberto).length : 0;
  if (travados) motivos.push(conta(travados, "card bloqueado", "cards bloqueados"));
  if (esperas) motivos.push(conta(esperas, "dependência atrasada", "dependências atrasadas"));
  if (riscos) motivos.push(conta(riscos, "risco sem tratamento", "riscos sem tratamento"));
  if (atrasadas) motivos.push(conta(atrasadas, "tarefa atrasada", "tarefas atrasadas"));
  if (!vazia && !p.escopo) motivos.push("Considera só os cards já criados. Informe o total previsto em Editar");
  const z: Zona | "" = p.fim
    ? "seguro"
    : vazia
      ? prazo && hoje > prazo && ts.length
        ? "risco"
        : atrasadas
          ? "atencao"
          : "seguro"
      : prazo
        ? Regras.zona(melhor, provavel, prazo, hoje, abertos, travados + esperas)
        : "";
  return {
    z,
    melhor,
    provavel,
    vazia,
    abertos,
    falta: abertos,
    feitos,
    total,
    criados: cs.length,
    porEscrever: total - cs.length,
    motivos,
    prazo,
    n,
  };
}

/** "Previsto: 12, faltam escrever 9"; vazio quando tudo já virou card. */
export const faltaEscrever = (v: { total: number; porEscrever: number }) =>
  v.porEscrever > 0
    ? `Previsto: ${v.total}, ${v.porEscrever === 1 ? "falta escrever 1" : "faltam escrever " + v.porEscrever}`
    : "";

/** Quantos cards cabem entre duas datas, pelo que a equipe já entregou. */
export function cabem(
  eq: Equipe,
  de: Dia | undefined,
  ate: Dia | undefined,
  meta: number,
  time?: Alocacao[],
  mais = 0,
) {
  if (!de || !ate || ate < de) return null;
  const hist = historicoDa(eq, "", meta),
    ms = membros(eq),
    cap = Regras.capacidade(de, ate, eq, ms, ausenciasDe(ms), reunioesDa(eq, de, ate), time);
  // `mais`: horas por dia de quem ainda vai entrar na equipe.
  const livre = cap.livre + mais * Regras.diasUteis(de, ate, eq);
  return { ...Regras.compromisso(livre, hist), hist, livre };
}
