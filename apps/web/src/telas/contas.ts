import { contaNoSite } from "@sprintos/regras";
import { topo } from "../componentes/basicos.ts";
import { banco } from "../dados.ts";
import { avisar } from "../nucleo/avisos.ts";
import { h } from "../nucleo/dom.ts";
import { desenhar } from "../nucleo/navegacao.ts";

import type { Conta } from "@sprintos/regras";

export function telaContas() {
  const l = banco.todos("conta").sort((a, b) => a.email.localeCompare(b.email));
  return [
    topo("Contas de e-mail", "As contas da agenda do celular. Cada escolha vale aqui, no app e no widget."),
    h(
      "section",
      { style: "max-width:640px" },
      l.length
        ? [
            l.map(cartaoConta),
            h(
              "p.suave",
              { style: "margin-top:16px" },
              "Compromissos sem outras pessoas ficam só no celular. Para mostrar um deles, abra-o no app e ligue Mostrar no site.",
            ),
          ]
        : h("p.suave", "As contas aparecem aqui depois que o celular sincronizar."),
    ),
  ];
}

function cartaoConta(c: Conta) {
  const chave = (nome: string, info: string, sim: boolean, mudar: (sim: boolean) => string) =>
    h(
      "label.chave",
      h("span", h("b", nome), h("small", info)),
      h("input", {
        type: "checkbox",
        role: "switch",
        checked: sim,
        onchange: (e) => {
          const aviso = mudar(e.target.checked);
          desenhar();
          avisar(aviso);
        },
      }),
    );
  const noSite = contaNoSite(c);
  return h(
    "div.conta",
    chave(
      c.email,
      c.ligada ? "Ligada" : "Desligada: reuniões escondidas em todos os lugares, sem apagar nada",
      !!c.ligada,
      (sim) => {
        banco.gravar("conta", { id: c.id, ligada: sim ? 1 : 0 });
        return sim ? "Conta ligada. As reuniões voltam quando o celular sincronizar" : "Conta desligada";
      },
    ),
    !!c.ligada &&
      chave("Reuniões no site", noSite ? "Aparecem aqui e no Google Drive" : "Ficam só no celular", noSite, (sim) => {
        banco.gravar("conta", { id: c.id, site: sim ? 1 : 0 });
        return sim
          ? "As reuniões chegam quando o celular sincronizar"
          : "As reuniões saem daqui e do Drive quando o celular sincronizar";
      }),
  );
}
