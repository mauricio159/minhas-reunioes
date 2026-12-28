/** O vocabulário do sistema. Site, servidor e app usam os mesmos nomes de campo. */

/** Hora em milissegundos desde 1970; 0 = não aconteceu ou não foi informado. */
export type Instante = number;
/** Dia no fuso de quem usa, como "2026-12-24". */
export type Dia = string;
/** Início e fim, em milissegundos. */
export type Intervalo = [Instante, Instante];

export interface Registro {
  id: string;
  criado: Instante;
  mudado: Instante;
  apagado: number;
}

export interface Projeto extends Registro {
  nome: string;
  descricao: string;
  inicio: Instante;
  prazo: Instante;
  fim: Instante;
  /** "safe": o projeto é um PI. Vazio: projeto com sprints. */
  modelo?: "" | "safe";
  /** Total de cards previsto; 0 = não informado. */
  escopo?: number;
  site?: number;
}

/** Participante. r: 0 sem resposta, 1 confirmou, 2 talvez, 3 recusou. o: organiza. */
export interface Participante {
  n: string;
  e: string;
  r?: number;
  o?: boolean;
}

export interface Reuniao extends Registro {
  projeto: string | null;
  titulo: string;
  tipo: string;
  inicio: Instante;
  fim: Instante;
  local: string;
  pessoas: Participante[];
  conta?: string;
  /** 1 = veio da agenda do celular. */
  agenda?: number;
  /** Equipe escolhida à mão; "-" = nenhuma; vazio = automático. */
  equipe?: string | null;
  membro?: string | null;
  site?: number;
}

export interface Nota extends Registro {
  projeto: string | null;
  reuniao: string | null;
  texto: string;
}

export interface Anexo extends Registro {
  nota: string;
  nome: string;
  mime: string;
  tamanho: number;
  drive: string | null;
}

/** Trabalho que aparece no caminho, fora do backlog. estado: 0 aberta, 1 feita, 2 cancelada. */
export interface Tarefa extends Registro {
  projeto: string | null;
  reuniao: string | null;
  titulo: string;
  responsavel: string;
  contato: string;
  prazo: Instante;
  aviso: number;
  estado: number;
  adiamentos: number;
  fim: Instante;
  minutos?: number;
  /** "sustentacao": manter no ar o que já existe. "melhoria": ação da retrospectiva. Vazio: pontual. A que nasce em reunião se sabe por `reuniao`. */
  tipo?: "" | "sustentacao" | "melhoria";
  /** Sprint em que ela pesa; vazio = pelo projeto e pelo prazo. */
  sprint?: string | null;
}

export interface Conta extends Registro {
  email: string;
  ligada: number;
  /** As reuniões vão para o site? Sem escolha, vale a regra de `contaNoSite`. */
  site?: number;
}

export interface Jornada {
  ini: number;
  fim: number;
  almoco: number;
  horas: number;
  feriados: Dia[];
  meta?: number;
}

export interface Equipe extends Registro, Jornada {
  nome: string;
  /** Cards em andamento por pessoa; vazio = o padrão. */
  limite?: number;
}

export type Papel = "DEV" | "QA";
export type Situacao = "ATIVO" | "FERIAS" | "INATIVO";

/** O lugar de uma pessoa numa equipe. Quem está em várias equipes tem um para cada, com a mesma `pessoa`. */
export interface Membro extends Registro {
  equipe: string;
  /** O que liga os lugares da mesma pessoa; vazio = o próprio id. */
  pessoa?: string;
  nome: string;
  email: string;
  papel: Papel;
  status: Situacao;
  sprints: number;
}

export interface Ausencia extends Registro {
  membro: string;
  de: Dia;
  ate: Dia;
  horas: number;
}

/** Quem entra na sprint e com quantas horas por dia. */
export interface Alocacao {
  m: string;
  h: number;
}

/** Os números combinados quando a sprint começou; servem para comparar no fim. */
export interface Referencia {
  livre: number;
  seguro: number;
  limite: number;
  meta: number;
}

export interface Sprint extends Registro {
  projeto: string | null;
  equipe: string;
  nome: string;
  inicio: Dia;
  fim: Dia;
  /** Meta de horas por card. */
  meta: number;
  /** Hora em que foi concluída; 0 = aberta. */
  encerrada: Instante;
  /** 1 = iteração de inovação e planejamento do SAFe. */
  ip?: number;
  /** Quantos cards passaram para a sprint seguinte. */
  levou?: number;
  /** Sem alocação, vale todo dev ativo da equipe, com a jornada dela. */
  time?: Alocacao[];
  ref?: Referencia;
  /** O que a sprint precisa entregar, numa frase. */
  objetivo?: string;
  retro?: Retro | null;
}

/** O que a equipe aprendeu. As ações são tarefas do tipo "melhoria" na sprint seguinte. */
export interface Retro {
  /** 1 alcançado, 2 em parte, 3 não alcançado; 0 = sem objetivo. */
  alcance: number;
  bem: string;
  mudar: string;
  /** Ids das tarefas criadas. */
  acoes: string[];
  em: Instante;
}

/** Trecho com início, fim (0 = ainda aberto) e motivo. */
export interface Periodo {
  i: Instante;
  f: Instante;
  m: string;
}

export interface Comentario {
  q: Instante;
  t: string;
}

export type Status = "TODO" | "DOING" | "REVIEW" | "DONE";

/** Trabalho planejado. */
export interface Card extends Registro {
  /** Vazio = no backlog do projeto. */
  sprint: string;
  equipe: string;
  projeto: string | null;
  reuniao: string | null;
  nome: string;
  dev: string;
  qa: string;
  status: Status;
  inicio: Instante;
  qaIni: Instante;
  qaFim: Instante;
  fim: Instante;
  prazo: Instante;
  bloqueios: Periodo[];
  retrabalhos: Periodo[];
  logs: Comentario[];
  transbordos: number;
  ordem?: number;
  /** SAFe: a feature que este card ajuda a entregar. */
  feature?: string | null;
  estimativa?: number;
  /** Tamanho relativo dado pela equipe no planejamento; 0 = sem pontos. */
  pontos?: number;
  extra?: number;
}

export interface Feedback extends Registro {
  membro: string;
  sprint: string;
  texto: string;
}

/** O que foi acordado com a pessoa. estado: 0 em aberto, 1 cumprido, 2 não cumprido. */
export interface Combinado extends Registro {
  membro: string;
  sprint: string | null;
  texto: string;
  prazo: Instante;
  estado: number;
  fim: Instante;
}

/** SAFe: objetivo do PI, com o valor combinado e o entregue. */
export interface Objetivo extends Registro {
  projeto: string;
  nome: string;
  valor: number;
  real: number;
  /** 1 = não comprometido. */
  extra: number;
}

/** SAFe: algo útil para quem usa, que cabe num PI e se divide em cards. Notas relativas, de 1 a 20. */
export interface Feature extends Registro {
  projeto: string;
  nome: string;
  /** Hipótese de benefício: o que melhora, e para quem. */
  beneficio: string;
  /** Critérios de aceite. */
  aceite: string;
  valor: number;
  urgencia: number;
  /** Quanto reduz de risco ou abre de oportunidade. */
  reducao: number;
  tamanho: number;
  /** Iteração em que está prevista; dela vem também a equipe. */
  sprint: string | null;
}

/** SAFe: o que uma equipe precisa receber de outra. */
export interface Dependencia extends Registro {
  projeto: string;
  nome: string;
  /** Equipe que precisa. */
  equipe: string;
  /** Equipe que entrega; vazio = alguém de fora. */
  de: string;
  ate: Dia;
  /** Hora em que foi entregue; 0 = pendente. */
  feita: Instante;
}

/** Tratamento do risco (ROAM): resolvido, com dono, aceito ou mitigado. Vazio = ainda não discutido. */
export type Tratamento = "" | "resolvido" | "dono" | "aceito" | "mitigado";
export interface Risco extends Registro {
  projeto: string;
  nome: string;
  tratamento: Tratamento;
  dono: string;
}

/** Tipo de registro e o formato dele. */
export interface Registros {
  projeto: Projeto;
  reuniao: Reuniao;
  nota: Nota;
  anexo: Anexo;
  tarefa: Tarefa;
  conta: Conta;
  equipe: Equipe;
  membro: Membro;
  sprint: Sprint;
  card: Card;
  ausencia: Ausencia;
  feedback: Feedback;
  combinado: Combinado;
  objetivo: Objetivo;
  feature: Feature;
  dependencia: Dependencia;
  risco: Risco;
}
export type Tipo = keyof Registros;

export type Zona = "seguro" | "atencao" | "risco";
export interface Historico {
  n: number;
  melhor: number;
  provavel: number;
}
export interface Encerrada {
  livre: number;
  extra: number;
  levou: number;
  horas: number[];
}
/** Trabalho que falta e quem o tem; quem vazio = qualquer pessoa. */
export interface Carga {
  h: number;
  quem: string;
}
export interface Livre {
  total: number;
  por: Map<string, number>;
}
export type Tempos = Record<"dev" | "retrabalho" | "qa" | "pr" | "bloqueio" | "lead" | "conta", number>;
