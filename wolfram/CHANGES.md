# API v8 (segurança) — 04/12/2026

Publicada em `https://www.wolframcloud.com/obj/herzeghenrique/simulador-circuitos-api-v2` (mesma URL).
UUID novo: `b87e88af-aa1a-4973-ae5c-f518e2fe7a4e`. Arquivamento do plano Basic: 02/02/2027 17:38 (horário de Brasília).

`simulador-circuitos-api-v2.wl` é o fonte exato que está no ar. Para publicar de novo:
`wolframscript -file publicar-api-v2.wls simulador-circuitos-api-v2` (acrescente `recriar` para apagar e recriar o objeto, o que renova os 60 dias).

## O que mudou

- **Leitura de valores sem `ToExpression`.** Valor, Modulo, Fase, Razao, Frequencia, v0, i0, Amplitude e Alpha passam por um analisador próprio. Ele aceita números (`4.7`, `1e-6`, `1*^3`), `+ - * / ^`, parênteses e multiplicação implícita (`2(3)`, `2v10`). No modo s também aceita nomes no formato `letra` seguida de letras, dígitos ou `_`. Nenhum texto do usuário é avaliado como código. Os nomes viram símbolos em `SimbCircuitoPriv`` e nunca em `System``.
- **Limites nos valores.** O texto de cada campo pode ter até 200 caracteres. O expoente científico vai até ±30 e a mantissa até 40 dígitos. Em `^`, o expoente de um número vai até 30. Em parâmetros simbólicos, o expoente precisa ser inteiro de até 8, e o grau resultante vai até 16. O módulo dos números fica em até 10^60. São aceitos até 20 parâmetros simbólicos de até 40 caracteres. Antes, `9^9^9` travava o kernel por 105 s e `1e999999999` estourava a memória.
- **Limites no pedido.** O pedido tem até 20 000 caracteres, até 40 componentes e até 40 nós. Os nós precisam ser inteiros de 0 a 1000 (ou `null`). O Tipo precisa ser um dos 10 conhecidos. O nome do componente e o Alvo têm até 40 caracteres, entre letras, números, espaço, `_`, `.` e `-`. Isso bloqueia HTML e TeX no nome.
- **Tempo e memória do pedido inteiro.** `TimeConstrained` de 20 s e `MemoryConstrained` de 600 MB. Os passos do modo s usam o tempo que sobra até 17 s. Se o tempo acabar, a resposta sai com `"Passos": {"Indisponivel": "Tempo esgotado"}`.
- **Erros.** Sempre `{"Erro": "..."}` em português. Nunca aparece `$Failed`, mensagem do kernel nem expressão.
- **Leitura interna das respostas no tempo** (`lerTempoV6`, conferência do passo 8). Cada nome é trocado por um símbolo inerte num contexto próprio e depois pelo símbolo permitido. Só as funções da lista (Cos, Sin, Sqrt, E, Pi, I, DiracDelta, Derivative, Sinh, Cosh, HeavisideTheta) e os parâmetros do circuito chegam ao kernel.
- **Objetos de teste apagados:** `simulador-circuitos-api-teste` e `simulador-circuitos-api-teste2`.

## O que não mudou

As 81 respostas de referência (DC, AC, S, simbólico, Passos) saem iguais byte a byte às da v7. Só duas mudaram, de propósito:
- `InjNames`: nome de componente com código agora é recusado.
- `InjNodes`: nó com texto agora é recusado. Antes a v7 aceitava e devolvia o texto na resposta.

## Ainda falta

- Proxy com limite por IP (Cloudflare Worker ou equivalente). Sem ele, alguém ainda pode fazer muitas chamadas válidas, mas cada uma custa no máximo cerca de 20 s de crédito.
- Os objetos antigos `MinhaAPI_Circuitos*` (V10 a V16, VFinal) continuam com `All -> Execute`, mas estão arquivados desde março e respondem 302 (login). Dá para apagá-los.
- Commitar este `.wl` em `wolfram/simulador-circuitos-api-v2.wl` no repositório, no lugar da versão antiga com `ToExpression`.
