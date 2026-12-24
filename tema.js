"use strict";
/* Aparência clara, escura ou igual à do computador. Só esta escolha fica guardada no navegador; nenhum dado da pessoa. */
const Tema = {
  atual: "auto",
  usar(v) { this.atual = ["claro", "escuro"].includes(v) ? v : "auto"; if (this.atual === "auto") delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = this.atual; },
  escolher(v) { this.usar(v); try { localStorage.setItem("tema", this.atual); } catch (e) { /* vale só até fechar a página */ } },
};
try { Tema.usar(localStorage.getItem("tema")); } catch (e) { /* segue o computador */ }
