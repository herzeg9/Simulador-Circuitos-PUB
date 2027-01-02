# Regras de trabalho para agentes

Repositório da Iniciação Científica "Laboratório Virtual de Circuitos" (Poli-USP, PEA, bolsa PUB). Site estático (`index.html`, `script.js`, `sdominio.js`, `placa.js`, `styles.css`) que chama uma API em Wolfram Language publicada na Wolfram Cloud (fonte em `wolfram/`).

## Papéis

- **Henrique (dono):** aprova todo merge, deploy, mudança de visibilidade do repositório e republicação da API Wolfram.
- **IC - Líder (bot):** lidera o projeto, quebra o trabalho, cobra andamento e leva as aprovações ao Henrique.
- **IC - Engenheiro (bot):** código, testes, deploy e API Wolfram.
- **IC - Escrivão (bot):** relatório final em LaTeX e textos.
- **IC - Pesquisador (bot):** teoria de circuitos, validação do solver e pesquisa (licenças, regras do PUB).
- **Security (bot):** revisões de segurança.
- **Engenheiro (bot):** audita PRs só quando o Henrique pedir.

## Fluxo

1. Nunca fazer commit direto na `main`.
2. Uma branch por tema: `cursor/<tema>` para agentes Cursor, `ag/<tema>` para o Antigravity.
3. Abrir PR em rascunho. Merge só com aprovação do Henrique.
4. Antes de mudar: escrever o plano e o critério de pronto. Fazer a menor mudança que resolve.
5. No relatório do PR, dizer o que foi realmente testado e como.

## Proibido sem aprovação explícita do Henrique

- Alterar `.github/workflows/` (deploy e CI).
- Publicar ou republicar a API Wolfram (`wolfram/publicar-api-v2.wls`) ou mudar a URL da API no site.
- Mexer em segredos, tokens ou permissões. Nunca colocar segredo no repositório.
- Mudar resultados numéricos sem justificativa técnica registrada no PR.
- Enviar e-mail em nome do Henrique. E-mails são sempre rascunho para ele revisar e enviar.

## API Wolfram

- `wolfram/simulador-circuitos-api-v2.wl` é a fonte da verdade e deve ser idêntico ao que está no ar. Em 01/01/2027, a `main` contém as correções do PR #17, que ainda não foram publicadas na Wolfram Cloud; a API no ar é a v8.
- Antes de republicar: anotar a versão ativa para poder voltar, testar contra as respostas de referência e os testes de ataque (`wolfram/TESTES.md`).
- Quando o contrato da API mudar, publicar a API antes do site. Depois, fazer um teste rápido no site.
- No plano Basic da Wolfram Cloud, o objeto é arquivado 60 dias após a publicação. A v8 arquiva em 02/02/2027, 17:38 (horário de Brasília).

## CI e cota do GitHub Actions

- Rodar `npm test` antes de pedir merge.
- A cota de Actions é compartilhada com outros repositórios do dono: evitar pushes desnecessários e não subir artefatos inúteis.
- Cada correção de bug vem com teste de regressão quando for possível.

## Texto acadêmico

Relatório, pôster e README usam só fatos verificados. Não inventar números, resultados ou referências.

## Perto do relatório final (fevereiro de 2027)

Nada de mudanças grandes. Marcar com tag a versão do site e da API usada no relatório.
