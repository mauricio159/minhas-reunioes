import assert from "node:assert/strict";
import { describe, test } from "node:test";
import * as R from "../src/index.ts";
import type { Card, Membro, Reuniao } from "../src/index.ts";

process.env.TZ = "America/Sao_Paulo";
const t = (s: string) => new Date(s).getTime();
const jornada = { feriados: [] as string[] };
const perto = (a: number | null, b: number, m?: string) => assert.equal(a?.toFixed(3), b.toFixed(3), m);

const pessoa = (id: string, nome: string, papel: "DEV" | "QA", email = "") =>
  ({ id, equipe: "e", nome, email, papel, status: "ATIVO", sprints: 3 }) as Membro;
const EQUIPE = [pessoa("a", "Ana Souza", "DEV", "ana@x.com"), pessoa("b", "Bruno", "DEV"), pessoa("c", "Carla", "QA")];
const UMA = [{ id: "e" }] as R.Equipe[];
const reuniao = (de: string, ate: string, pessoas: Reuniao["pessoas"], x: Partial<Reuniao> = {}) =>
  ({ inicio: t(de), fim: t(ate), pessoas, ...x }) as Reuniao;
const card = (x: Partial<Card>) =>
  ({ id: "1", status: "TODO", inicio: 0, qaIni: 0, qaFim: 0, fim: 0, bloqueios: [], retrabalhos: [], ...x }) as Card;

describe("calendário", () => {
  test("dias úteis, com e sem feriado", () => {
    assert.equal(R.diasUteis("2026-12-07", "2026-12-18", jornada), 10);
    assert.equal(R.diasUteis("2026-12-18", "2026-12-18", jornada), 1);
    assert.equal(R.diasUteis("2026-12-21", "2027-01-01", { feriados: ["2026-12-25", "2027-01-01"] }), 8);
  });
  test("o dia não muda à noite", () => assert.equal(R.chave(t("2026-12-09T21:30")), "2026-12-09"));
  test("feriados nacionais, com a Sexta-Feira Santa", () => {
    assert.equal(R.nacionais(2026)[1], "2026-04-03");
    assert.equal(R.nacionais(2027)[1], "2027-03-26");
    assert.equal(R.nacionais(2026).length, 10);
  });
});

describe("horas de trabalho", () => {
  test("só dentro da jornada, sem almoço, noite e fim de semana", () => {
    assert.equal(R.horas([[t("2026-12-07T22:00"), t("2026-12-08T10:00")]], jornada), 2);
    assert.equal(R.horas([[t("2026-12-07T08:00"), t("2026-12-07T18:00")]], jornada), 8);
    assert.equal(R.horas([[t("2026-12-04T17:00"), t("2026-12-07T09:00")]], jornada), 2);
  });
  test("nunca passa de 8 h por dia nem de 40 h por semana", () => {
    assert.equal(R.horas([[t("2026-12-07T07:00"), t("2026-12-07T23:00")]], { ini: 7, fim: 23, horas: 12 }), 8);
    const c = R.capacidade("2026-12-07", "2026-12-11", { ...jornada, horas: 10, fim: 20 }, EQUIPE.slice(0, 1), [], []);
    assert.equal(c.livre, 40);
  });
  test("quanto sobra de hoje", () => {
    perto(R.sobraHoje(t("2026-12-07T13:00"), jornada), 0.625);
    assert.equal(R.sobraHoje(t("2026-12-07T21:00"), jornada), 0);
    assert.equal(R.sobraHoje(t("2026-12-06T10:00"), jornada), 0);
  });
});

describe("reuniões e capacidade", () => {
  const daily = reuniao("2026-12-07T09:00", "2026-12-07T10:00", [
    { n: "Ana Souza", e: "", r: 1 },
    { n: "Bruno Lima", e: "", r: 1 },
    { n: "Carla", e: "", r: 1 },
  ]);
  const outra = reuniao("2026-12-07T09:30", "2026-12-07T10:30", [
    { n: "X", e: "ANA@x.com", r: 0 },
    { n: "Bruno Lima", e: "", r: 3 },
  ]);
  const cap = (au: R.Ausencia[], rs: Reuniao[]) => R.capacidade("2026-12-07", "2026-12-18", jornada, EQUIPE, au, rs);
  const falta = (de: string, ate: string, horas: number) => ({ membro: "a", de, ate, horas }) as R.Ausencia;

  test("dois devs em dez dias", () => assert.equal(cap([], []).livre, 160));
  test("ausência conta só dentro do período", () => {
    assert.equal(cap([falta("2026-12-08", "2026-12-09", 4)], []).ausencias, 8);
    assert.equal(cap([falta("2026-11-08", "2026-11-08", 8)], []).ausencias, 0);
  });
  test("sobrepostas contam uma vez; recusada não conta", () => assert.equal(cap([], [daily, outra]).reunioes, 2.5));
  test("de qual equipe é a reunião", () => {
    assert.equal(R.equipeDa(daily, UMA, EQUIPE), "e");
    assert.equal(R.equipeDa(outra, UMA, EQUIPE), null);
    assert.equal(R.equipeDa({ ...outra, tipo: "1:1" }, UMA, EQUIPE), "e");
    assert.equal(R.membroDa({ ...outra, tipo: "1:1" }, EQUIPE)?.id, "a");
    assert.equal(R.equipeDa({ ...daily, equipe: "-" }, UMA, EQUIPE), null);
  });
});

describe("tempo e nota do card", () => {
  test("espera de PR não pesa na nota", () => {
    const c = card({
      status: "DONE",
      inicio: t("2026-12-07T08:00"),
      qaIni: t("2026-12-07T15:00"),
      qaFim: t("2026-12-07T17:00"),
      fim: t("2026-12-10T17:00"),
    });
    const x = R.tempos(c, jornada);
    assert.deepEqual([x.conta, x.qa, x.pr, R.notaCard(c, jornada, 8)], [6, 2, 25, 10]);
  });
  test("bloqueio dentro do QA desconta uma vez", () => {
    const x = R.tempos(
      card({
        status: "DONE",
        inicio: t("2026-12-07T08:00"),
        qaIni: t("2026-12-08T08:00"),
        qaFim: t("2026-12-08T18:00"),
        fim: t("2026-12-08T18:00"),
        bloqueios: [{ i: t("2026-12-08T08:00"), f: t("2026-12-08T18:00"), m: "" }],
      }),
      jornada,
    );
    assert.deepEqual([x.conta, x.qa, x.bloqueio], [8, 0, 8]);
  });
  test("retrabalho entra na nota e sai do QA", () => {
    const x = R.tempos(
      card({
        status: "DONE",
        inicio: t("2026-12-07T08:00"),
        qaIni: t("2026-12-07T12:00"),
        qaFim: t("2026-12-08T18:00"),
        fim: t("2026-12-08T18:00"),
        retrabalhos: [{ i: t("2026-12-08T08:00"), f: t("2026-12-08T12:00"), m: "" }],
      }),
      jornada,
    );
    assert.deepEqual([x.retrabalho, x.conta, x.qa], [4, 8, 10]);
  });
  test("cada etapa ganha a hora em que aconteceu", () => {
    let c = card({});
    const vai = (para: R.Status, q: string) => (c = { ...c, ...R.mover(c, para, t(q)) });
    vai("DOING", "2026-12-07T08:00");
    vai("REVIEW", "2026-12-07T12:00");
    c = { ...c, ...R.bug(c, "x", t("2026-12-07T14:00")) };
    assert.equal(c.status, "DOING");
    assert.equal(c.qaFim, t("2026-12-07T14:00"));
    vai("REVIEW", "2026-12-07T16:00");
    assert.equal(c.retrabalhos[0]?.f, t("2026-12-07T16:00"));
    vai("DONE", "2026-12-07T17:00");
    const x = R.tempos(c, jornada);
    assert.deepEqual([x.conta, x.qa, R.conferir(c)], [6, 2, ""]);
    vai("DOING", "2026-12-08T09:00");
    assert.equal(c.fim, 0);
  });
  test("sem tempo registrado, sem nota", () => {
    const c = card({});
    assert.equal(R.notaCard({ ...c, ...R.mover(c, "DONE", t("2026-12-07T08:00")) }, jornada, 8), null);
  });
  test("datas fora de ordem são explicadas", () =>
    assert.equal(R.conferir(card({ inicio: 5, fim: 3 })), "O fim está antes de uma etapa anterior"));
});

describe("contas", () => {
  test("sem escolha, só conta de empresa vai para o site", () => {
    assert.equal(R.contaNoSite({ email: "eu@empresa.com.br" }), true);
    assert.equal(R.contaNoSite({ email: "eu@gmail.com" }), false);
    assert.equal(R.contaNoSite({ email: "eu@outlook.com.br" }), false);
    assert.equal(R.contaNoSite({ email: "My calendar" }), false);
  });
  test("a escolha da pessoa vence", () => {
    assert.equal(R.contaNoSite({ email: "eu@gmail.com", site: 1 }), true);
    assert.equal(R.contaNoSite({ email: "eu@empresa.com.br", site: 0 }), false);
  });
});

describe("SAFe", () => {
  test("prioridade: custo de esperar sobre o tamanho", () => {
    assert.equal(R.wsjf({ valor: 8, urgencia: 5, reducao: 3, tamanho: 2 }), 8);
    assert.equal(R.wsjf({ valor: 8, urgencia: 5, reducao: 3, tamanho: 0 }), 0);
  });
  test("previsibilidade: o não comprometido só soma no entregue", () => {
    const o = (valor: number, real: number, extra = 0) => ({ valor, real, extra });
    assert.equal(R.previsibilidade([o(8, 7), o(5, 5), o(3, 1, 1)]), 100);
    assert.equal(R.previsibilidade([o(8, 4)]), 50);
    assert.equal(R.previsibilidade([o(8, 0)]), null, "ainda não avaliado");
  });
  test("dependência atrasa no dia seguinte ao combinado", () => {
    const agora = t("2026-12-24T10:00");
    assert.equal(R.dependenciaAtrasada({ ate: "2026-12-24", feita: 0 }, agora), false);
    assert.equal(R.dependenciaAtrasada({ ate: "2026-12-23", feita: 0 }, agora), true);
    assert.equal(R.dependenciaAtrasada({ ate: "2026-12-23", feita: 5 }, agora), false);
  });
});

describe("previsão", () => {
  const noDia = (d: string) => {
    const c = R.capacidade(d, d, jornada, EQUIPE, [], []);
    return { total: c.livre, por: c.porMembro };
  };
  const cheia = { livre: 160, extra: 20, levou: 2, horas: Array<number>(10).fill(12) };
  const h = R.historico([cheia], 8);

  test("hora extra encarece o card", () => assert.deepEqual([h.melhor, h.provavel], [12, 18]));
  test("quantos cards cabem", () => assert.deepEqual(R.compromisso(160, h), { seguro: 8, limite: 13 }));
  test("sem histórico usa a meta", () => {
    assert.equal(R.historico([], 8).n, 0);
    assert.equal(R.compromisso(160, R.historico([], 8)).seguro, 17);
  });
  test("sprint folgada não encarece; a cheia vai até o dobro", () => {
    const folgada = { livre: 240, extra: 0, levou: 0, horas: [10, 10] };
    perto(R.historico([folgada], 8).provavel, 11.765);
    assert.equal(R.historico([{ ...folgada, levou: 1 }], 8).provavel, 20);
  });
  test("valem as três últimas", () => {
    const s = { livre: 80, extra: 0, levou: 0, horas: [8] };
    assert.equal(R.historico([s, s, s, s], 8).n, 3);
  });
  test("dia em que acaba", () => {
    const livre = (h: number) => ({ h, quem: "" });
    assert.equal(R.termino([livre(16), livre(16)], "2026-12-07", noDia), "2026-12-08");
    assert.equal(R.termino([livre(24)], "2026-12-07", noDia), "2026-12-09", "um card é de uma pessoa só");
    const daAna = Array(3).fill({ h: 8, quem: "a" }) as R.Carga[];
    assert.equal(R.termino(daAna, "2026-12-10", noDia), "2026-12-14", "a fila da pessoa pula o fim de semana");
    assert.equal(R.termino([], "2026-12-07", noDia), "2026-12-07");
    assert.equal(
      R.termino([livre(1)], "2026-12-07", () => ({ total: 0, por: new Map() })),
      "",
    );
  });
  test("quanto falta em cada card", () => {
    const falta = (x: Partial<Card>, gasto: number, provavel = false) => R.resta(card(x), gasto, h, provavel);
    assert.equal(falta({}, 0), 12);
    assert.equal(falta({ estimativa: 6 }, 0, true), 9);
    assert.equal(falta({ status: "DOING" }, 4), 8);
    assert.equal(falta({ status: "DOING" }, 10), 3, "nunca menos que um quarto");
    assert.equal(falta({ status: "REVIEW" }, 9), 0);
    assert.equal(falta({ status: "DONE" }, 9, true), 0);
  });
  test("seguro, atenção ou em risco", () => {
    const z = (melhor: string, provavel: string, falta = 3, travados = 0) =>
      R.zona(melhor, provavel, "2026-12-12", "2026-12-08", falta, travados);
    assert.equal(z("2026-12-10", "2026-12-12"), "seguro");
    assert.equal(z("2026-12-10", "2026-12-14"), "atencao");
    assert.equal(z("2026-12-10", "2026-12-10", 3, 1), "atencao");
    assert.equal(z("2026-12-10", ""), "atencao");
    assert.equal(z("2026-12-14", "2026-12-18"), "risco");
    assert.equal(z("", "", 0), "seguro");
  });
  test("a próxima sprint", () =>
    assert.deepEqual(R.proxima({ nome: "Sprint 12", inicio: "2026-12-07", fim: "2026-12-18" }, jornada), {
      nome: "Sprint 13",
      inicio: "2026-12-21",
      fim: "2027-01-01",
    }));
});

describe("pessoas em várias equipes e alocação", () => {
  const cap = (time?: R.Alocacao[], faltas: R.Ausencia[] = []) =>
    R.capacidade("2026-12-07", "2026-12-11", { ...jornada, horas: 8 }, EQUIPE, faltas, [], time);
  test("sem alocação, todo dev ativo; com alocação, só quem está nela", () => {
    assert.equal(cap().livre, 80);
    assert.equal(cap([]).livre, 80);
    assert.equal(cap([{ m: "a", h: 4 }]).livre, 20);
    assert.equal(cap([{ m: "a", h: 12 }]).livre, 40, "ninguém passa de 8 h por dia");
    assert.equal(cap([{ m: "c", h: 8 }]).livre, 0, "QA não entra na conta dos devs");
  });
  test("a ausência pesa em cada equipe só pela parte dela", () => {
    const falta = [{ membro: "a", de: "2026-12-07", ate: "2026-12-07", horas: 8 }] as R.Ausencia[];
    assert.equal(cap([{ m: "a", h: 4 }], falta).livre, 16);
    assert.equal(cap([{ m: "a", h: 8 }], falta).livre, 32);
  });
  test("quem saiu da equipe continua nos números da sprint em que foi alocado", () => {
    const saiu = [{ ...EQUIPE[0]!, status: "INATIVO" as const }];
    assert.equal(R.capacidade("2026-12-07", "2026-12-11", jornada, saiu, [], [], [{ m: "a", h: 8 }]).livre, 40);
  });
  test("no empate entre equipes, a reunião é da mais antiga, em qualquer ordem", () => {
    const l = [
        { id: "nova", criado: 2 },
        { id: "velha", criado: 1 },
      ] as R.Equipe[],
      ms = l.map((e) => ({ ...EQUIPE[0]!, id: "m" + e.id, equipe: e.id, pessoa: "a" })),
      r = { pessoas: [{ n: "Ana Souza", e: "" }], tipo: "1:1" };
    assert.equal(R.equipeDa(r, l, ms), "velha");
    assert.equal(R.equipeDa(r, [...l].reverse(), ms), "velha");
  });
  test("a mesma pessoa em equipes diferentes", () => {
    assert.equal(R.chavePessoa({ id: "a" }), "a");
    assert.equal(R.chavePessoa({ id: "z", pessoa: "a" }), "a");
  });
});

test("de onde a tarefa veio", () => {
  assert.equal(R.origem({ reuniao: null }), "pontual");
  assert.equal(R.origem({ reuniao: "r" }), "reuniao");
  assert.equal(R.origem({ reuniao: "r", tipo: "sustentacao" }), "sustentacao");
});

describe("backlog", () => {
  const s = { id: "s2", equipe: "e2" };
  test("o que não começou volta limpo; o que começou guarda a história com o tempo parado", () => {
    assert.deepEqual(R.paraBacklog(card({ dev: "a", qa: "c" }), 5), {
      id: "1",
      sprint: "",
      equipe: "",
      dev: "",
      qa: "",
    });
    const c = card({ dev: "a", status: "DOING", inicio: t("2026-12-07T08:00") }),
      fora = { ...c, ...R.paraBacklog(c, t("2026-12-07T12:00")) };
    assert.equal(fora.dev, "a");
    perto(R.tempos(fora, jornada, t("2026-12-09T18:00")).conta, 4);
    const volta = { ...fora, ...R.paraSprint(fora, s, "a2", "", t("2026-12-10T08:00")) };
    assert.equal(volta.equipe, "e2");
    perto(R.tempos(volta, jornada, t("2026-12-10T10:00")).conta, 6);
    assert.equal(R.bloqueado(volta), false);
  });
});

test("pontos: soma os prontos e o total; card sem pontos conta zero", () => {
  const l = [{ status: "DONE", pontos: 3 }, { status: "TODO", pontos: 5 }, { status: "DOING" }] as Card[];
  assert.deepEqual(R.pontos(l), { feitos: 3, total: 8 });
  assert.deepEqual(R.pontos([]), { feitos: 0, total: 0 });
});
