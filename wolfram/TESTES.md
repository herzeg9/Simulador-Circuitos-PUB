# Testes da v8 — 04/12/2026

| Conjunto | Onde | Pedidos | Resultado |
|---|---|---|---|
| Referência v7 (DC, AC, S, simbólico, Passos) | local, v8 x v7 | 83 | 81 iguais byte a byte; 2 recusados de propósito (InjNames, InjNodes) |
| Referência v7 | nuvem, anônimo (curl), v2 no ar x `remote_live7` | 83 | HTTP 200 em todos; 81 iguais byte a byte; os mesmos 2 recusados |
| Injeção em Valor/Modulo/Fase/v0/Amplitude/Alpha (`Quit[]`, `CloudDeploy[1]`, `RunProcess[...]`, `x;y`, `Print[1]`, `1+Pause[100]`, `Export[...]`, `` 1`2 ``, `#&`, `x=5`, `\[Pi]`, `1//Quit`, `<<url`, `x++`, `CloudPut[...]`...) | nuvem, anônimo | 161 | todos recusados com Erro em português; nenhum arquivo criado no teste local; nenhum objeto `pwned*` na nuvem |
| Bombas numéricas (`9^9^9`, `2^2^40`, `1e999999999`, `10^30^30`, `(2^30)^30`, `1e31`, 40 x `1e30`, texto de 5000 caracteres) | nuvem, anônimo | incluídos acima | recusados em cerca de 0,01 s de cálculo (na v7, `9^9^9` levava 105 s e `1e999999999` passava de 17 s) |
| Nomes simbólicos válidos que parecem funções (`Quit`, `Exit`, `Sin`, `a_`, `a^8`) | nuvem, anônimo | 7 | aceitos como parâmetros inertes (`SimbCircuitoPriv`p$Quit`...); nada é executado |
| Entradas legítimas (`2*50`, `1/3`, `10^3`, `1e-6`, `4.7`, `-5`, `2(3)`, `1*^3`, `2*v10`, `-v20`, `V_0`, `alpha`, `3*(a+b)/2`...) | nuvem, anônimo | 19 | todas OK |
| Estrutura: 200 componentes, corpo de 25 KB, nome com 100 caracteres, nome com HTML, nome com `\href`, nó 99999, nó com texto, Tipo `Run`, Frequencia `Quit[]`, Modo longo, número 1e300, lista no Valor, Alvo com código, JSON aninhado 5000 níveis, JSON quebrado | nuvem, anônimo | 16 | todos recusados com mensagem própria |
| Carga: escada RC com 40 componentes no modo s | nuvem, anônimo | 1 | HTTP 200 em 20,4 s; resultados completos e Passos "Tempo esgotado" |
| Carga: 40 componentes DC | nuvem, anônimo | 1 | OK em 1,7 s |
| Objetos de teste apagados | nuvem, anônimo | 3 | `-teste`, `-teste2` e o temporário `-v8-staging` respondem 302 (login) |

Arquivos: pedidos em `ataques/` e `/workspace/ic-wolfram/payloads/`; respostas em `remote_v8/`, `remote_staging/`, `local_v8/`; resumo em `resumo_remote_v8.txt`.
