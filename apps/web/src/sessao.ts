import { situacao } from "./casca.ts";
import { banco, nuvem } from "./dados.ts";
import { avisar, confirmar, mensagem } from "./nucleo/avisos.ts";
import { $ } from "./nucleo/dom.ts";
import { ui } from "./nucleo/estado.ts";
import { desenhar } from "./nucleo/navegacao.ts";
import { gravarPendentes } from "./nucleo/rascunhos.ts";
import { entrada } from "./telas/entrada.ts";

const A_CADA = 20000;
let relogio: ReturnType<typeof setInterval> | undefined;
/** Chegou coisa nova enquanto a pessoa digitava: redesenha quando ela terminar. */
let atrasado = false;

/** O campo de registrar fica com o cursor depois de salvar: vazio, não segura a atualização da tela. */
const campoVazio = () => {
  const c = document.activeElement;
  return c instanceof HTMLInputElement && c.name === "captura" && !c.value && c.closest("main") !== null;
};

/** Não redesenha por cima de quem está digitando ou com uma janela aberta. */
const digitando = () =>
  $("dialog[open]") !== null ||
  (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "") && !campoVazio());

const temAlgoASalvar = () => banco.sujo && !nuvem.demo;

/** Depois do login: busca os dados e passa a sincronizar de tempos em tempos. */
export async function iniciar() {
  desenhar();
  await nuvem.sincronizar();
  desenhar();
  clearInterval(relogio);
  relogio = setInterval(() => {
    if (!document.hidden && !nuvem.precisa) void nuvem.sincronizar();
  }, A_CADA);
}

/** O acesso do Google dura 1 hora; aqui ele é pedido de novo. */
export async function renovar() {
  try {
    await nuvem.entrar(true);
    await nuvem.sincronizar();
    desenhar();
  } catch (e) {
    avisar(mensagem(e));
  }
}

export async function sair() {
  gravarPendentes();
  const encerrar = () => {
    clearInterval(relogio);
    nuvem.sair();
    ui.tela = { v: "agenda" };
    ui.sel = null;
    entrada();
  };
  if (temAlgoASalvar()) {
    await nuvem.sincronizar();
    if (banco.sujo)
      return confirmar("Sair sem salvar?", "As últimas mudanças não chegaram ao Drive.", "Sair assim mesmo", encerrar);
  }
  encerrar();
}

/** Liga a página à sincronização: o que fazer quando algo chega, ao sair e ao voltar. */
export function vigiar() {
  nuvem.aoMudar = (chegou) => {
    const s = $("#situacao");
    if (s) s.textContent = situacao();
    if (!chegou && !nuvem.erro && !nuvem.precisa && !$(".faixa")) return;
    if (digitando()) atrasado = true;
    else if (s) {
      const volta = campoVazio();
      desenhar();
      if (volta) $<HTMLInputElement>("main input[name=captura]")?.focus({ preventScroll: true });
    }
  };
  document.addEventListener("focusout", () =>
    setTimeout(() => {
      if (!atrasado || digitando()) return;
      atrasado = false;
      desenhar();
    }, 200),
  );
  window.addEventListener("beforeunload", (e) => {
    gravarPendentes();
    if (temAlgoASalvar()) e.preventDefault();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void nuvem.sincronizar();
  });
}
