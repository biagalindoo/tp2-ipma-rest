# Requisitos - Fase 1

## Objetivo e limite inicial

Construir uma API REST em Node.js que disponibilize previsões meteorológicas
obtidas do IPMA e processadas/armazenadas localmente. Começar com Faro, Lisboa
e Porto; a gestão de locais permitirá adicionar outros locais válidos do catálogo.
Uma interface gráfica própria não faz parte da versão inicial.

## Requisitos funcionais

- [x] Consultar o catálogo público do IPMA e validar os identificadores dos locais.
- [x] Consultar e guardar as previsões dos locais selecionados.
- [x] Converter e validar datas, temperaturas e probabilidade de precipitação.
- [x] Calcular amplitude térmica: temperatura máxima menos temperatura mínima.
- [x] Calcular classificação local de precipitação: baixa (<30%), moderada (30% a <70%) ou elevada (>=70%). Não são avisos oficiais do IPMA.
- [x] Guardar dados numa base de dados SQLite local e persistente.
- [x] Atualizar a importação automaticamente, com intervalo de uma hora após cada execução, enquanto a aplicação está em execução, e permitir execução manual.
- [x] Repetir a importação sem duplicar a previsão do mesmo local e data.
- [ ] Disponibilizar CRUD dos locais monitorizados: criar, listar/consultar, atualizar e eliminar.
- [ ] Disponibilizar consulta das previsões locais, com filtros por local e data.
- [ ] Consultar a última tentativa de sincronização e o respetivo resultado.
- [ ] Documentar endpoints e exemplos numa especificação OpenAPI e no Swagger UI.

## Segurança e controlo

- [ ] Exigir chave API válida para os endpoints de dados.
- [ ] Distinguir acesso de leitura e administração; só administração altera locais e inicia sincronização manual.
- [ ] Guardar segredos em variáveis de ambiente e entregar apenas um `.env.example` sem valores reais.
- [ ] Limitar a frequência dos pedidos com respostas HTTP 429.
- [ ] Registar pedidos e sincronizações sem guardar chaves nos logs.
- [ ] Validar os dados de entrada e usar consultas SQL parametrizadas.

## Critérios de aceitação

1. Importar os três locais iniciais e confirmar previsões e campos calculados na base de dados.
2. Executar novamente a importação sem criar duplicados.
3. Reiniciar a aplicação e confirmar que os dados continuam guardados.
4. Simular indisponibilidade da fonte: registar a falha e manter os últimos dados válidos.
5. Demonstrar os quatro tipos de operação CRUD e a consulta de previsões pelo Swagger ou curl.
6. Confirmar rejeição de chave ausente/inválida e de alterações feitas por uma chave só de leitura.
7. Confirmar que um local removido não é recriado pela sincronização automática.
8. Verificar os filtros e os erros para local inexistente ou dados inválidos.
9. Demonstrar sincronização agendada; os testes podem usar um intervalo curto configurável.

## Entrega e avaliação

- [ ] ZIP com código-fonte, configuração de exemplo e ficheiro de dependências/versões.
- [ ] Documento da Fase 2 com arquitetura, fluxos, segurança e design da API (15%).
- [ ] Integração em Node.js, armazenamento, CRUD, sincronização, Swagger e controlos (70%).
- [ ] Instruções de instalação/execução e descrição da implementação (15%).
- [ ] Testes e exemplos reproduzíveis incluídos no projeto.
- [ ] Revisão conjunta antes da entrega em 13/12/2026.

