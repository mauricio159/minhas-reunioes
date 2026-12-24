# SprintOS

Sprints, equipe, feedback, reuniões, projetos e tarefas num lugar só. O site conversa com o app Android Minhas Reuniões pelo Google Drive de quem usa.

No ar: https://mauricio159.github.io/minhas-reunioes/

## Onde fica cada coisa

```
apps/web/              o site
  src/nucleo/          elementos da página, datas, avisos, navegação e tema
  src/consultas/       perguntas aos dados: sprint atual, previsão, gargalos, o que pede atenção
  src/componentes/     peças usadas em várias telas
  src/telas/           uma tela por arquivo
  estilos/             um arquivo por assunto
  publico/             páginas e ícone, antes da montagem
packages/regras/       tipos e cálculos, sem tela nem banco
packages/dados/        banco em memória, sincronização e armazém
publicado/             site montado; gerado, não editar
index.html             idem
```

A frase que registra tudo é lida em `packages/regras/src/captura.ts`. As mesmas frases são conferidas aqui e no app.

Quem depende de quem: `telas → componentes → consultas → dados → regras`. As regras não conhecem ninguém, e por isso são fáceis de testar.

## No dia a dia

Precisa do Node 22.18 ou mais novo.

| Comando | O que faz |
| --- | --- |
| `npm install` | baixa as ferramentas |
| `npm run olhar` | abre em http://localhost:8080 e remonta a cada mudança |
| `npm run tudo` | confere os tipos, roda os testes e monta o site |

O GitHub Pages publica a raiz do ramo `main`. Para publicar: `npm run tudo`, e envie também a pasta `publicado` e o `index.html`.

## Como crescer

- **Regra nova:** função em `packages/regras`, com teste ao lado.
- **Tela nova:** arquivo em `apps/web/src/telas`, e o nome dela em `casca.ts`.
- **Tipo de registro novo:** formato em `packages/regras/src/tipos.ts` e arquivo de destino em `packages/dados/src/arquivos.ts`.
- **Trocar o Google Drive por um servidor:** outra classe que siga `Armazem` (`packages/dados/src/armazem.ts`) e uma linha em `apps/web/src/dados.ts`. O teste de sincronização já usa um armazém em memória, sem Google.

## Regras que valem sempre

- Estimativa usa no máximo 8 h por dia e 40 h por semana. Hora extra encarece o card, mas não aumenta a capacidade.
- Previsão só avisa. Nunca impede de incluir cards ou tarefas.
- Nenhum dado de quem usa fica gravado no computador nem neste repositório.
