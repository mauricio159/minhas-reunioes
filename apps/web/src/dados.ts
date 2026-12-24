import { Banco, GoogleDrive, Sincronizador } from "@sprintos/dados";
import { CLIENTE } from "./config.ts";

/** Único lugar que escolhe onde os dados ficam. */
export const banco = new Banco();
export const nuvem = new Sincronizador(banco, new GoogleDrive(CLIENTE));
