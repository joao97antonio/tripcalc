# TripCalc — Auditoria arquitetural

> **Registro histórico:** esta auditoria descreve a arquitetura observada antes da refatoração de fundação de domínio e aplicação, em 27/12/2026. Suas conclusões são uma fotografia daquele momento e não representam necessariamente a arquitetura atual.

**Data da auditoria:** 27/12/2026
**Escopo:** leitura do repositório atual, sem alteração de código, execução de migrações ou instalação de dependências.

## 1. Resumo executivo

Na data desta auditoria, o TripCalc era uma aplicação web de página única, pequena e sem framework de UI. O ponto de entrada `src/main.js` concentrava a montagem da tela, estado de edição, eventos, validações de fluxo, chamadas aos serviços e coordenação do mapa. Havia separação útil entre funções de cálculo, módulos de serviços e alguns renderizadores, mas a separação era parcial: o estado e os casos de uso continuavam presos ao DOM e ao navegador.

O armazenamento está encapsulado em `src/services/storage.js`, o que oferece um ponto inicial para introduzir repositórios, porém sua API é síncrona e específica ao `localStorage`. O modelo persistido é um objeto de viagem sem versão de esquema, com campos numéricos em grande parte como texto, pontos sem IDs próprios e `updatedAt` adicionado ao salvar. A lista inteira é lida e regravada para cada alteração; erros de escrita não são tratados.

Os cálculos de combustível, despesas e total são funções puras e têm cinco testes nativos do Node no repositório. As integrações com Nominatim e OSRM estão em módulos separados, validam parte das respostas e apresentam alternativas para falhas. A UI tem breakpoints móveis, foco visível e alguns nomes acessíveis, mas não há evidência no código de testes de interface, auditoria de acessibilidade ou estratégia offline para mapas e serviços externos.

**Conclusão:** a base é adequada para uma evolução incremental, mas ainda não está pronta para uma API compartilhada com Flutter. Primeiro convém estabilizar um modelo de domínio tipado e versionado, tratar falhas de persistência, mover casos de uso/estado para fora do DOM e definir contratos assíncronos de repositório. Depois disso, uma implementação local e outra REST podem compartilhar os mesmos casos de uso. Sincronização multi-dispositivo exige controle explícito de revisão, exclusões e conflitos; `updatedAt` isolado não é suficiente.

## 2. Arquitetura identificada na data da auditoria

### Estrutura observada

| Área | Arquivos | Responsabilidade observada |
|---|---|---|
| Entrada e coordenação | `src/main.js` | Monta o HTML da SPA, mantém a viagem atual, conecta eventos, chama serviços e atualiza a interface. |
| Componentes/renderização | `src/components/route-form.js`, `trip-list.js`, `cost-summary.js`, `map.js` | Geram fragmentos HTML e/ou encapsulam a instância Leaflet. Não são componentes de um framework. |
| Serviços externos e armazenamento | `src/services/geocoding.js`, `routing.js`, `storage.js` | Chamadas HTTP para Nominatim/OSRM e operações síncronas de LocalStorage. |
| Regras de cálculo | `src/calculations/fuel.js`, `expenses.js`, `trip.js` | Cálculos puros e catálogo de despesas. |
| Estilos | `src/styles/main.css`, `layout.css` | Tokens básicos, layout, breakpoints e estilos de componentes. |
| Empacotamento | `vite.config.js`, `package.json` | Vite para desenvolvimento/build; testes via `node --test`. |

Dependências diretas declaradas: Leaflet em runtime e Vite em desenvolvimento. Não há biblioteca de estado, roteamento, validação, persistência, cliente HTTP ou framework visual declarado. O navegador fornece `fetch`, `AbortController`, `structuredClone`, `crypto.randomUUID`, `ResizeObserver` e LocalStorage.

### Modelo de viagem observado

`newTrip()` em `src/main.js` cria um objeto com este formato aproximado:

```js
{
  id: null,
  name: '',
  origin: { address: '', location: null },
  stops: [{ address: '', location: null }],
  destination: { address: '', location: null },
  passengers: '1',
  kmPerLiter: '',
  pricePerLiter: '',
  distanceKm: '',
  durationSeconds: null,
  geometry: null,
  expenses: { tolls: '', food: '', lodging: '', parking: '', other: '' },
  distanceSource: 'manual'
}
```

O exemplo de `stops` é ilustrativo; a lista começa vazia. Cada ponto tem endereço e localização opcional com `lat`, `lon` e, vindo do geocodificador, `label`. Paradas são identificadas pela posição no array, não por ID. `saveTrip()` acrescenta `id` UUID quando necessário e `updatedAt` ISO-8601. Não há `createdAt`, autor, versão de esquema, revisão do servidor, estado de sincronização ou campos de compartilhamento no modelo atual. `name` existe no objeto inicial, mas não há campo de edição/renderização observado.

Os valores de entrada permanecem majoritariamente strings para suportar edição no formulário; são convertidos para número no cálculo. Coordenadas usam latitude/longitude no domínio da UI; a geometria GeoJSON recebida do OSRM usa pares longitude/latitude. `geometry` é guardada junto à viagem.

### Persistência e dependência do LocalStorage

`storage.js` define a chave `tripcalc.saved-trips.v1` e expõe `listTrips`, `saveTrip` e `deleteTrip`. `listTrips` faz parse e retorna `[]` se houver JSON inválido ou valor de topo que não seja array. Não valida os objetos individuais. Salvar e excluir reescrevem o array completo. O timestamp `updatedAt` é criado apenas no navegador ao salvar.

O módulo de storage é chamado por `main.js`; `trip-list.js` também importa `listTrips` diretamente para renderizar. A UI chama `listTrips()` repetidamente durante recálculo. Assim, existe algum encapsulamento, mas componentes já dependem diretamente da implementação concreta. Não há contrato de repositório, modo assíncrono, cache explícito, migração, tratamento de quota/acesso negado, notificação entre abas, backup nem sincronização.

### Estado e fluxo da interface

O estado editável principal está em variáveis de módulo de `main.js` (`trip`, `busy`, requisições em andamento e `confirmedPoints`). Eventos delegados de `input` e `click` alteram esse objeto. Funções imperativas (`refresh`, `renderRoute`, `setValues`, `recalculate`) atualizam áreas específicas do DOM. Salvar persiste uma cópia, carregar clona um item listado e excluir atualiza a coleção.

Há proteção contra respostas assíncronas obsoletas em geocodificação e roteamento com `AbortController`, identidade de requisição e comparação dos pontos. Enquanto uma operação está ocupada, o handler global ignora cliques. Mudanças de ponto marcam a rota como desatualizada por comparação JSON, mas isso não constitui um estado formal de revisão da viagem.

### Regras e cálculos

`calculateFuel` valida distância finita e não negativa, consumo positivo e preço não negativo; retorna litros e custo como números de ponto flutuante. `sumExpenses` soma as cinco categorias conhecidas e rejeita valor negativo/não finito. `calculateTrip` exige quantidade inteira de passageiros >= 1 e retorna combustível, extras, total e divisão por pessoa. A moeda é formatada como BRL apenas na renderização; não há arredondamento monetário explícito em centavos no domínio.

Na camada de UI, pré-condições adicionais controlam quando calcular. `main.js` captura qualquer exceção de `calculateTrip` e mostra um resumo sem resultado, em vez de expor erro específico. A validação HTML (`min`/`step`) orienta os campos, mas não substitui a validação do domínio. O salvamento exige endereços de origem/destino e distância numérica não negativa; não exige uma rota geocodificada nem valida todos os campos numéricos antes de persistir.

### Integrações de mapa, geocodificação e roteamento

- **Nominatim:** `geocoding.js` faz busca explícita por endereço, limitada ao Brasil e a um resultado. Trata erro de rede, HTTP sem sucesso, resultado vazio e coordenadas fora de faixa. A requisição pode ser abortada. Não há cache, limite de frequência configurável, timeout próprio ou abstração de provedor.
- **OSRM:** `routing.js` recebe pontos, cria URL de rota `driving`, pede geometria GeoJSON completa e valida presença de distância/duração, geometria e quantidade de pernas. Erros comuns recebem mensagens amigáveis e a UI mantém a possibilidade de distância manual. Não há provedor configurável, retry ou cache.
- **Leaflet/OSM:** `map.js` cria um mapa Leaflet, usa tiles públicos OSM, marcadores e linha GeoJSON, enquadra os pontos/rota e observa redimensionamento/orientação. `destroy()` existe, mas não há chamada observada no fluxo da SPA atual. O mapa depende de rede para tiles; a biblioteca Leaflet está acoplada diretamente ao componente.

## 3. Fluxo atual dos dados

1. `main.js` cria um objeto inicial em memória e renderiza a aplicação.
2. O usuário digita; handlers alteram strings no objeto e atualizam cálculos/resumo.
3. A pesquisa explícita do endereço chama Nominatim; a resposta validada grava coordenadas no ponto em memória.
4. A ação de rota copia os pontos, chama OSRM e desenha marcadores/geometria no Leaflet. Se os pontos ainda coincidirem com a cópia, distância, duração, geometria e fonte são atualizadas na viagem.
5. Salvar valida endereços e distância, chama `saveTrip`, que gera ID quando necessário e persiste o array serializado no LocalStorage.
6. A coleção é renderizada lendo LocalStorage; carregar clona o objeto armazenado para a edição atual; excluir filtra e grava novamente.

Em uma arquitetura futura, este fluxo deve passar por casos de uso de domínio/aplicação e interfaces de repositório. A interface Web e o cliente Flutter devem consumir esses contratos via implementações apropriadas, sem importar DOM, Leaflet ou LocalStorage para o núcleo.

## 4. Pontos fortes

- **Fatos observados:** cálculos estão em módulos pequenos, puros e sem dependência de DOM; isso facilita reaproveitamento e testes.
- **Fatos observados:** storage, geocoding e routing têm módulos próprios, um bom ponto de partida para interfaces substituíveis.
- **Fatos observados:** endereços são pesquisados após ação explícita, em vez de a cada tecla; consultas podem ser canceladas e resultados obsoletos são filtrados.
- **Fatos observados:** há validação de coordenadas e estrutura de rota antes de alimentar o mapa; textos de endereço são escapados nos pontos em que viram HTML.
- **Fatos observados:** a indisponibilidade do OSRM tem alternativa de distância manual e mensagens visíveis; a estimativa é identificada como estimativa.
- **Fatos observados:** o CSS tem breakpoints, `focus-visible`, respeito a `prefers-reduced-motion` e áreas seguras em telas pequenas.
- **Fatos observados:** cinco testes verificam fórmulas, despesas, valores inválidos e divisão por zero; script `npm test` usa o runner nativo do Node.

## 5. Problemas e riscos encontrados

### Riscos funcionais e de integridade

1. **Esquema local implícito.** A chave inclui `v1`, mas não há envelope nem rotina de migração. Alterar o formato pode fazer versões novas lerem registros antigos sem conversão; a leitura só valida o array externo.
2. **Persistência pode falhar sem retorno controlado.** `setItem` pode lançar por quota, política do navegador ou armazenamento desabilitado. O handler de salvar não captura isso; o usuário pode não receber orientação adequada. `listTrips` converte JSON inválido em coleção vazia, o que esconde a causa e deixa os dados inacessíveis pela UI.
3. **Validação distribuída e parcial.** Regras de validade para cálculo estão em parte em `main.js` e em parte nos cálculos. Campos podem ser persistidos como strings vazias ou inválidas. `getRoadRoute` valida finitude, mas não limites geográficos dos pontos de entrada e não verifica duração/distância não negativas; o JSON malformado também pode escapar como erro genérico.
4. **Valores monetários em ponto flutuante.** Operações podem acumular frações binárias e o dado não explicita moeda/unidade. Para APIs, relatórios e divisão de custos, armazenar centavos inteiros ou decimal validado reduz divergências e arredondamentos ambíguos.
5. **IDs e relacionamentos frágeis para colaboração.** A viagem tem UUID, mas pontos/paradas dependem de índice. Reordenar/remove muda identidade posicional; isso dificulta operações concorrentes e referências estáveis.
6. **Estado de rota pode ficar incoerente.** Alterações nos pontos informam que a rota precisa ser refeita, mas geometria/duração/distância podem continuar no objeto e/ou no mapa. A edição manual de distância limpa duração, mas não explicitamente geometria. Isso merece testes e um estado de validade explícito.
7. **Sem coordenação entre abas ou dispositivos.** Não há listener de `storage`, revisão, detecção de atualização concorrente nem exclusão tombstone. Duas abas podem sobrescrever a lista completa uma da outra; com sincronização, último escritor silencioso pode apagar alterações.

### Separação e evolução multiplataforma

8. **`main.js` é um ponto de acoplamento.** Reúne estado, casos de uso, validação de fluxo, renderização e integração. Flutter não poderá reutilizar esses casos de uso; a camada de apresentação precisa ser cliente de um contrato independente.
9. **Renderizadores conhecem serviços concretos.** `trip-list.js` lê o storage diretamente, contornando a coordenação de `main.js`; o componente não recebe coleção como dado. Isso torna difícil alternar local/API e testar a UI isoladamente.
10. **Contratos não são assíncronos.** Uma futura API REST é assíncrona; hoje chamadas de storage retornam valores imediatamente. Adaptar diretamente os handlers tende a espalhar `await`, loading e erros pela interface.
11. **Provedores externos fixos no código.** URLs Nominatim/OSRM e tiles estão hardcoded. Sem configuração/adaptadores, trocar endpoint, aplicar limites de uso, observabilidade ou política de credenciais exige editar serviço e pode complicar ambientes.

### Experiência, acessibilidade e operação

12. **Tratamento de serviço incompleto em bordas.** Não há timeout, cache nem política explícita de repetição. Parsing inesperado, corpo inválido ou tipos de erro diferentes podem chegar à UI sem uma mensagem uniforme. Operações simultâneas usam um único `busy`, que bloqueia toda ação até uma requisição terminar.
13. **Sem suporte offline de mapas/serviços.** Dados locais e cálculos funcionam no navegador; tiles, geocodificação e OSRM precisam de internet. Não há service worker, cache de tiles nem fila de sincronização — nenhuma dessas funcionalidades deve ser presumida como já existente.
14. **Acessibilidade sem cobertura demonstrada.** Inputs têm labels e botões de ícone recebem `aria-label`; há `role=status` e toast anunciado. O mapa é um `div` com `aria-label`, sem alternativa textual estruturada identificada; estados de geocodificação junto aos campos não têm região live explícita. O foco é visível, mas não há evidência de revisão com teclado/leitor de tela ou contraste medido.
15. **Semântica e validação do formulário.** O editor não está dentro de um `<form>` e não há fluxo observado de `submit`/erros por campo. As mensagens são majoritariamente toast/estado textual; isso pode dificultar correção localizada e operação assistiva.
16. **Tamanho/legibilidade do CSS.** `layout.css` está minificado em linhas extensas, o que reduz facilidade de revisão e de manutenção de breakpoints; o CSS usa `:has`, que deve ser validado nos navegadores-alvo planejados. Há fontes Google externas, adicionando uma dependência de rede para tipografia.

## 6. Débitos técnicos

- `main.js` concentra responsabilidades e estado mutável global de módulo.
- `trip-list.js` lê armazenamento por conta própria, impedindo injeção simples de coleção/repositório.
- Números editáveis são persistidos como texto, e moeda não tem representação canônica.
- IDs internos de parada não existem; igualdade de estado usa `JSON.stringify` dos pontos.
- Falta versão explícita do esquema e validação/normalização ao carregar registros.
- Erros de leitura/escrita local e de parse das respostas externas não têm contrato comum.
- Não há camada de casos de uso, tipos/DTOs, testes de serviços, UI, integração, acessibilidade ou concorrência.
- URLs e comportamento dos serviços de mapas são configurações fixas; não há cache ou telemetria de falhas.
- Acesso à coleção lê e regrava o array inteiro, adequado a pouco volume local, mas sem estratégia de escala/concorrência.
- A tela e dependências de navegador são inicializadas diretamente no módulo de entrada; faltam ciclo de vida e composição mais explícitos para múltiplas telas/plataformas.

## 7. Arquitetura futura recomendada

### Camadas e direção das dependências

```text
Web (DOM) ─┐                         ┌─ LocalTripRepository (IndexedDB/local)
           ├─ casos de uso ─ contratos├─ ApiTripRepository (REST)
Flutter ───┘                         └─ serviços de mapa/geocodificação/rota
                    │
             domínio compartilhado
```

Recomenda-se separar:

1. **Domínio:** entidades e regras puras para viagem, pontos, despesas, validação e cálculos. Sem browser, Leaflet, HTTP ou formato de UI.
2. **Aplicação:** casos de uso como criar/atualizar/listar/excluir viagem, calcular orçamento, geocodificar e planejar rota. Orquestra interfaces de repositório e serviços; expõe resultados/erros previsíveis.
3. **Portas/adaptadores:** contrato `TripRepository` assíncrono; adaptador local e adaptador REST; adaptadores separados para geocodificação/roteamento. Leaflet fica só no adaptador visual Web; Flutter usa sua própria apresentação/mapa.
4. **Apresentação:** estado de tela/view model e componentes. Recebe estado e invoca casos de uso; não acessa LocalStorage ou URL de API diretamente.

Não é necessário adotar um framework para obter a separação. Uma primeira extração de funções e contratos em módulos ES pode manter Vite e JavaScript. Para Flutter, o núcleo poderá ser implementado em Dart com os mesmos contratos e regras documentadas; não se deve pressupor compartilhamento de código JavaScript/Dart.

### Repositórios e API REST

Definir contrato assíncrono semelhante a `list`, `getById`, `create`, `update` e `delete`, com resultados tipados (em JS, validação de schema em runtime) e erros categorizados. O caso de uso depende da interface, e a composição escolhe `LocalTripRepository` ou `ApiTripRepository`. A UI não deve decidir o backend em cada componente.

O repositório local pode começar mantendo o LocalStorage atrás do contrato para reduzir o escopo da primeira mudança; depois, IndexedDB é recomendável para maior volume, transações e capacidade offline. O repositório REST deve mapear DTOs da API para o modelo de domínio e nunca expor respostas HTTP cruas à interface. A troca de repositório precisa ser explícita por modo de conta/sincronização e política de dados, com estados de carregamento e falha.

### Versionamento e migrações locais

Persistir envelope com `schemaVersion` e coleção/índices. No carregamento, validar estrutura, executar migrações sequenciais e salvar o resultado somente após validação completa. Preservar cópia recuperável ou exportação antes de uma migração destrutiva; dados inválidos devem produzir estado de recuperação e não virar silenciosamente uma lista vazia. Migrações devem ser determinísticas, idempotentes quando aplicável e testadas com fixtures de cada versão.

### Preparação para sincronização

- Operações de leitura/escrita devem ser assíncronas e idempotentes; cada viagem tem ID global estável.
- Guardar `createdAt`, `updatedAt` UTC, `revision`/`version` do servidor e, quando offline, `localUpdatedAt` e estado `pending/synced/conflict/error`.
- API atualiza com precondição (ETag/`If-Match` ou revisão esperada). Resposta de conflito deve incluir versão atual e permitir comparação/resolução, em vez de sobrescrita silenciosa.
- Registrar exclusões como tombstones até confirmação do servidor, para exclusão offline não ressuscitar a viagem em outro dispositivo.
- Começar com sincronização da entidade viagem inteira e resolução explícita de conflito por usuário. Merge automático campo a campo só deve ser introduzido quando o produto definir semântica; texto, ordem de paradas, despesas e exclusão podem ter decisões distintas.
- Paradas precisam IDs estáveis e posição explícita (`position` ou ordem de IDs). Atualização de ordem deve ser uma operação/revisão coerente.
- Dados que não precisam sincronizar (preferências de visualização, estado transitório de formulário) devem ficar fora do documento de viagem.

### Autenticação e autorização futuras

O modo local não precisa de conta para criar, editar, calcular, visualizar e excluir as próprias viagens armazenadas naquele dispositivo. Login só é necessário para sincronização remota, acesso em outro dispositivo e recursos compartilhados. Toda operação REST sobre dados privados deve autorizar o proprietário no servidor; IDs UUID não são autorização.

Para compartilhar/colaborar, exigir autenticação do proprietário e autorização por viagem/membro (papel e capacidades como visualizar, editar ou administrar). Convites devem ser vinculados a identidade e expirar/revogar; APIs precisam verificar autorização em toda leitura e mutação. Não há essas funcionalidades no código atual; são recomendações para a direção futura declarada.

### Disponibilidade offline

Manter disponíveis localmente: viagens já carregadas/salvas, pontos e coordenadas previamente obtidas, dados de custos, cálculos e visualização textual da rota/geometria armazenada. Permitir editar e enfileirar alterações para posterior sincronização. Indicar claramente pendências e conflitos.

Geocodificação nova, recálculo de rota em provedor externo e tiles não devem ser apresentados como disponíveis sem rede. Exibir dados e geometria previamente salvos sem tiles quando offline. Cache de tiles depende de política/licença e precisa de decisão própria; não assumir que o endpoint público OSM pode ser usado como serviço de produção/offline.

## 8. Proposta de modelo de dados

Separar o modelo canônico (API/domínio) do estado de edição da tela. Exemplo ilustrativo, com números definidos como inteiros de unidade mínima onde for moeda:

```json
{
  "id": "uuid",
  "ownerId": "uuid-ou-null-no-modo-local",
  "name": "Viagem de férias",
  "currency": "BRL",
  "origin": {
    "id": "uuid",
    "address": "Curitiba, PR",
    "location": { "latitude": -25.43, "longitude": -49.27, "label": "..." }
  },
  "stops": [
    { "id": "uuid", "position": 0, "address": "...", "location": null }
  ],
  "destination": {
    "id": "uuid",
    "address": "Florianópolis, SC",
    "location": { "latitude": -27.59, "longitude": -48.55, "label": "..." }
  },
  "vehicle": { "passengers": 2, "kmPerLiter": 12.0 },
  "route": {
    "distanceMeters": 300000,
    "durationSeconds": 14400,
    "source": "osrm",
    "geometry": { "type": "LineString", "coordinates": [] },
    "calculatedAt": "2026-12-27T12:00:00.000Z"
  },
  "fuelPriceMinor": 580,
  "expenses": [
    { "id": "uuid", "category": "tolls", "amountMinor": 3500, "currency": "BRL", "note": null }
  ],
  "createdAt": "2026-12-27T12:00:00.000Z",
  "updatedAt": "2026-12-27T12:00:00.000Z",
  "revision": 1
}
```

Este é um **modelo recomendado**, não o formato atual. `amountMinor` representa centavos para BRL; unidade deve ser explicitada para cada moeda. Distância em metros e duração em segundos evitam unidades implícitas. Em UI, valores em texto ficam no estado do formulário e são convertidos/validados ao confirmar. `ownerId` é atribuído pelo servidor autenticado; o cliente não pode usá-lo para conceder acesso. Campos de sincronização local podem ficar num envelope separado do objeto de domínio.

Se uma despesa for compartilhada por todas as pessoas, definir isso no modelo/contrato; não inferir alocação por pessoa a partir de centavos truncados. Para o cálculo atual, pode-se manter resultado decimal e aplicar regra de arredondamento somente na exibição ou na distribuição, com regra explícita e testada.

## 9. Plano de evolução dividido em etapas

### Etapa 0 — Definir contratos e invariantes

Documentar formato de viagem, unidades, política de arredondamento, campos obrigatórios, identidade de paradas e estados de rota. **Resolve:** ambiguidades antes de criar API ou migração. **Impacto:** contrato consistente para Web, backend e Flutter.

### Etapa 1 — Endurecer domínio e persistência local

Adicionar normalização/validação única de viagem, IDs para pontos, centavos/unidades canônicas e envelope versionado; cobrir migrações e erros de corrupção/quota. Manter LocalStorage inicialmente atrás do repositório e preservar recuperação de dados. **Resolve:** risco de dados inválidos/incompatíveis e dependência concreta. **Impacto:** mudança incremental sem exigir backend.

### Etapa 2 — Extrair casos de uso e estado de apresentação

Mover operações de salvar/carregar/excluir/cálculo/rota para serviços de aplicação; injetar repositório e dependências. Fazer componentes receberem dados e eventos, eliminando import direto de storage. **Resolve:** `main.js` monolítico e acoplamento UI-persistência. **Impacto:** lógica testável e adaptável a outra interface.

### Etapa 3 — Robustez, acessibilidade e testes de fronteira

Adicionar testes do repositório, migrações, serviços com fetch simulado, ciclos de estado e validação; tratar erros de leitura/escrita/HTTP; revisar teclado, leitor de tela, contraste e mensagens por campo. **Resolve:** riscos sem cobertura atual. **Impacto:** regressões detectadas cedo e melhor uso assistivo.

### Etapa 4 — API REST e conta opcional

Especificar contrato REST/DTO, autenticação e autorização de proprietário; implementar o adaptador remoto mantendo uso local independente. Definir exportação/recuperação e transição de conta sem perda ou mistura acidental de dados. **Resolve:** falta de sincronização e identidade remota. **Impacto:** acesso autenticado em outros dispositivos.

### Etapa 5 — Sincronização offline e conflitos

Implementar fila local, tombstones, revisões/ETags, retry com backoff, estados visíveis e tela/fluxo de conflito; usar IndexedDB se volume/transações justificarem. **Resolve:** gravações concorrentes e edições offline divergentes. **Impacto:** sincronização previsível e dados recuperáveis.

### Etapa 6 — Cliente Flutter e colaboração

Consumir API pelos mesmos contratos, implementar apresentação nativa e map adapter independente; adicionar membros/convites/permissões apenas após definir modelo de colaboração e autorização. **Resolve:** dependência atual de DOM/Leaflet e ausência de multiusuário. **Impacto:** expansão multiplataforma sem transferir detalhes visuais Web.

## 10. Prioridades

### Críticas

- **Persistência versionada e validada.** Problema: dados antigos/corrompidos podem ser ignorados ou interpretados sem migração. Impacto esperado: atualizações do app preservam dados ou oferecem recuperação em vez de perda silenciosa.
- **Capturar falhas de escrita/leitura e comunicar estado real.** Problema: `setItem` pode falhar e hoje não há tratamento em salvar. Impacto esperado: usuário sabe se a viagem foi salva e pode tentar novamente/exportar.
- **Definir contrato de domínio, unidades e validação.** Problema: strings editáveis, floats, campos incompletos e estado de rota não têm invariantes centrais. Impacto esperado: consistência entre Web, REST e Flutter.

### Altas

- **Introduzir repositório assíncrono e extrair casos de uso de `main.js`.** Problema: acoplamento à UI/LocalStorage e API futura assíncrona. Impacto esperado: adaptadores local/REST intercambiáveis e apresentação mais simples.
- **IDs estáveis em pontos/paradas e controle de revisão.** Problema: índices não são identidade e não existe prevenção de sobrescrita concorrente. Impacto esperado: ordenação/merge rastreável.
- **Formalizar estado de rota e sincronização.** Problema: rota obsoleta pode coexistir com geometria/distância anterior; não há estados pendente/conflito. Impacto esperado: resultados identificáveis e sincronização confiável.
- **Testes de repositório, migração e fronteiras HTTP/UI.** Problema: apenas cinco testes de cálculo observados. Impacto esperado: confiança para refatoração e integração de API.

### Médias

- **Melhorar contratos de erro, timeout, cache e configuração dos provedores.** Problema: falhas externas e respostas malformadas podem ter tratamento irregular. Impacto esperado: mensagens previsíveis e menos chamadas repetidas.
- **Revisar acessibilidade e semântica do formulário/mapa.** Problema: estados junto a campos e alternativa do mapa são limitados. Impacto esperado: melhor navegação por teclado e tecnologias assistivas.
- **Planejar estratégia de backup/exportação e offline.** Problema: armazenamento local pode ser removido e serviços dependem da rede. Impacto esperado: recuperação e uso básico sem conexão.
- **Modularizar/formata CSS e validar compatibilidade de navegadores.** Problema: linhas minificadas dificultam manutenção e `:has` exige suporte compatível. Impacto esperado: manutenção e previsibilidade visual melhores.

### Baixas

- **Separar configurações de endpoint e detalhes de apresentação.** Problema: URLs e fonte externa estão fixas. Impacto esperado: configuração por ambiente e troca de fornecedor mais simples.
- **Avaliar IndexedDB em vez de LocalStorage.** Problema: LocalStorage regrava o documento inteiro e não oferece transações; atualmente o volume parece pequeno. Impacto esperado: melhor escala local quando o produto exigir mais dados, sem antecipar complexidade antes da necessidade.
- **Adicionar métricas/observabilidade de sincronização quando houver backend.** Problema: não existe backend nem estado operacional hoje. Impacto esperado: diagnóstico de falhas após a fase REST, sem custo prematuro na versão local.

## Fatos observados vs recomendações

As descrições da implementação atual neste relatório derivam dos arquivos listados na seção de arquitetura. Seções de arquitetura futura, modelo proposto, etapas e prioridades são recomendações; autenticação, sincronização, colaboração, backend e banco de dados não foram encontrados implementados no código. Não foi executado teste/build nesta auditoria; a quantidade e o escopo de testes foram identificados por inspeção dos arquivos e scripts.
