# TripCalc

Aplicação web para planejar viagens rodoviárias no Brasil e estimar combustível, despesas e custo por passageiro. Feita com HTML, CSS e JavaScript ES Modules, sem backend ou framework de interface.

## Requisitos

- Node.js 20.19+ ou 22.12+ e npm.
- Conexão com a internet para Leaflet/OpenStreetMap, busca Nominatim e rotas OSRM. O cálculo e as viagens salvas continuam locais.

## Instalação e execução

```bash
npm install
npm run dev
```

Abra o endereço local mostrado pelo Vite. Para gerar e visualizar a versão de produção:

```bash
npm run build
npm run preview
```

Testes das regras de cálculo:

```bash
npm test
```

## Como usar

1. Digite origem e destino e use o botão de pesquisa de cada ponto. A pesquisa é manual, sem autocomplete.
2. Adicione paradas e use as setas para organizar a ordem.
3. Calcule a rota com OSRM ou informe a distância manualmente quando o serviço falhar.
4. Informe passageiros, consumo médio e preço do combustível; adicione despesas opcionais.
5. Salve a viagem. Ela pode ser carregada ou excluída na lista local.

## Organização

- `src/components/`: formulário de roteiro, mapa Leaflet, resumo e viagens salvas.
- `src/services/`: geocodificação Nominatim, roteamento OSRM e LocalStorage.
- `src/calculations/`: cálculo de combustível, despesas e total da viagem (com testes).
- `src/styles/`: estilos base, layout e componentes responsivos.

## Limitações conhecidas

- Nominatim público é usado somente após ação explícita do usuário. Não há autocomplete; o serviço pode limitar ou recusar solicitações. Evite consultas repetitivas e não dependa dele como serviço garantido.
- O servidor público OSRM é uma demonstração compartilhada, sem SLA; pode falhar, aplicar limites ou ter dados incompletos. Distância/tempo são estimativas de rota, sem trânsito em tempo real.
- Tiles públicos do OpenStreetMap dependem de conectividade e devem respeitar a política de uso dos tiles. A atribuição aos contribuidores OSM aparece no mapa.
- Preços de combustível e pedágios não são obtidos automaticamente. Despesas, consumo e preço precisam ser informados pelo usuário.
- As viagens ficam no LocalStorage deste navegador/dispositivo. Limpeza dos dados do navegador os remove; não existe sincronização ou backup em nuvem.
- Os serviços externos recebem os endereços digitados e as coordenadas necessárias para montar uma rota.
- Os testes automatizados cobrem cálculos. Não foi feita validação visual automatizada em todos os tamanhos de tela.
