import { topo } from "../componentes/basicos.ts";
import { banco } from "../dados.ts";
import { avisar } from "../nucleo/avisos.ts";
import { h } from "../nucleo/dom.ts";
import { desenhar } from "../nucleo/navegacao.ts";

import type { Conta } from "@sprintos/regras";

export function telaContas() {
  const l = banco.todos("conta").sort((a, b) => a.email.localeCompare(b.email));
  const chave = (c: Conta) =>
    h(
      "label.chave",
      h(
        "span",
        h("b", c.email),
        h(
          "small",
          c.ligada ? "Reuniões aparecem no site, no app e no widget" : "Reuniões escondidas em todos os lugares",
        ),
      ),
      h("input", {
        type: "checkbox",
        role: "switch",
        checked: !!c.ligada,
        onchange: (e) => {
          banco.gravar("conta", { id: c.id, ligada: e.target.checked ? 1 : 0 });
          desenhar();
          avisar(
            e.target.checked ? "Conta ligada. As reuniões voltam quando o celular sincronizar" : "Conta desligada",
          );
        },
      }),
    );
  return [
    topo(
      "Contas de e-mail",
      "Desligar uma conta esconde as reuniões dela, com as anotações e tarefas. Nada é apagado: ao religar, tudo volta.",
    ),
    h(
      "section",
      { style: "max-width:640px" },
      l.length ? l.map(chave) : h("p.suave", "As contas aparecem aqui depois que o celular sincronizar."),
    ),
  ];
}
