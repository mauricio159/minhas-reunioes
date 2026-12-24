import * as Regras from "@sprintos/regras";
import { combinadosDe, fatosDe, participacoes, somar, vencido } from "../consultas/evolucao.ts";
import { pauta } from "../consultas/pauta.ts";
import { compromissos } from "../consultas/pessoas.ts";
import { projetoDa } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { avisar } from "../nucleo/avisos.ts";
import { $, h } from "../nucleo/dom.ts";
import { comAno, conta, curto, hs, junta, nt } from "../nucleo/texto.ts";
import type { Pessoa } from "../consultas/pessoas.ts";

/** Uma folha para levar ao 1:1: assuntos, números, combinados e o que aconteceu nos últimos 90 dias. */
export function pdfPessoa(p: Pessoa) {
  const partes = participacoes(p),
    t = somar(partes),
    co = combinadosDe(p),
    desde = Date.now() - 90 * 86400000,
    fatos = fatosDe(p).filter((f) => f.de >= desde && f.tipo !== "combinado"),
    res = (a: string, b: string) => h("div", h("span", a), h("b", b)),
    quadro = (titulos: string[], linhas: string[][]) =>
      h(
        "table",
        h(
          "thead",
          h(
            "tr",
            titulos.map((x) => h("th", x)),
          ),
        ),
        h(
          "tbody",
          linhas.map((l) =>
            h(
              "tr",
              l.map((x) => h("td", x)),
            ),
          ),
        ),
      ),
    assuntos = pauta(p);
  $("#papel")?.replaceChildren(
    h("div.pre", "Conversa 1:1"),
    h("h1", p.nome),
    h(
      "p.i",
      junta(
        p.lugares
          .filter((m) => m.status !== "INATIVO")
          .map((m) => `${m.papel === "QA" ? "QA" : "Dev"} em ${banco.um("equipe", m.equipe)?.nome}`)
          .join(", "),
        compromissos(p)
          .map((x) => `${hs(x.h)} por dia em ${projetoDa(x.s)?.nome || x.s.nome}`)
          .join(", "),
      ),
    ),
    h(
      "div.res",
      res("Cards prontos", `${t.prontos} de ${t.cards}`),
      res("Nota média", t.nota == null ? "Sem nota" : nt(t.nota)),
      res("Horas por card", hs(t.tempo)),
      res("Combinados", `${co.filter((c) => c.estado === 1).length} de ${co.length}`),
    ),
    ...(assuntos.length
      ? [
          h("h2", "Para conversar"),
          h(
            "ul",
            assuntos.map((x) => h("li", x)),
          ),
        ]
      : []),
    ...(co.length
      ? [
          h("h2", "Combinados"),
          quadro(
            ["O quê", "Até", "Situação"],
            [...co]
              .sort((a, b) => Number(!!a.estado) - Number(!!b.estado) || b.criado - a.criado)
              .slice(0, 20)
              .map((c) => [
                c.texto,
                c.prazo ? curto(c.prazo) : "Sem prazo",
                c.estado === 1 ? "Cumprido" : c.estado === 2 ? "Não cumprido" : vencido(c) ? "Vencido" : "Em aberto",
              ]),
          ),
        ]
      : []),
    ...(partes.length
      ? [
          h("h2", "Sprint a sprint"),
          quadro(
            ["Sprint", "Projeto", "Cards", "Horas por card", "Nota", "Bugs"],
            [...partes]
              .reverse()
              .slice(0, 8)
              .map((x) => [
                x.s.nome,
                x.projeto?.nome || "Sem projeto",
                x.testados.length
                  ? conta(x.testados.length, "testado", "testados")
                  : `${x.prontos.length} de ${x.meus.length}`,
                hs(x.tempo),
                x.nota == null ? "Sem nota" : nt(x.nota),
                String(x.bugs),
              ]),
          ),
        ]
      : []),
    ...(fatos.length
      ? [
          h("h2", "Últimos 90 dias"),
          quadro(
            ["Data", "O que foi", "Detalhe"],
            fatos.map((f) => [
              curto(f.de) + (f.ate > f.de && Regras.chave(f.ate) !== Regras.chave(f.de) ? " a " + curto(f.ate) : ""),
              junta(f.nome, f.titulo),
              junta(f.horas ? hs(f.horas) : "", f.situacao, ...f.textos),
            ]),
          ),
        ]
      : []),
    h("div.ge", "Gerado em " + comAno(Date.now()) + ". Contém dados pessoais: guarde com cuidado."),
  );
  const antes = document.title;
  document.title = "1a1 " + p.nome;
  $("#avisos")?.replaceChildren();
  window.print();
  document.title = antes;
  avisar('Para salvar, escolha "Salvar como PDF" na janela de impressão');
}
