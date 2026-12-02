# Desenho e arquitetura - Fase 2

Versão de 02/12/2026.

## Componentes e fluxos

1. O catálogo IPMA fornece identificadores e nomes de locais válidos.
2. O importador solicita previsões apenas dos locais monitorizados e ativos.
3. O processamento converte os valores, valida-os e calcula campos derivados.
4. A persistência grava as previsões e o resultado da sincronização no SQLite.
5. A API REST consulta a base de dados local e permite gerir os locais.
6. Um agendador repete a sincronização enquanto o processo está em execução.

Tecnologias previstas: Node.js, Express para HTTP, SQLite para persistência e
OpenAPI/Swagger UI para documentação e experimentação. O cliente IPMA usa o
`fetch` integrado no Node.js, sem biblioteca HTTP adicional.

## Dados locais

| Entidade | Conteúdo e regras |
| --- | --- |
| Locais monitorizados | Identificador IPMA único, nome do catálogo, nome de apresentação opcional, notas, estado ativo e datas de criação/alteração. |
| Previsões | Local, data da previsão, temperaturas mínima/máxima, probabilidade de precipitação, código do tempo, amplitude térmica, classificação local, atualização da fonte e data da importação. Uma previsão por local e data. |
| Sincronizações | Início/fim, estado e contagem de registos processados, com erro resumido quando necessário. |

O CRUD atua sobre os locais monitorizados, cuja identidade vem da fonte externa
e cuja configuração é gerida localmente. As previsões importadas são consultadas
pela API e atualizadas pelo importador, preservando a proveniência IPMA.

Criar um local exige um identificador existente no catálogo; não se inventam
locais nem previsões. Atualizar permite alterar apresentação, notas e estado,
sem alterar o identificador IPMA. Eliminar remove o local e as suas previsões
locais. A eliminação não altera a fonte externa.

## Contrato de integração entre as duas partes

A persistência já disponibiliza `createForecastStore(filename)` em
`src/forecast-store.js`. O objeto devolvido tem `saveForecasts(location)`,
`createLocation({ id, name })`, `setLocationActive(id, active)`,
`updateLocationDetails(id, changes)`,
`deleteLocation(id)`,
`getLocation(id)`, `listLocations({ activeOnly })`, `listForecasts({ localId, date })`,
`recordImport(...)`, `getLastImport()` e `close()`.
As consultas devolvem objetos JavaScript com nomes de campos em camelCase.
A camada REST deverá traduzir o parâmetro público `data` para o filtro `date`.
`getLocation(id)` devolve os detalhes de um local ou `null` quando não existir,
permitindo à API responder com HTTP 404. Os identificadores passados ao módulo
devem ser números inteiros positivos.
Para criar um local a partir do identificador recebido pela API, usar
`addMonitoredLocation(id, { store })` de `src/location-service.js`. Esta função
consulta o catálogo, obtém o nome oficial e chama a persistência. Um identificador
ausente no catálogo gera `UNKNOWN_IPMA_LOCATION` (HTTP 400 na API); falhas da
fonte são propagadas, sem criar um local.
`createLocation` recebe os dados de um local previamente confirmado no catálogo
IPMA pela camada de integração/API e devolve o local criado, ativo e ainda sem
previsões. Rejeita duplicados com o código `LOCATION_EXISTS`, que a API deverá
traduzir para HTTP 409. `updateLocationDetails` aceita alterações parciais de
`displayName` e `notes`, sem alterar a identidade do IPMA. `null` limpa o nome
de apresentação e texto vazio limpa as notas; devolve `false` se o local não
existir. `deleteLocation(id)` remove o local e as previsões associadas; devolve
`false` se o local não existir. O histórico das importações é conservado.
A importação volta a verificar o estado dos locais antes de gravar, para não
recriar um local removido durante um pedido ao IPMA no mesmo processo.

O ficheiro padrão é `data/meteo.db`, com tabelas `locations`, `forecasts` e `import_runs`.
A chave composta de `forecasts` é `(local_id, date)`. As escritas são realizadas
numa transação por local e as consultas utilizam parâmetros SQL.

A camada de armazenamento disponibilizará funções para criar, listar, obter,
atualizar e remover locais; consultar previsões com filtros; e registar/consultar
sincronizações. A camada HTTP chamará essas funções, sem aceder diretamente
aos pedidos ao IPMA ou duplicar as regras de processamento.

eu ( Beatriz )implemento o armazenamento, o processamento e a operação de sincronização.
Bruna liga essas operações aos endpoints abaixo, com segurança e documentação.
Antes de programarem em paralelo, ambas alinham os nomes e os retornos das funções.

## API REST prevista

Prefixo: `/api`. Pedidos e respostas em JSON. Chave enviada no cabeçalho `X-API-Key`.

| Método e endpoint | Comportamento | Acesso |
| --- | --- | --- |
| GET /api/locais | Listar os locais monitorizados. | Leitura ou administração |
| GET /api/locais/:id | Consultar um local. | Leitura ou administração |
| POST /api/locais | Adicionar um local válido; duplicado devolve 409. | Administração |
| PATCH /api/locais/:id | Alterar apresentação, notas ou estado ativo. | Administração |
| DELETE /api/locais/:id | Remover local e previsões locais. | Administração |
| GET /api/previsoes | Consultar dados locais; filtros `localId` e `data`. | Leitura ou administração |
| POST /api/sincronizacoes | Pedir atualização dos locais ativos. | Administração |
| GET /api/sincronizacoes/ultima | Consultar a última execução. | Leitura ou administração |

Sucesso: 200 em consultas/alterações, 201 em criação e 204 em eliminação.
Erros: 400 para entrada inválida, 401 para chave ausente/inválida, 403 para
permissão insuficiente, 404 para local/recurso inexistente, 409 para conflito,
429 para limite de pedidos e 500 para erro interno sem detalhes sensíveis.
Falha do IPMA durante sincronização manual deverá produzir erro apropriado
de integração, sem apagar os dados já existentes.

## Sincronização e qualidade

Executar uma importação inicial e depois de hora a hora; permitir também chamada
manual. As execuções não se sobrepõem. Atualizar a previsão existente pela chave
local/data. Desativar um local conserva os dados mas suspende a sua atualização.
Um local eliminado não é automaticamente reintroduzido pelo catálogo.

Só guardar registos com data válida, números finitos, mínima <= máxima e
probabilidade entre 0 e 100. Uma importação de um local só substitui os seus
dados após validação e dentro de uma transação. Perante timeout, HTTP de erro
ou dados inválidos, manter o último conjunto válido e registar a falha.

Os timestamps de execução serão guardados em UTC. Datas de previsão são datas
civis fornecidas pela fonte. A resposta permitirá distinguir atualização da
fonte de data de importação, para não apresentar dados antigos como recentes.

## Segurança e documentação

Duas chaves em ambiente: uma de leitura e outra de administração. Não implementar
OAuth e JWT em simultâneo sem necessidade. Aplicar limite de pedidos e registo
de atividade. Swagger UI em `/docs`, com o esquema de chave API documentado;
a página não elimina a autenticação dos endpoints que permite experimentar.

Não há implantação pública prevista nesta versão. Uma eventual implantação
deverá usar HTTPS para proteger as chaves durante a transmissão.
