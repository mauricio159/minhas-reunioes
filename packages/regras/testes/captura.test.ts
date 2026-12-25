import assert from "node:assert/strict";
import { describe, test } from "node:test";
import * as R from "../src/index.ts";
import type { Card } from "../src/index.ts";

process.env.TZ = "America/Sao_Paulo";
/** Quinta-feira, 24 de dezembro de 2026, 15:00. */
const AGORA = new Date("2026-12-24T15:00").getTime(),
  GENTE = ["Ana Souza", "Bruno Lima", "Carla Dias", "Ana Paula"],
  PROJETOS = ["Novo sistema de estoque", "Integração com o ERP"];
const ler = (s: string) => {
  const c = R.capturar(s, AGORA, GENTE, PROJETOS),
    d = new Date(c.quando - 3 * 3600000).toISOString().slice(0, 16);
  return [
    c.tipo,
    c.titulo,
    c.quando ? d : "",
    c.minutos || "",
    GENTE[c.pessoa] || "",
    PROJETOS[c.projeto] || "",
    c.sustentacao ? "sustentacao" : "",
  ].join("|");
};

/** As mesmas frases são conferidas no app (testes/Teste.java). */
export const FRASES: [string, string][] = [
  [
    "Enviar proposta amanhã 15h @Bruno #Integração",
    "tarefa|Enviar proposta|2026-12-25T15:00||Bruno Lima|Integração com o ERP|",
  ],
  ["ligar para o cliente", "tarefa|Ligar para o cliente|||||"],
  ["Revisar contrato até sexta", "tarefa|Revisar contrato|2026-12-25T18:00||||"],
  ["Enviar a segunda versão do contrato", "tarefa|Enviar a segunda versão do contrato|||||"],
  ["Publicar na segunda-feira às 9", "tarefa|Publicar|2026-12-28T09:00||||"],
  ["card: Filtro por data #novo sistema @carla", "card|Filtro por data|||Carla Dias|Novo sistema de estoque|"],
  ["Reunião com fornecedor amanhã das 14h às 15h30", "reuniao|Reunião com fornecedor|2026-12-25T14:00|90|||"],
  ["1:1 com Ana terça 10:30 por 1h", "reuniao|1:1 com Ana|2026-12-29T10:30|60|||"],
  [
    "Combinado: mostrar o desenho da API dia 5 @Ana Paula",
    "combinado|Mostrar o desenho da API|2027-01-05T18:00||Ana Paula||",
  ],
  ["Pagar boleto 10/01", "tarefa|Pagar boleto|2027-01-10T18:00||||"],
  ["Entregar relatório 12 de janeiro, 30 min", "tarefa|Entregar relatório|2027-01-12T18:00|30|||"],
  ["Corrigir login em 3 dias sustentação", "tarefa|Corrigir login|2026-12-27T18:00||||sustentacao"],
  ["Tomar café 9h", "tarefa|Tomar café|2026-12-25T09:00||||"],
  ["Conferir saldo hoje de noite", "tarefa|Conferir saldo|2026-12-24T19:00||||"],
  ["Falar com @joao amanhã", "tarefa|Falar com @joao|2026-12-25T18:00||||"],
  ["Ana @ana amanhã", "tarefa|Ana @ana|2026-12-25T18:00||||"],
  ["Testar 31/02", "tarefa|Testar|||||"],
  ["Renovar licença semana que vem", "tarefa|Renovar licença|2026-12-28T18:00||||"],
  ["Ter acesso ao servidor depois de amanhã ao meio-dia", "tarefa|Ter acesso ao servidor|2026-12-26T12:00||||"],
  ["card", "tarefa|Card|||||"],
  ["Card de crédito vencido", "tarefa|Card de crédito vencido|||||"],
  ["Card filtro por data", "card|Filtro por data|||||"],
  ["Combinei com @Carla revisar os testes sexta", "combinado|Revisar os testes|2026-12-25T18:00||Carla Dias||"],
  ["Combinado: avaliar o PR em 24h @Bruno hoje", "combinado|Avaliar o PR em 24h|2026-12-24T18:00||Bruno Lima||"],
  ["Card: tela de login 6h", "card|Tela de login||360|||"],
  ["Card: publicar a tela às 9h", "card|Publicar a tela|2026-12-25T09:00||||"],
  ["card relatório sexta 15h", "card|Relatório|2026-12-25T15:00||||"],
  ["combinado com bruno testar a api hoje", "combinado|Testar a api|2026-12-24T18:00||Bruno Lima||"],
  ["Combinei com Ana revisar", "tarefa|Combinei com Ana revisar|||||"],
  ["Combinado com o fornecedor", "tarefa|Combinado com o fornecedor|||||"],
];

describe("captura", () => {
  test("a tela já sabe que é card: o nome fica inteiro", () => {
    const c = (s: string) => R.capturar(s, AGORA, GENTE, PROJETOS, "card");
    assert.deepEqual([c("Card um").tipo, c("Card um").titulo], ["card", "Card um"]);
    assert.deepEqual([c("tarefa: ligar").tipo, c("tarefa: ligar").titulo], ["tarefa", "Ligar"]);
    assert.equal(c("Reunião de status na tela").tipo, "card");
  });
  for (const [frase, espera] of FRASES) test(frase, () => assert.equal(ler(frase), espera));
});

describe("foco", () => {
  const c = (dev: string, status: string) => ({ id: "x", dev, status, criado: 50, inicio: 0 }) as Card;
  test("avisa só quem passa do limite", () => {
    const l = [c("a", "DOING"), c("a", "DOING"), c("a", "DOING"), c("b", "DOING"), c("b", "REVIEW"), c("", "DOING")];
    assert.deepEqual(
      R.acimaDoLimite(l, 2).map((x) => [x.dev, x.cards.length]),
      [["a", 3]],
    );
    assert.equal(R.limiteDe({}), 2);
    assert.equal(R.limiteDe({ limite: 1 }), 1);
  });
  test("o card registrado depois conta desde o começo da sprint dele", () => {
    assert.equal(R.nasceu(c("a", "TODO")), 50);
    assert.equal(R.nasceu(c("a", "TODO"), 30), 30);
    assert.equal(R.nasceu({ ...c("a", "DOING"), inicio: 20 }, 30), 20);
  });
  test("os cards prontos sugerem se o objetivo foi alcançado", () => {
    assert.deepEqual(
      [R.alcanceProvavel(7, 7), R.alcanceProvavel(4, 7), R.alcanceProvavel(2, 7), R.alcanceProvavel(0, 0)],
      [1, 2, 3, 1],
    );
  });
  test("combinado de hoje e vencido pedem atenção", () => {
    assert.equal(R.pedeAtencao({ estado: 0, prazo: 10 }, 20), true);
    assert.equal(R.pedeAtencao({ estado: 0, prazo: 30 }, 20), false);
    assert.equal(R.pedeAtencao({ estado: 1, prazo: 10 }, 20), false);
    assert.equal(R.pedeAtencao({ estado: 0, prazo: 0 }, 20), false);
  });
});
