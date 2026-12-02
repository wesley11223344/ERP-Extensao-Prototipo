# ERP-Extensao-Prototipo
Trabalho de extensao do IFSP

# ERP & PDV Local-First para Pequenos Comércios

Sistema web de gestão integrada (ERP) e Ponto de Venda (PDV) gratuito, desenvolvido para auxiliar pequenos comércios de bairro (como padarias, mercearias e pet shops) no controle diário de estoque, vendas e fluxo de caixa, sem depender de servidores externos ou custos de infraestrutura.

## Visão Geral e Funcionalidades

O sistema opera integralmente no navegador (*local-first*), funcionando mesmo sem conexão com a internet após o carregamento inicial:

* **Painel (Dashboard):** Exibe indicadores em tempo real (saldo em caixa, entradas e saídas do mês, alerta de estoque baixo), gráfico vetorial em SVG com a movimentação financeira dos últimos 7 dias e histórico das últimas vendas.
* **Controle de Estoque:** Cadastro, edição, busca dinâmica em tempo real e exclusão de produtos, com definição de quantidade atual e estoque mínimo para alertas de reposição.
* **Ponto de Venda (PDV / Vendas):** Montagem de carrinho de compras, validação de disponibilidade em estoque, escolha de forma de pagamento e baixa automática dos itens vendidos com lançamento imediato no caixa.
* **Fluxo de Caixa:** Registro manual de entradas e saídas financeiras, filtragem por tipo de movimentação e consolidação automática do saldo.
* **Backup e Portabilidade (JSON):** Exportação completa da base de dados em arquivo `.json`, importação com validação de estrutura e opção de restauração de dados iniciais de demonstração.

## Arquitetura Técnica e Decisões de Projeto

O projeto foi construído utilizando apenas tecnologias web nativas (**HTML5**, **CSS3** e **JavaScript Vanilla**), sem dependência de frameworks externos:

* **Arquitetura Orientada a Estado (*State-Driven UI*):** Todo o estado da aplicação (`products`, `sales`, `cash` e controle incremental `nextId`) é centralizado em um único objeto global (`state`), que atua como fonte única de verdade. Alterações na interface ocorrem sempre modificando o `state`, persistindo os dados e redesenhando a visualização correspondente.
* **Persistência Local (`localStorage`):** Os dados são serializados via `JSON.stringify` e recuperados via `JSON.parse` no `localStorage` do navegador, garantindo retenção das informações entre sessões sem necessidade de banco de dados remoto.
* **Renderização Dinâmica e Delegação de Eventos:** As telas são montadas dinamicamente via *template literals* e métodos funcionais de array (`.map()`, `.filter()`, `.reduce()`). Para lidar com elementos criados dinamicamente sem perda de performance, os eventos de `click`, `submit` e `input` são centralizados por delegação nos contêineres principais (`#nav` e `#main`).
* **Tratamento de Datas e Segurança:** As datas utilizam cálculo de fuso horário local (evitando distorções de UTC) e as entradas de texto exibidas no DOM passam por sanitização (`escapeHTML`) para prevenir injeção de HTML/XSS.
* **Manipulação de Arquivos no Navegador:** A exportação de backup gera arquivos dinamicamente em memória utilizando `Blob` e `URL.createObjectURL`, enquanto a importação utiliza `FileReader` com tratamento de exceções (`try/catch/finally`).

## Estrutura do Projeto

```text
├── index.html      # Estrutura base da aplicação, menu lateral e contêiner principal
├── style.css       # Estilização responsiva, variáveis de tema, grid/flexbox e estados visuais
├── app.js          # Estado global, persistência, renderização das telas, regras de negócio e eventos
└── README.md       # Documentação do projeto
