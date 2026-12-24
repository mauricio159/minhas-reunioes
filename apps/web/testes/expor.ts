/* Só para os testes de tela: deixa as funções do site ao alcance do navegador de teste. */
import * as Regras from "@sprintos/regras";
import * as previsao from "../src/consultas/previsao.ts";
import * as sprints from "../src/consultas/sprints.ts";
import { banco, nuvem } from "../src/dados.ts";
import { ui } from "../src/nucleo/estado.ts";
import * as navegacao from "../src/nucleo/navegacao.ts";
import { gravarCard } from "../src/telas/card.ts";
import { restaurar } from "../src/telas/copia.ts";
import { novaTarefa } from "../src/telas/tarefas.ts";
import "../src/main.ts";

Object.assign(window, {
  Regras,
  ...previsao,
  ...sprints,
  ...navegacao,
  banco,
  nuvem,
  ui,
  gravarCard,
  restaurar,
  novaTarefa,
});
