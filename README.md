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
processados no terminal. A importação guarda os dados em SQLite, com consulta
por local e data, e pode ser executada manualmente ou de forma agendada.
A API REST ainda falta.

## Requisitos e execução

Node.js 24 ou superior, com npm e Git. Não existem dependências externas nesta
versão, pelo que não é necessário executar `npm install`.

```sh
npm test
npm run import:preview
npm run import:save
npm run db:list
```

Os testes usam respostas simuladas e não precisam de internet. A pré-visualização
faz pedidos reais ao IPMA, com limite de 10 segundos por pedido. Mostra local,
data, temperaturas, probabilidade de precipitação, amplitude térmica e
classificação local, sem criar ficheiros nem
alterar uma base de dados. As mensagens de falha aparecem no terminal.

## Armazenamento local

Na primeira utilização, `npm run import:save -- --init` importa Faro, Lisboa e
Porto para `data/meteo.db`. O diretório e as tabelas são criados automaticamente.
Depois, `npm run import:save` atualiza apenas os locais ativos já guardados.
`npm run db:list` consulta esse ficheiro, sem fazer pedidos ao IPMA, e pode ser
usado noutro processo para confirmar que os dados continuam guardados.

Para consultar apenas Faro, passa o identificador do local:

```sh
npm run db:list -- 1080500
```

Lisboa usa `1110600` e Porto `1131200`. Sem argumento, são mostrados todos os locais.
O identificador deve ser um inteiro positivo. Para filtrar também pela data,
acrescenta-a depois do local:

```sh
npm run db:list -- 1080500 2026-12-02
```

A data é opcional e deve existir no calendário, no formato `AAAA-MM-DD`.
Uma consulta sem correspondências mostra zero previsões.

O módulo `src/forecast-store.js` usa o SQLite integrado no Node.js. Não é
necessário instalar ou iniciar um servidor de base de dados separado.
O ficheiro `.db` fica excluído do Git e é criado ao utilizar a aplicação.
Para usar outra localização, os dois comandos aceitam a variável `DB_PATH`.

Cada previsão é identificada pelo local e pela data. Importar novamente atualiza
os valores existentes, sem criar duplicados; previsões de outras datas são
conservadas. São guardadas separadamente a atualização da fonte e a data/hora
da importação. A gravação é feita numa transação por local: se falhar algum
registo desse local, as alterações dessa transação são desfeitas.

Sem locais ativos, a importação termina sem consultar o IPMA. Não recria
automaticamente os locais iniciais numa base vazia; essa carga exige `--init`,
que só é aceite quando não há locais guardados.

O armazenamento permite alterar o estado de um local com
`store.setLocationActive(id, true/false)` e consultar só os ativos com
`store.listLocations({ activeOnly: true })`. Desativar conserva as previsões.
O método devolve `false` se o local não existir. Um local desativado fica fora
da importação manual até voltar a ser ativado.

Cada execução da importação regista início, fim, resultado, contagem de locais
e previsões gravados/atualizados e uma mensagem resumida em caso de falha.
O histórico fica na tabela `import_runs`, sem substituir os registos anteriores.
`store.getLastImport()` devolve a última execução ou `null` se ainda não houve
nenhuma. Uma execução sem locais ativos termina com sucesso e contagens a zero.

Para consultar a última execução pelo terminal, sem contactar o IPMA:

```sh
npm run import:last
```

Mostra início e fim em UTC, resultado, contagens e eventual erro. Se ainda não
existirem execuções, apresenta uma mensagem a indicar essa situação.

Chamadas simultâneas a `importForecasts` com o mesmo objeto `store` são recusadas
com o código `IMPORT_IN_PROGRESS`. A proteção é libertada quando a execução
termina, incluindo se falhar. Atua no mesmo processo e ligação; não é um bloqueio
entre processos diferentes ou entre ligações independentes ao mesmo ficheiro.

## Sincronização automática

Depois da primeira carga, executar `npm run sync` e manter o terminal aberto.
A primeira importação é imediata; as seguintes começam uma hora após terminar
a anterior, sem sobreposição. Uma falha é registada e o agendador volta a tentar
no ciclo seguinte. Só são atualizados os locais ativos, sem recriar locais removidos.

Para uma demonstração no terminal macOS/Linux, usar
`SYNC_INTERVAL_MS=60000 npm run sync` (intervalo de um minuto).
Sem a variável, o intervalo é uma hora. `Ctrl+C` cancela o próximo ciclo,
espera pela execução atual e fecha a base de dados. O agendamento depende
de o processo estar em execução; não funciona com o computador desligado.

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

## Teste de integração

O teste `tests/integration.test.js` verifica o ciclo completo de um local fora
da seleção inicial: criação pelo catálogo, importação, processamento, persistência
após reabrir o ficheiro, desativação, reativação e remoção. Usa respostas simuladas
apenas para o IPMA; os módulos da aplicação e o ficheiro SQLite são reais.

## Trabalho em dupla

Beatriz: importação, processamento, base de dados e sincronização.
Bruna: API REST, segurança, limites de pedidos e Swagger.
As duas: integração, testes, documentação, revisão e preparação da defesa.
