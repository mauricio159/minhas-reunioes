import { equipe, equipes, sprintAtual } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { bt, h } from "../nucleo/dom.ts";
import { desenhar, ir } from "../nucleo/navegacao.ts";
import { editarEquipe, editarMembro } from "../telas/equipe.ts";
import { editarProjeto } from "../telas/projeto.ts";
import { editarSprint } from "../telas/sprint.ts";

/** Guarda no navegador só que a pessoa dispensou o guia; nenhum dado dela. */
const Guia = {
  fechado() {
    try {
      return localStorage.getItem("guia") === "fechado";
    } catch {
      return false;
    }
  },
  fechar() {
    try {
      localStorage.setItem("guia", "fechado");
    } catch {
      /* volta a aparecer na próxima visita */
    }
    desenhar();
  },
};

interface Passo {
  nome: string;
  info: string;
  feito: boolean;
  acao: string;
  fazer: () => void;
}

function passos(): Passo[] {
  const eq = equipe();
  return [
    {
      nome: "Crie o projeto",
      info: "É nele que entram as sprints, as reuniões e as tarefas",
      feito: banco.todos("projeto").length > 0,
      acao: "Criar projeto",
      fazer: () => editarProjeto(null),
    },
    {
      nome: "Monte a equipe",
      info: "Horário de trabalho e feriados definem a capacidade",
      feito: equipes().length > 0,
      acao: "Criar equipe",
      fazer: () => editarEquipe(null),
    },
    {
      nome: "Inclua as pessoas",
      info: "Quem desenvolve e quem testa",
      feito: banco.todos("membro").length > 0,
      acao: "Adicionar pessoa",
      fazer: () => eq && editarMembro(null, eq),
    },
    {
      nome: "Abra a sprint",
      info: "A previsão mostra quantos cards cabem com segurança",
      feito: banco.todos("sprint").length > 0,
      acao: "Criar sprint",
      fazer: () => eq && editarSprint(null, eq),
    },
    {
      nome: "Coloque os cards",
      info: "Um para cada entrega da sprint",
      feito: banco.todos("card").length > 0,
      acao: "Abrir o board",
      fazer: () => ir({ v: sprintAtual() ? "board" : "equipe" }),
    },
  ];
}

/** O caminho de quem está começando; some quando o primeiro card existe. */
export function primeirosPassos(sempre = false) {
  const l = passos(),
    vez = l.findIndex((p) => !p.feito);
  if (l[l.length - 1]!.feito || vez < 0 || (!sempre && Guia.fechado())) return null;
  return h(
    "section.passos",
    h("h2", "Primeiros passos"),
    h(
      "ol",
      l.map((p, i) =>
        h(
          "li" + (p.feito ? ".feito" : i === vez ? ".vez" : ""),
          { "aria-current": i === vez && "step" },
          h("span", h("b", p.nome), h("small", p.feito ? "Feito" : p.info)),
          i === vez && bt(p.acao, p.fazer, "azul"),
        ),
      ),
    ),
    !sempre && bt("Agora não", Guia.fechar),
  );
}
