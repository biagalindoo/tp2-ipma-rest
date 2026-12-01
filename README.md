# TP2 - API REST de meteorologia de Portugal

Projeto de Desenvolvimento de Aplicações Web 2026/27.
Dupla: Beatriz Galindo e Bruna Correia.
**Entrega: 13 de dezembro de 2026.**

## Ideia

Consumir previsões do IPMA, selecionar locais monitorizados, validar e processar
os dados e guardá-los numa base de dados local. Uma API REST permitirá consultar
as previsões e gerir os locais monitorizados, com segurança e documentação Swagger.

Fluxo: IPMA -> importação -> processamento -> SQLite -> API REST -> consumidor.

## Estado atual

O cliente HTTP consulta o catálogo e as previsões do IPMA. A pré-visualização
seleciona Faro, Lisboa e Porto, valida as previsões e mostra os resultados
processados no terminal. Ainda faltam armazenamento, sincronização e API REST.

## Requisitos e execução

Node.js 24 ou superior, com npm e Git. Não existem dependências externas nesta
versão, pelo que não é necessário executar `npm install`.

```sh
npm test
npm run import:preview
```

Os testes usam respostas simuladas e não precisam de internet. A pré-visualização
faz pedidos reais ao IPMA, com limite de 10 segundos por pedido. Mostra local,
data, temperaturas, probabilidade de precipitação, amplitude térmica e
classificação local, sem criar ficheiros nem
alterar uma base de dados. As mensagens de falha aparecem no terminal.

## Processamento

`src/forecast-processor.js` converte texto numérico em números e rejeita campos
em falta, valores não finitos, datas inexistentes, mínima superior à máxima e
probabilidades fora de 0 a 100. Um registo inválido interrompe a pré-visualização;
não é substituído por zeros ou valores inventados.

A amplitude térmica é máxima menos mínima, arredondada a duas casas decimais.
A classificação local da probabilidade de precipitação é baixa abaixo de 30%,
moderada de 30% até menos de 70%, e elevada a partir de 70%.
Esta classificação não corresponde aos avisos meteorológicos oficiais do IPMA.

## Repositório

https://github.com/biagalindoo/tp2-ipma-rest

## Organização

- [Requisitos e critérios de aceitação](docs/REQUISITOS.md)
- [Desenho e arquitetura - Fase 2](docs/ARQUITETURA.md)
- [Divisão de tarefas e calendário](docs/PLANO.md)

## Fonte de dados

- Documentação: https://api.ipma.pt/
- Catálogo de locais: https://api.ipma.pt/open-data/distrits-islands.json
- Previsões por local: https://api.ipma.pt/open-data/forecast/meteorology/cities/daily/{globalIdLocal}.json
- Exemplo de Faro: https://api.ipma.pt/open-data/forecast/meteorology/cities/daily/1080500.json

Estes recursos foram consultados em 1 de dezembro de 2026. O exemplo de Faro
devolveu cinco previsões diárias. Os valores podem chegar como texto numérico,
pelo que são convertidos e validados pelo módulo de processamento.

Os dados serão identificados como provenientes do IPMA. As classificações e
resumos calculados pela aplicação serão identificados como processamento local,
sem os apresentar como avisos meteorológicos oficiais.

## Trabalho em dupla

Beatriz: importação, processamento, base de dados e sincronização.
Bruna: API REST, segurança, limites de pedidos e Swagger.
As duas: integração, testes, documentação, revisão e preparação da defesa.
