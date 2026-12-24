import { escolhaTema } from "../componentes/basicos.ts";
import { CLIENTE } from "../config.ts";
import { nuvem } from "../dados.ts";
import { demonstrar } from "../demonstracao.ts";
import { mensagem } from "../nucleo/avisos.ts";
import { $, bt, h } from "../nucleo/dom.ts";
import { iniciar } from "../sessao.ts";

/** Primeira tela: entrar com o Google ou ver a demonstração. */
export function entrada(erro?: string) {
  const falta = !CLIENTE;
  const entrar = async () => {
    try {
      await nuvem.entrar(false);
      await iniciar();
    } catch (e) {
      entrada(mensagem(e));
    }
  };
  $("#app")?.replaceChildren(
    h(
      "div.entrada",
      h(
        "div",
        h("h1", "SprintOS"),
        h("p", "Sprints, equipe e feedback junto das reuniões, projetos e tarefas do seu celular."),
        falta && h("div.faixa.ruim", "Falta preencher o ID do cliente do Google em config.ts."),
        erro && h("div.faixa.ruim", { role: "alert" }, erro),
        h(
          "div.acoes",
          !falta && bt("Entrar com Google", entrar, "azul"),
          bt("Ver demonstração", demonstrar, falta ? "azul" : ""),
        ),
        h(
          "p.suave",
          "O site só enxerga os arquivos que ele e o app criaram no seu Drive. Nenhum dado seu fica gravado neste computador: ao fechar a página, é preciso entrar de novo.",
        ),
        h("p.suave", h("a", { href: "privacidade.html" }, "Política de privacidade")),
        escolhaTema(),
      ),
    ),
  );
}
