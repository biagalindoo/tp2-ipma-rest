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
seleciona Faro, Lisboa e Porto e mostra os dados recebidos no terminal.
Ainda faltam o processamento numérico, armazenamento, sincronização e API REST.

## Requisitos e execução

Node.js 24 ou superior, com npm e Git. Não existem dependências externas nesta
versão, pelo que não é necessário executar `npm install`.

```sh
npm test
npm run import:preview
```

Os testes usam respostas simuladas e não precisam de internet. A pré-visualização
faz pedidos reais ao IPMA, com limite de 10 segundos por pedido. Mostra local,
data, temperaturas e probabilidade de precipitação, sem criar ficheiros nem
alterar uma base de dados. As mensagens de falha aparecem no terminal.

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
pelo que terão de ser convertidos e validados antes do armazenamento.

Os dados serão identificados como provenientes do IPMA. As classificações e
resumos calculados pela aplicação serão identificados como processamento local,
sem os apresentar como avisos meteorológicos oficiais.

## Trabalho em dupla

Beatriz: importação, processamento, base de dados e sincronização.
Bruna: API REST, segurança, limites de pedidos e Swagger.
As duas: integração, testes, documentação, revisão e preparação da defesa.
