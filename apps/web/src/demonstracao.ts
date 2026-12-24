import * as Regras from "@sprintos/regras";
import { banco, nuvem } from "./dados.ts";
import { ui } from "./nucleo/estado.ts";
import { desenhar } from "./nucleo/navegacao.ts";
import { DIA, zero } from "./nucleo/texto.ts";

import { gravarCard } from "./telas/card.ts";
import type { Papel, Participante, Tipo } from "@sprintos/regras";
import type { Mudanca } from "@sprintos/dados";

/** n dias a partir de hoje, na hora dada. */
const d = (n: number, hr: number, m = 0) => zero(Date.now() + n * DIA).getTime() + hr * 3600000 + m * 60000;
const g = <T extends Tipo>(t: T, x: Mudanca<T>) => banco.gravar(t, x).id;
const gente = (...n: string[]): Participante[] => n.map((x, i) => ({ n: x, e: "", r: 1, o: i === 0 }));

/** Duas sprints de uma equipe, uma encerrada e uma em andamento. */
function sprints(projeto: string) {
  /** n dias úteis a partir de hoje. */
  const w = (n: number, hr: number, m = 0) => {
    let k = 0,
      passo = Math.sign(n),
      falta = Math.abs(n);
    const util = () => Regras.util(Regras.chave(d(k, 12)));
    while (!util()) k -= 1;
    while (falta) {
      k += passo;
      if (util()) falta--;
    }
    return d(k, hr, m);
  };
  const k = (n: number) => Regras.chave(w(n, 12)),
    eq = (ui.equipeId = g("equipe", {
      nome: "Plataforma",
      ini: 8,
      fim: 18,
      almoco: 12,
      horas: 8,
      feriados: [0, 1].flatMap((n) => Regras.nacionais(new Date().getFullYear() + n)),
    }));
  const m = (nome: string, papel: Papel, x: Mudanca<"membro"> = {}) =>
      g("membro", { equipe: eq, nome, papel, status: "ATIVO", sprints: 4, email: "", ...x }),
    ana = m("Ana Souza", "DEV"),
    bruno = m("Bruno Lima", "DEV"),
    davi = m("Davi Rocha", "DEV", { sprints: 1 }),
    carla = m("Carla Dias", "QA");
  const s0 = g("sprint", {
      projeto,
      equipe: eq,
      nome: "Sprint 11",
      inicio: k(-15),
      fim: k(-6),
      meta: 12,
      encerrada: w(-6, 18),
      levou: 1,
    }),
    s = g("sprint", { projeto, equipe: eq, nome: "Sprint 12", inicio: k(-5), fim: k(4), meta: 12, encerrada: 0 });
  banco.gravar("projeto", { id: projeto, inicio: w(-15, 8) });
  const c = (sp: string, nome: string, dev: string, x: Mudanca<"card">) =>
    gravarCard({ nome, dev, qa: carla, ...x }, banco.um("sprint", sp)!);
  c(s0, "Tela de login", ana, {
    status: "DONE",
    inicio: w(-15, 9),
    qaIni: w(-14, 10),
    qaFim: w(-14, 15),
    fim: w(-14, 16),
  });
  c(s0, "Cadastro de itens", bruno, {
    status: "DONE",
    inicio: w(-12, 9),
    qaIni: w(-11, 10),
    qaFim: w(-10, 11),
    fim: w(-9, 9),
  });
  c(s, "API de estoque", ana, {
    status: "DONE",
    inicio: w(-5, 9),
    qaIni: w(-4, 14),
    qaFim: w(-3, 11),
    fim: w(-2, 10),
  });
  c(s, "Importar planilha", bruno, {
    status: "DONE",
    inicio: w(-5, 9),
    qaIni: w(-4, 14),
    qaFim: w(-2, 12),
    fim: w(-2, 15),
    retrabalhos: [{ i: w(-3, 9), f: w(-3, 16), m: "Data no formato errado" }],
    logs: [{ q: w(-3, 9), t: "Bug: Data no formato errado" }],
  });
  c(s, "Relatório de saldo", ana, { status: "REVIEW", inicio: w(-2, 9), qaIni: w(-1, 14) });
  c(s, "Permissões por perfil", bruno, {
    status: "DOING",
    inicio: w(-2, 9),
    prazo: w(1, 18),
    bloqueios: [{ i: w(-1, 14), f: 0, m: "Aguardando acesso ao servidor" }],
  });
  c(s, "Filtro por categoria", davi, { status: "DOING", inicio: w(-1, 9), transbordos: 1 });
  c(s, "Exportar para Excel", "", {});
  c(s, "Tela de histórico", davi, { prazo: w(3, 18) });
  g("ausencia", { membro: davi, de: k(2), ate: k(2), horas: 8 });
  for (let i = -5; i <= 4; i++)
    g("reuniao", {
      agenda: 1,
      conta: "voce@empresa.com.br",
      projeto: null,
      titulo: "Daily Plataforma",
      tipo: "Daily",
      inicio: w(i, 9),
      fim: w(i, 9, 30),
      local: "Teams",
      pessoas: gente("Ana Souza", "Bruno Lima", "Davi Rocha", "Carla Dias"),
    });
  const u = g("reuniao", {
    agenda: 1,
    conta: "voce@empresa.com.br",
    projeto: null,
    titulo: "1:1 com Ana",
    tipo: "1:1",
    inicio: w(-2, 15),
    fim: w(-2, 15, 30),
    local: "Teams",
    pessoas: gente("Você", "Ana Souza"),
  });
  g("nota", {
    projeto: null,
    reuniao: u,
    texto: "Quer liderar a próxima integração. Combinamos que ela apresenta o desenho da API para o time.",
    criado: w(-2, 16),
  });
  g("feedback", { membro: ana, sprint: s0, texto: "Entregou o login sem bugs e ajudou o Davi a começar." });
}

/** Abre o site com dados inventados. Nada é salvo. */
export function demonstrar() {
  nuvem.demo = true;
  for (const [email, ligada] of [
    ["voce@empresa.com.br", 1],
    ["voce@gmail.com", 1],
  ] as const)
    g("conta", { email, ligada });
  const p = g("projeto", {
    nome: "Novo sistema de estoque",
    descricao: "Trocar a planilha por um sistema até o fim do próximo mês.",
    inicio: d(-16, 0),
    prazo: d(37, 18),
    fim: 0,
  });
  const r1 = g("reuniao", {
    projeto: p,
    agenda: 1,
    conta: "voce@empresa.com.br",
    tipo: "Apresentação",
    titulo: "Kick-off",
    inicio: d(-15, 10),
    fim: d(-15, 11),
    local: "Teams",
    pessoas: gente("Ana Souza", "Bruno Lima", "Carla Dias", "Eu"),
  });
  const r2 = g("reuniao", {
    projeto: p,
    agenda: 1,
    conta: "voce@empresa.com.br",
    tipo: "Alinhamento",
    titulo: "Alinhamento com TI",
    inicio: d(-7, 14),
    fim: d(-7, 15),
    local: "Teams",
    pessoas: gente("Ana Souza", "Bruno Lima", "Eu"),
  });
  g("reuniao", {
    projeto: p,
    agenda: 1,
    conta: "voce@empresa.com.br",
    tipo: "Apresentação",
    titulo: "Apresentação do protótipo",
    inicio: d(0, 17),
    fim: d(0, 17, 30),
    local: "Teams",
    pessoas: gente("Carla Dias", "Ana Souza", "Eu"),
  });
  g("nota", { projeto: p, reuniao: r1, texto: "Definidos objetivo, prazo e responsáveis.", criado: d(-15, 11) });
  g("nota", {
    projeto: p,
    reuniao: r2,
    texto:
      "A migração começa pela planilha atual. Bruno envia os acessos antes do teste, e a Ana confere os itens críticos.",
    criado: d(-7, 15),
  });
  const t = (titulo: string, responsavel: string, prazo: number, mais: Mudanca<"tarefa"> = {}) =>
    g("tarefa", {
      projeto: p,
      reuniao: null,
      titulo,
      responsavel,
      contato: "",
      prazo,
      aviso: 60,
      estado: 0,
      adiamentos: 0,
      fim: 0,
      ...mais,
    });
  t("Levantar itens críticos", "Ana Souza", d(-8, 18), { reuniao: r1, estado: 1, fim: d(-9, 16) });
  t("Enviar lista de acessos", "Bruno Lima", d(-1, 18), { reuniao: r2 });
  t("Validar planilha de migração", "", d(0, 23, 30), { reuniao: r2 });
  t("Preparar treinamento", "Carla Dias", d(16, 9));
  t("Renovar certificado digital", "", d(1, 9), { projeto: null });
  sprints(p);
  ui.tela = { v: "painel" };
  ui.sel = null;
  desenhar();
}
