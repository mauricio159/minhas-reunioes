import { norma } from "./pessoas.ts";

export type TipoCaptura = "tarefa" | "card" | "reuniao" | "combinado";

/** O que foi entendido de uma frase como "Enviar proposta amanhã 15h @Bruno #Estoque". */
export interface Captura {
  tipo: TipoCaptura;
  titulo: string;
  /** Data e hora; 0 = a frase não disse quando. */
  quando: number;
  /** A frase disse a hora, e não só o dia. */
  comHora: boolean;
  minutos: number;
  /** Posição na lista de nomes recebida; -1 = não citado. */
  pessoa: number;
  projeto: number;
  sustentacao: boolean;
}

const SEMANA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Com dois-pontos muda sempre; sem eles, só se a palavra não fizer parte do nome: "Card de crédito" é uma tarefa qualquer. */
const SOLTA = "(?!(?:de|do|da|dos|das|um|uma|e|com|para)\\b)(?=\\S)";
const TIPOS: [TipoCaptura, string][] = [
  ["card", "card"],
  ["combinado", "(?:combinado|combinei|combinamos)"],
  ["tarefa", "tarefa"],
];
/** A palavra fica no título: "Reunião com o cliente" continua com esse nome. */
const REUNIAO = /^(?:reuniao|1:1|daily|call|alinhamento)\b/;

const FIM = "(?=\\s|$|[,.])";
const quando = (r: string) => new RegExp("(^|\\s)(?:ate |para |pra |no |na |em )?(?:o |a )?" + r + FIM);
/** Com "na", "até", "próxima" ou "-feira" é dia da semana, sem dúvida. */
const DIA_CERTO = new RegExp(
  `(^|\\s)(?:(?:na |ate |nesta )?(?:a )?(?:proxim[oa] )?)?(${SEMANA.join("|")})[- ]feira${FIM}`,
);
/** Sozinho, só quando fecha a frase ou vem antes da hora: "segunda versão" não é data. */
const DIA_SOLTO = new RegExp(
  `(^|\\s)(?:na |no |ate |nesta |neste )?(?:a |o )?(?:proxim[oa] )?(${SEMANA.join("|")})(?=$|[,.]| (?:as |a )?\\d| @| #| de manha| a tarde| a noite| ao meio)`,
);
const FAIXA =
  /(^|\s)(?:das |de )?(\d{1,2})(?:h(\d{2})?|:(\d{2})) ?(?:as|a|ate|-) ?(\d{1,2})(?:h(\d{2})?|:(\d{2}))(?=\s|$|[,.])/;

const ESTIMATIVA = /(?<!\b(?:as|ate|a|em|das|de))(^|\s)(?:de )?(\d{1,2}) ?h(?:oras?)?(\d{2})?(?=\s|$|[,.])/;

/** Sem acento e em minúsculas, com o mesmo número de letras do original. */
const plano = (s: string) =>
  [...s]
    .map((c) => {
      const x = c.normalize("NFD")[0]!.toLowerCase();
      return x.length === c.length ? x : c;
    })
    .join("");

/** O nome citado depois de @ ou #: vale o começo, e o mais comprido ganha. Devolve posição e quantas letras usou. */
function citado(resto: string, nomes: string[], inteiro = false): [number, number] {
  const alvo = plano(resto);
  let melhor: [number, number] = [-1, 0],
    empate = false;
  nomes.forEach((nome, i) => {
    const n = plano(nome.trim());
    const partes = n.split(/\s+/);
    for (let k = partes.length; k > 0; k--) {
      const p = partes.slice(0, k).join(" ");
      if (p && alvo.startsWith(p) && !/[a-z0-9]/.test(alvo[p.length] || " ")) {
        if (p.length === melhor[1]) empate = true;
        if (p.length > melhor[1]) {
          melhor = [i, p.length];
          empate = false;
        }
        break;
      }
    }
  });
  // Duas pessoas com o mesmo primeiro nome: não escolhe por ninguém.
  if (melhor[0] >= 0) return empate ? [-1, 0] : melhor;
  if (inteiro) return melhor;
  // Começo do nome, se só um serve: "@bru" é Bruno.
  const pedaco = /^[a-z0-9]{2,}/.exec(alvo)?.[0];
  if (!pedaco) return melhor;
  const servem = nomes.flatMap((n, i) =>
    norma(n)
      .split(" ")
      .some((x) => x.startsWith(pedaco))
      ? [i]
      : [],
  );
  return servem.length === 1 ? [servem[0]!, pedaco.length] : melhor;
}

const dia0 = (ms: number, mais = 0) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + mais);
};

/** Entende a frase. Nada é adivinhado: o que não está escrito volta vazio, e o título fica com o resto. `tipo` é o que a tela já sabe. */
export function capturar(
  frase: string,
  agora: number,
  pessoas: string[] = [],
  projetos: string[] = [],
  tipo?: TipoCaptura,
): Captura {
  let s = frase.replace(/\s+/g, " ").trim();
  const c: Captura = {
    tipo: "tarefa",
    titulo: "",
    quando: 0,
    comHora: false,
    minutos: 0,
    pessoa: -1,
    projeto: -1,
    sustentacao: false,
  };
  const tirar = (i: number, n: number) => {
    s = (s.slice(0, i) + " " + s.slice(i + n)).replace(/\s+/g, " ").trim();
  };
  /** Procura no texto sem acento e tira do título o que achou. */
  const achar = (r: RegExp) => {
    const m = r.exec(plano(s));
    if (m) tirar(m.index, m[0].length);
    return m;
  };

  // "Combinado com Bruno testar a API": o nome conhecido, sem @, já diz com quem foi.
  const com = /^(?:combinado|combinei|combinamos) com (?!@)/.exec(plano(s));
  if (com && (!tipo || tipo === "combinado")) {
    const [qual, n] = citado(s.slice(com[0].length), pessoas, true),
      resto = s.slice(com[0].length + n).trim();
    if (qual >= 0 && resto) {
      s = resto;
      c.pessoa = qual;
      tipo = "combinado";
    }
  }
  const certo = TIPOS.find(
    ([t, r]) =>
      achar(new RegExp(`^${r} ?: ?(?=\\S)`)) ||
      (!tipo && achar(new RegExp(`^${r} ${SOLTA}`))) ||
      (t === "combinado" && achar(new RegExp(`^${r} com (?=@)`))),
  );
  if (certo) c.tipo = certo[0];
  else if (tipo) c.tipo = tipo;
  else if (REUNIAO.test(plano(s))) c.tipo = "reuniao";

  for (const [sinal, nomes, campo] of [
    ["@", pessoas, "pessoa"],
    ["#", projetos, "projeto"],
  ] as const) {
    const i = s.search(sinal === "@" ? /(^|\s)@/ : /(^|\s)#/);
    if (i < 0) continue;
    const de = s.indexOf(sinal, i),
      [qual, n] = citado(s.slice(de + 1), nomes);
    if (qual < 0) continue;
    c[campo] = qual;
    tirar(de, n + 1);
  }
  if (achar(/(^|\s)#?sustentacao(?=\s|$)/)) c.sustentacao = true;

  let x: RegExpExecArray | null;
  if ((x = achar(/(^|\s)(?:por |de )?(\d{1,3}) ?min(?:utos)?(?=\s|$|[,.])/))) c.minutos = Number(x[2]);
  else if ((x = achar(/(^|\s)(?:por|durante) (\d{1,2}) ?h(?:oras?)?(\d{2})?(?=\s|$|[,.])/)))
    c.minutos = Number(x[2]) * 60 + Number(x[3] || 0);

  const hoje = dia0(agora);
  const doMes = (d: number, mes: number, ano?: string) => {
    const a = ano ? Number(ano.length === 2 ? "20" + ano : ano) : hoje.getFullYear(),
      r = new Date(a, mes, d);
    if (r.getMonth() !== mes || r.getDate() !== d) return null;
    return !ano && r < hoje ? new Date(a + 1, mes, d) : r;
  };
  let data: Date | null = null;
  if (achar(quando("depois de amanha"))) data = dia0(agora, 2);
  else if (achar(quando("amanha"))) data = dia0(agora, 1);
  else if (achar(quando("hoje"))) data = hoje;
  else if (achar(quando("(?:semana que vem|proxima semana)"))) data = dia0(agora, (8 - hoje.getDay()) % 7 || 7);
  else if ((x = achar(/(^|\s)(?:em|daqui a) (\d{1,2}) dias?(?=\s|$|[,.])/))) data = dia0(agora, Number(x[2]));
  else if ((x = achar(quando("(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?"))))
    data = doMes(Number(x[2]), Number(x[3]) - 1, x[4]);
  else if ((x = achar(quando(`(?:dia )?(\\d{1,2}) de (${MESES.join("|")})[a-z]*`))))
    data = doMes(Number(x[2]), MESES.indexOf(x[3]!));
  else if ((x = achar(quando("dia (\\d{1,2})")))) {
    const n = Number(x[2]),
      r = new Date(hoje.getFullYear(), hoje.getMonth() + (n < hoje.getDate() ? 1 : 0), n);
    data = r.getDate() === n ? r : null;
  } else if ((x = achar(DIA_CERTO) || achar(DIA_SOLTO))) {
    const n = SEMANA.indexOf(x[2]!);
    data = dia0(agora, (n - hoje.getDay() + 7) % 7 || 7);
  }

  // Num card, "6h" é o tamanho do trabalho. Com "às", ou junto de uma data, continua sendo a hora.
  if (c.tipo === "card" && !data && !c.minutos && (x = achar(ESTIMATIVA)))
    c.minutos = Number(x[2]) * 60 + Number(x[3] || 0);

  let hr = -1,
    mi = 0;
  if ((x = achar(FAIXA))) {
    hr = Number(x[2]);
    mi = Number(x[3] || x[4] || 0);
    const fim = Number(x[5]) * 60 + Number(x[6] || x[7] || 0) - hr * 60 - mi;
    if (fim > 0) c.minutos = fim;
  } else if (
    (x = achar(/(?<!\bem)(^|\s)(?:ate as |as |ate |a )?([01]?\d|2[0-3])(?:h(\d{2})?|:(\d{2}))(?=\s|$|[,.])/))
  ) {
    hr = Number(x[2]);
    mi = Number(x[3] || x[4] || 0);
  } else if ((x = achar(/(^|\s)as (\d{1,2})(?=\s|$|[,.])/))) hr = Number(x[2]);
  else if (achar(/(^|\s)(?:ao |ate o |ate )?meio[- ]dia(?=\s|$|[,.])/)) hr = 12;
  else if (achar(/(^|\s)(?:de|pela) manha(?=\s|$|[,.])/)) hr = 9;
  else if (achar(/(^|\s)(?:de|a) tarde(?=\s|$|[,.])/)) hr = 14;
  else if (achar(/(^|\s)(?:de|a) noite(?=\s|$|[,.])/)) hr = 19;
  if (hr > 23 || mi > 59) hr = -1;

  if (data || hr >= 0) {
    const q = (d: Date) =>
      new Date(d.getFullYear(), d.getMonth(), d.getDate(), hr < 0 ? 18 : hr, hr < 0 ? 0 : mi).getTime();
    c.quando = q(data || hoje);
    c.comHora = hr >= 0;
    // Só a hora, e ela já passou: é amanhã.
    if (!data && c.quando <= agora) c.quando = q(dia0(agora, 1));
  }

  s = s
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, "")
    .trim();
  c.titulo = s && s[0]!.toUpperCase() + s.slice(1);
  return c;
}
