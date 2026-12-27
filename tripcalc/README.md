# TripCalc

TripCalc é uma aplicação web para planejar viagens rodoviárias e estimar seus custos, inicialmente com foco no Brasil. Em um só lugar, permite organizar os pontos do trajeto, estimar distância e tempo de direção e calcular despesas para a viagem e por passageiro.

## Status do projeto

O TripCalc está em desenvolvimento ativo. As funcionalidades descritas como implementadas refletem o estado atual do repositório; os itens do roadmap estão planejados e ainda não fazem parte da aplicação.

## Proposta

Planejar uma viagem de carro costuma exigir juntar informações de rota, consumo do veículo, preço do combustível, despesas e quantidade de pessoas. O TripCalc reúne esses dados para ajudar a montar um roteiro e obter uma estimativa de custo antes de sair.

Os valores são estimativas baseadas nas informações fornecidas pelo usuário. O TripCalc não consulta preços atualizados de combustível nem calcula automaticamente valores de pedágio.

## Funcionalidades implementadas

- Informar origem, destino e adicionar, remover e reordenar paradas.
- Pesquisar endereços no Brasil sob demanda e posicionar os pontos encontrados no mapa.
- Calcular uma rota rodoviária, sua distância, duração estimada e geometria para exibição no mapa.
- Informar a distância manualmente quando necessário.
- Estimar litros e custo de combustível a partir da distância, consumo médio e preço por litro informados.
- Incluir despesas de pedágios, alimentação, hospedagem, estacionamento e outros custos.
- Exibir o custo total estimado e a divisão por passageiro.
- Salvar, carregar e excluir viagens neste navegador/dispositivo.

## Como usar

1. Informe a origem e o destino da viagem.
2. Pesquise os endereços para posicioná-los no mapa; adicione, remova ou reordene paradas conforme necessário.
3. Defina a rota para calcular distância e tempo estimado ou informe a distância manualmente.
4. Preencha a quantidade de passageiros, o consumo médio do veículo, o preço do combustível e as despesas adicionais.
5. Consulte o resumo de custos e salve a viagem neste dispositivo.

## Tecnologias

- HTML e CSS para a interface e o layout responsivo.
- JavaScript com ES Modules, sem framework de interface.
- [Vite](https://vite.dev/) para servidor de desenvolvimento e build.
- [Leaflet](https://leafletjs.com/) para o mapa interativo.
- [OpenStreetMap](https://www.openstreetmap.org/) para os tiles do mapa.
- [Nominatim](https://nominatim.org/) para pesquisa de endereços.
- [OSRM](https://project-osrm.org/) para estimativa de rotas rodoviárias.
- LocalStorage do navegador para persistência local.
- `node:test` (runner nativo do Node.js) para testes automatizados.

## Arquitetura e pastas

A aplicação é uma SPA sem framework de UI. `src/main.js` monta a interface e coordena o estado, os eventos, os serviços e os componentes. As responsabilidades estão distribuídas parcialmente pelos módulos abaixo:

```text
.
├── index.html                         # Documento HTML de entrada
├── public/                            # Arquivos públicos estáticos
├── src/
│   ├── application/use-cases/         # Casos de uso de listar, buscar, salvar e excluir viagens
│   ├── calculations/                  # Cálculos de combustível, despesas e custo total
│   ├── components/                    # Formulário, mapa, resumo e lista de viagens
│   ├── domain/                        # Modelo, validação, contratos e estado de rota
│   ├── repositories/                  # Repositório local de viagens
│   ├── services/                      # Geocodificação, roteamento e armazenamento
│   ├── styles/                        # Estilos globais e de layout
│   └── main.js                        # Inicialização e coordenação da aplicação
├── package.json                       # Dependências e scripts npm
└── vite.config.js                     # Configuração do Vite
```

Os casos de uso e o repositório local são implementados em JavaScript no próprio cliente. O repositório converte o modelo de domínio para o formato legado persistido no LocalStorage. Não há servidor ou API própria no projeto.

## Requisitos

- Node.js `^20.19.0 || >=22.12.0`, conforme o campo `engines` do Vite 8.4.6 resolvido no `package-lock.json`. Isso inclui Node 20.19 ou superior dentro da série 20 e Node 22.12 ou superior; Node 21 não está incluído.
- npm.
- Navegador moderno com suporte às APIs usadas pela aplicação, incluindo LocalStorage, `fetch` e `crypto.randomUUID`.
- Acesso à internet para pesquisar endereços, solicitar rotas e carregar os tiles do mapa. Cálculos e viagens já salvas são locais.

## Instalação e execução local

Na raiz do repositório, instale as dependências e inicie o servidor de desenvolvimento:

```bash
npm install
npm run dev
```

Abra no navegador o endereço local informado pelo Vite.

## Testes e build

Executar a suíte de testes com o runner nativo do Node.js:

```bash
npm test
```

Gerar os arquivos de produção:

```bash
npm run build
```

Servir localmente o build para conferência:

```bash
npm run preview
```

## Limitações e integrações externas

- A busca usa o serviço público Nominatim após ação explícita do usuário. Não há autocomplete; o serviço pode impor limites, ficar indisponível ou não encontrar um endereço.
- O roteamento usa a instância pública de demonstração do OSRM, sem garantia de disponibilidade. A rota e o tempo são estimativas e não consideram trânsito em tempo real. Se o cálculo falhar, é possível informar a distância manualmente.
- Os tiles do OpenStreetMap dependem de conexão e da disponibilidade do serviço. O mapa exibe atribuição aos contribuidores do OpenStreetMap.
- Combustível e pedágios não são consultados automaticamente. O usuário informa preço por litro, consumo e despesas.
- As viagens ficam no LocalStorage do navegador/dispositivo atual. Limpar os dados do navegador pode removê-las; não há conta, backend, sincronização ou backup em nuvem.
- Endereços pesquisados e coordenadas necessárias para o trajeto são enviados aos serviços externos correspondentes.
- O repositório contém testes automatizados de domínio, cálculos e persistência local. Não há teste automatizado de interface ponta a ponta configurado.

## Roadmap — planejado

Todos os itens abaixo são planejados e não fazem parte da versão implementada descrita acima:

- Planejamento de ida e volta, com possibilidade de configurar rotas diferentes para cada trecho.
- Organização inteligente de itinerários e paradas.
- Compartilhamento de viagens e divisão de despesas entre participantes.
- API/backend para armazenar viagens fora do dispositivo.
- Autenticação e sincronização entre dispositivos.
- Aplicativo Android integrado ao mesmo modelo de viagens.
- Integrações para obter preços de combustível e custos de pedágio automaticamente.

