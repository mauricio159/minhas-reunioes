import { anexos } from "../consultas/agenda.ts";
import { banco, nuvem } from "../dados.ts";
import { avisar } from "../nucleo/avisos.ts";
import { $, h } from "../nucleo/dom.ts";
import { comAno, curto } from "../nucleo/texto.ts";
import { montar } from "./linha-do-tempo.ts";
import type { Nota, Projeto } from "@sprintos/regras";

/** Histórico do projeto para imprimir ou salvar em PDF. */
export async function pdf(p: Projeto) {
  const l = montar(p),
    ts = banco.todos("tarefa").filter((t) => t.projeto === p.id && t.estado !== 2);
  avisar("Preparando o PDF");
  const nota = async (n: Nota) => {
    const fotos: HTMLImageElement[] = [],
      nomes: string[] = [];
    for (const a of anexos(n.id)) {
      const u = a.mime?.startsWith("image/") && fotos.length < 6 ? await nuvem.abrir(a).catch(() => null) : null;
      const img = u && h("img", { src: u, alt: a.nome });
      if (
        img &&
        (await img.decode().then(
          () => true,
          () => false,
        ))
      )
        fotos.push(img);
      else nomes.push(a.nome);
    }
    return [
      n.texto && h("div.n", n.texto),
      fotos.length > 0 && h("div.fotos", fotos),
      nomes.length > 0 && h("div.i", "Anexos: " + nomes.join(", ")),
    ];
  };
  const linhas: HTMLElement[] = [];
  for (const i of l)
    linhas.push(
      h(
        "div.li" + (i.cls && "." + i.cls),
        h("span.q", curto(i.q)),
        h("span.no" + (i.no && "." + i.no)),
        h(
          "div",
          h("div.cab", h("b", (i.tipo === "reuniao" ? "Reunião: " : "") + i.titulo), i.info && h("div.i", i.info)),
          await Promise.all(i.notas.map(nota)),
        ),
        h("span.f", i.fim),
      ),
    );
  const res = (a: string, b: string) => h("div", h("span", a), h("b", b));
  $("#papel")?.replaceChildren(
    h("div.pre", "Histórico do projeto"),
    h("h1", p.nome),
    h(
      "div.res",
      res("Início", p.inicio ? comAno(p.inicio) : "Sem data"),
      res(p.fim ? "Concluído" : "Entrega", p.fim || p.prazo ? comAno(p.fim || p.prazo) : "Sem prazo"),
      res("Reuniões", String(l.filter((i) => i.tipo === "reuniao").length)),
      res("Tarefas prontas", ts.filter((t) => t.estado === 1).length + " de " + ts.length),
    ),
    ...linhas,
    h("div.ge", "Gerado em " + comAno(Date.now())),
  );
  const antes = document.title;
  document.title = "Historico " + p.nome;
  $("#avisos")?.replaceChildren();
  window.print();
  document.title = antes;
  avisar('Para salvar, escolha "Salvar como PDF" na janela de impressão');
}
