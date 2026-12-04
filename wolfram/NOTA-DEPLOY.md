# Nota de deploy — Henrique

A API que está no ar é a v8. A entrada publicada é `processCircuitSeguro` (parser seguro, limites do pedido, 20 s e 600 MB). `processCircuit` monta o circuito e não aplica esses limites. Publicar `processCircuit` substitui a API do site por essa função sem a camada da v8.

Publicar substitui https://www.wolframcloud.com/obj/herzeghenrique/simulador-circuitos-api-v2 . Faça isso só depois dos testes locais. O script equivalente, sem senha, é `wolfram/publicar-api-v2.wls`.

1. Abra `wolfram/simulador-circuitos-api-v2.nb` (File → Open). Não use `IC_1905.nb`, a célula antiga da V25, nem um `.nb` que ainda mostre `Syntax::sntxi`.
2. Shift+Enter na primeira célula de código. A saída é `Null`: a célula só define as funções e não imprime frase nenhuma. Se aparecer `Syntax::sntxi` (“more input is needed”), pare. Essa célula não publica, e abrir o arquivo também não publica.
3. Shift+Enter na célula de testes. Espere:
   - divisor DC: nó 2 = `5.00000e0`
   - RC em AC: sem `Erro`, valores polares
   - RC degrau no modo S (`R = 1`, `C = 1`, `v0 = 0`, fonte `step` de amplitude 10): expressão em `s` da família `10/(s(s+1))`, com `Modo` = `"S"`
   - capacitor sem `v0`: `Erro` citando `v(0)`
   - CCVS sem `Alvo`: `Erro` citando referência de controle
4. Shift+Enter na última célula, a do `CloudDeploy`. Ela republica o objeto público `simulador-circuitos-api-v2` com `processCircuitSeguro` e `IncludeDefinitions -> True`. Não troque a função por `processCircuit`.

Contrato que o site já envia no modo s: `v0` no capacitor, `i0` no indutor, e `Laplace.Tipo` = `step` | `impulse` | `exponential`. `CondicaoInicial` e os nomes `degrau` / `impulso` / `exponencial` também são aceitos.

A v8 já está publicada nesse objeto. O passo 4 só republica depois de uma alteração local, e tem de chamar `processCircuitSeguro`.
