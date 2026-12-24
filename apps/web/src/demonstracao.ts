import * as Regras from "@sprintos/regras";
import { banco, nuvem } from "./dados.ts";
import { ui } from "./nucleo/estado.ts";
import { desenhar } from "./nucleo/navegacao.ts";
import { DIA, zero } from "./nucleo/texto.ts";

import { gravarCard, gravarNoBacklog } from "./telas/card.ts";
import type { Papel, Participante, Tipo } from "@sprintos/regras";
import type { Mudanca } from "@sprintos/dados";

/** n dias a partir de hoje, na hora dada. */
const d = (n: number, hr: number, m = 0) => zero(Date.now() + n * DIA).getTime() + hr * 3600000 + m * 60000;
const g = <T extends Tipo>(t: T, x: Mudanca<T>) => banco.gravar(t, x).id;
const gente = (...n: string[]): Participante[] => n.map((x, i) => ({ n: x, e: "", r: 1, o: i === 0 }));

/** Duas equipes em dois projetos, com sprints encerradas para mostrar a evolução. A Ana está nas duas. */
function sprints(projeto: string, outro: string) {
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
  /** Sprints mais antigas: [cards do dev, dias de cada um]. */
  const velha = (
    n: number,
    de: number,
    ate: number,
    l: [string, string, number, string?][],
    levou: number,
    x: Mudanca<"sprint"> = {},
  ) => {
    const id = g("sprint", {
      projeto,
      equipe: eq,
      nome: "Sprint " + n,
      inicio: k(de),
      fim: k(ate),
      meta: 12,
      encerrada: w(ate, 18),
      levou,
      time: [
        { m: ana, h: 8 },
        { m: bruno, h: 8 },
        { m: carla, h: 8 },
      ],
      ref: { livre: 160, seguro: 5, limite: 7, meta: 12 },
      ...x,
    });
    l.forEach(([nome, dev, dias, bug], i) => {
      const a = de + i * 2;
      gravarCard(
        {
          nome,
          dev,
          qa: carla,
          status: "DONE",
          inicio: w(a, 9),
          qaIni: w(a + Math.floor(dias), 9 + Math.round((dias % 1) * 8)),
          qaFim: w(a + Math.floor(dias) + 1, 11),
          fim: w(a + Math.floor(dias) + 1, 15),
          retrabalhos: bug ? [{ i: w(a + 1, 10), f: w(a + 1, 14), m: bug }] : [],
        },
        banco.um("sprint", id)!,
      );
    });
    return id;
  };
  const s8 = velha(
    8,
    -45,
    -36,
    [
      ["Modelo de dados", ana, 2.5, "Campo faltando"],
      ["Tela inicial", bruno, 2.8, "Layout quebrado"],
    ],
    3,
  );
  const s9 = velha(
    9,
    -35,
    -26,
    [
      ["Cadastro de fornecedor", ana, 2, "Validação do CNPJ"],
      ["Busca", bruno, 2.4],
      ["Menu", ana, 1.5],
    ],
    2,
  );
  velha(
    10,
    -25,
    -16,
    [
      ["Entrada de nota", ana, 1.5],
      ["Saída de item", bruno, 1.8, "Saldo negativo"],
      ["Etiquetas", ana, 1.2],
      ["Perfis", bruno, 1.5],
    ],
    1,
  );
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
    s = g("sprint", {
      projeto,
      equipe: eq,
      nome: "Sprint 12",
      inicio: k(-5),
      fim: k(4),
      meta: 12,
      encerrada: 0,
      time: [
        { m: ana, h: 5 },
        { m: bruno, h: 8 },
        { m: davi, h: 8 },
        { m: carla, h: 8 },
      ],
      ref: { livre: 190, seguro: 9, limite: 12, meta: 12 },
      objetivo: "Filial 3 consulta e movimenta o estoque sem planilha",
    });
  const acao = (titulo: string, responsavel: string, x: Mudanca<"tarefa">) =>
    g("tarefa", {
      titulo,
      responsavel,
      projeto,
      reuniao: null,
      contato: "",
      aviso: 60,
      estado: 0,
      adiamentos: 0,
      fim: 0,
      prazo: w(4, 18),
      tipo: "melhoria",
      sprint: s,
      criado: w(-6, 17),
      ...x,
    });
  banco.gravar("sprint", {
    id: s0,
    objetivo: "Primeira versão do cadastro no ar",
    retro: {
      alcance: 1,
      bem: "Login pronto cedo e sem bugs.",
      mudar: "Cards chegaram ao QA todos no fim.",
      acoes: [
        acao("Mandar cards menores para o QA ao longo da sprint", "Bruno Lima", {}),
        acao("Combinar os critérios de aceite antes de começar cada card", "Ana Souza", { estado: 1, fim: w(-3, 11) }),
      ],
      em: w(-6, 17),
    },
  });
  banco.gravar("projeto", { id: projeto, inicio: w(-45, 8) });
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
  c(s, "Exportar para Excel", "", { criado: w(-34, 9) });
  c(s, "Tela de histórico", davi, { prazo: w(3, 18), criado: w(-24, 9) });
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
  g("feedback", {
    membro: ana,
    sprint: s0,
    texto: "Entregou o login sem bugs e ajudou o Davi a começar.",
    criado: w(-6, 17),
  });
  g("feedback", {
    membro: ana,
    sprint: s8,
    texto: "Conhece bem o domínio. Precisa validar os campos com a operação antes de codificar.",
    criado: w(-36, 17),
  });
  const co = (membro: string, sprint: string, texto: string, prazo: number, x: Mudanca<"combinado"> = {}) =>
    g("combinado", { membro, sprint, texto, prazo, estado: 0, fim: 0, ...x });
  co(ana, s8, "Validar os campos com a operação antes de começar o card", w(-26, 18), {
    criado: w(-36, 17),
    estado: 1,
    fim: w(-27, 10),
  });
  co(ana, s9, "Escrever testes para as regras de saldo", w(-6, 18), { criado: w(-26, 17), estado: 1, fim: w(-8, 16) });
  co(ana, s0, "Apresentar o desenho da API para o time", w(3, 18), { criado: w(-6, 17) });
  co(bruno, s0, "Quebrar cards com mais de dois dias", w(-1, 18), { criado: w(-6, 17) });

  // A segunda equipe, em outro projeto, divide a Ana com a primeira.
  const eq2 = g("equipe", { nome: "Integrações", ini: 8, fim: 18, almoco: 12, horas: 8, feriados: [] }),
    m2 = (nome: string, papel: Papel, x: Mudanca<"membro"> = {}) =>
      g("membro", { equipe: eq2, nome, papel, status: "ATIVO", sprints: 2, email: "", ...x }),
    ana2 = m2("Ana Souza", "DEV", { pessoa: ana }),
    edu = m2("Eduardo Reis", "DEV"),
    gabi = m2("Gabriela Melo", "QA");
  const i1 = g("sprint", {
    projeto: outro,
    equipe: eq2,
    nome: "Sprint 1",
    inicio: k(-3),
    fim: k(6),
    meta: 10,
    encerrada: 0,
    time: [
      { m: ana2, h: 3 },
      { m: edu, h: 8 },
      { m: gabi, h: 4 },
    ],
    ref: { livre: 110, seguro: 9, limite: 11, meta: 10 },
  });
  const c2 = (nome: string, dev: string, x: Mudanca<"card"> = {}) =>
    gravarCard({ nome, dev, qa: gabi, ...x }, banco.um("sprint", i1)!);
  c2("Conector do ERP", edu, { status: "DOING", inicio: w(-2, 9) });
  c2("Contrato da API de pedidos", ana2, {
    status: "DONE",
    inicio: w(-3, 13),
    qaIni: w(-2, 11),
    qaFim: w(-2, 16),
    fim: w(-1, 10),
  });
  c2("Fila de reenvio", "");
  [
    ["Relatório por filial", 16],
    ["Inventário com leitor de código", 24],
    ["Aviso de estoque mínimo", 8],
  ].forEach(([nome, estimativa], i) =>
    gravarNoBacklog({
      nome: String(nome),
      estimativa: Number(estimativa),
      projeto,
      ordem: i + 1,
      criado: w(-34 + i * 12, 9),
    }),
  );
  gravarNoBacklog({ nome: "Consulta de frete", projeto: outro, ordem: 1 });
  const fora = (titulo: string, responsavel: string, x: Mudanca<"tarefa">) =>
    g("tarefa", {
      projeto,
      reuniao: null,
      titulo,
      responsavel,
      contato: "",
      prazo: 0,
      aviso: -1,
      estado: 0,
      adiamentos: 0,
      fim: 0,
      ...x,
    });
  fora("Corrigir saldo travado na filial 3", "Bruno Lima", {
    sprint: s,
    tipo: "sustentacao",
    minutos: 180,
    prazo: w(1, 12),
  });
  fora("Reiniciar a carga noturna", "Ana Souza", {
    sprint: s,
    tipo: "sustentacao",
    minutos: 60,
    criado: w(-3, 9),
    estado: 1,
    fim: w(-3, 11),
  });
  fora("Liberar acesso do novo analista", "Davi Rocha", { sprint: s, prazo: w(1, 17) });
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
  t("Levantar itens críticos", "Ana Souza", d(-8, 18), { reuniao: r1, estado: 1, fim: d(-9, 16), criado: d(-15, 11) });
  t("Enviar lista de acessos", "Bruno Lima", d(-1, 18), { reuniao: r2, criado: d(-7, 15) });
  t("Validar planilha de migração", "", d(0, 23, 30), { reuniao: r2 });
  t("Preparar treinamento", "Carla Dias", d(16, 9));
  t("Renovar certificado digital", "", d(1, 9), { projeto: null });
  const p2 = g("projeto", {
    nome: "Integração com o ERP",
    descricao: "Ligar pedidos e estoque ao ERP da empresa.",
    inicio: d(-4, 0),
    prazo: d(60, 18),
    fim: 0,
    escopo: 14,
  });
  sprints(p, p2);
  ui.tela = { v: "agenda" };
  ui.sel = null;
  desenhar();
}
