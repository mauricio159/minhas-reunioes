/** Desenhos de linha, 24 x 24. Herdam a cor do texto. */
const DESENHOS = {
  hoje: "M5 6h14v13H5zM5 10h14M9 4v4M15 4v4M9 14.5l2 2 4-4",
  reuniao:
    "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.500 19a5.500 5.500 0 0 1 11 0M16 5.500a3 3 0 0 1 0 5.500M17.500 14a5.500 5.500 0 0 1 3 5",
  tarefa: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.500 12.200l2.500 2.500 4.500-5",
  linha:
    "M7 4v16M12 7h8M12 17h6M7 8.500a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600zM7 18.800a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600z",
  painel: "M5 19V11M12 19V5M19 19v-5",
  board: "M4 5h4.500v14H4zM9.800 5h4.500v9H9.800zM15.500 5H20v11h-4.500z",
  backlog: "M4 6h16M4 12h16M4 18h10",
  equipe: "M12 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM5 20a7 7 0 0 1 14 0",
  feedback: "M4 5h16v11H10l-4.500 4v-4H4zM8.500 9.500h7M8.500 12.500h4",
  projeto: "M4 7h6l2 2.500h8V19H4z",
  ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  mais: "M12 5v14M5 12h14",
  card: "M5 5.500h14v13H5zM8.500 9.500h7M8.500 13h4.500",
  combinado: "M4 12.500l4 4L17 7M12 15.500l1.500 1.500L21 9.500",
  alerta: "M12 4l9 15.500H3zM12 10v4.500M12 17v.200",
  retro: "M5 12a7 7 0 1 0 2.300-5.200M5 4.500V8h3.500",
  fechar: "M6 6l12 12M18 6L6 18",
} as const;
export type NomeIcone = keyof typeof DESENHOS;

export function icone(nome: NomeIcone) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"),
    p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("class", "icone");
  p.setAttribute("d", DESENHOS[nome]);
  s.append(p);
  return s;
}
