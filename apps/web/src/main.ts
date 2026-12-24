import { atalhos, pintarTela } from "./casca.ts";
import { aoDesenhar, desenhar } from "./nucleo/navegacao.ts";
import { Tema } from "./nucleo/tema.ts";
import { vigiar } from "./sessao.ts";

Tema.restaurar();
aoDesenhar(pintarTela);
atalhos();
vigiar();
desenhar();
