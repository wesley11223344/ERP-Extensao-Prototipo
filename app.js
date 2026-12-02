// Inicio da explicacao (1/2) - Wesley

/* ==================== 1. CONSTANTES E ESTADO GLOBAL ==================== */
const STORAGE_KEY = 'erp_pequeno_comercio_v1'; // Chave usada no localStorage para persistir os dados

let state = {
  products: [], // Lista de produtos cadastrados no estoque
  sales: [],    // Histórico de vendas finalizadas
  cash: [],     // Lançamentos do fluxo de caixa (entradas e saídas)
  nextId: { product: 1, sale: 1, cash: 1 } // Contadores de ID incremental para cada entidade
};

let currentView = 'dashboard'; // Tela atualmente exibida ('dashboard', 'stock', 'sales', 'cashflow')
let editingProductId = null;   // Guarda o ID do produto em edição (null significa "novo produto")
let searchQuery = '';          // Termo de busca digitado na tela de Estoque
let cashFilter = 'all';        // Filtro do fluxo de caixa ('all', 'in' ou 'out')
let cart = [];                 // Itens adicionados ao pedido atual na tela de Vendas

/* ==================== 2. FUNÇÕES AUXILIARES (HELPERS) ==================== */
const $ = (selector) => document.querySelector(selector); // Atalho para selecionar um elemento do DOM

// Formata um número como moeda brasileira (ex.: 18.9 -> "R$ 18,90")
function formatBRL(value) {
  const num = Number(value) || 0;
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// Escapa caracteres especiais para evitar injeção de HTML (XSS) ao inserir textos do usuário
function escapeHTML(text) {
  return String(text ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

// Retorna uma data no formato YYYY-MM-DD usando o fuso horário local (evita erro de UTC)
function getLocalDateOffset(daysAgo = 0) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Converte data "YYYY-MM-DD" para o padrão brasileiro "DD/MM/YYYY"
function formatDateBR(isoDate) {
  if (!isoDate || !isoDate.includes('-')) return isoDate || '';
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

// Exibe uma mensagem rápida na tela e a esconde após 2,4 segundos
function showToast(message) {
  const toastEl = $('#toast');
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastEl._timer); // Cancela timer anterior se houver cliques seguidos
  toastEl._timer = setTimeout(() => {
    toastEl.classList.remove('show');
  }, 2400);
}

/* ==================== 3. DADOS INICIAIS E PERSISTÊNCIA (LOCALSTORAGE) ==================== */
// Gera dados fictícios coerentes para facilitar a demonstração do sistema
function createSeedData() {
  const products = [
    { id: 1, name: 'Café torrado 500g', price: 18.9, cost: 11.0, stock: 24, min: 8 },
    { id: 2, name: 'Pão de queijo (kg)', price: 32.0, cost: 19.0, stock: 6, min: 5 },
    { id: 3, name: 'Refrigerante 2L', price: 9.5, cost: 6.2, stock: 40, min: 12 },
    { id: 4, name: 'Água mineral 500ml', price: 3.0, cost: 1.1, stock: 3, min: 10 },
    { id: 5, name: 'Biscoito recheado', price: 4.5, cost: 2.6, stock: 55, min: 15 }
  ];

  const sales = [];
  const cash = [];
  let saleId = 1;
  let cashId = 1;

  // Cria vendas nos últimos 7 dias [diasAtrás, índiceProduto, quantidade]
  const sampleSales = [
    [6, 1, 2],
    [5, 3, 4],
    [4, 2, 5],
    [3, 1, 3],
    [2, 4, 6],
    [1, 2, 2],
    [0, 3, 3]
  ];

  for (const [daysAgo, prodIndex, qty] of sampleSales) {
    const product = products[prodIndex - 1];
    const total = Number((product.price * qty).toFixed(2));
    const date = getLocalDateOffset(daysAgo);

    sales.push({
      id: saleId,
      date,
      items: [{ productId: product.id, name: product.name, qty, price: product.price }],
      total,
      payment: 'Pix'
    });

    // Toda venda também gera uma entrada correspondente no fluxo de caixa
    cash.push({
      id: cashId++,
      date,
      type: 'in',
      description: `Venda #${saleId}`,
      value: total,
      origin: 'sale'
    });

    saleId++;
  }

  // Adiciona algumas despesas comuns de pequeno comércio
  cash.push({ id: cashId++, date: getLocalDateOffset(5), type: 'out', description: 'Compra de mercadorias', value: 210, origin: 'manual' });
  cash.push({ id: cashId++, date: getLocalDateOffset(3), type: 'out', description: 'Conta de energia', value: 145.8, origin: 'manual' });
  cash.push({ id: cashId++, date: getLocalDateOffset(1), type: 'out', description: 'Embalagens', value: 62.4, origin: 'manual' });

  return {
    products,
    sales,
    cash,
    nextId: { product: 6, sale: saleId, cash: cashId }
  };
}

// Carrega o estado salvo do localStorage ou usa os dados iniciais se não houver nada salvo
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw); // Converte string JSON de volta para objeto JavaScript
    }
  } catch (error) {
    console.warn('Falha ao ler localStorage:', error);
  }
  return createSeedData();
}

// Salva o estado atual no navegador convertendo o objeto em texto JSON
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('Falha ao salvar no localStorage:', error);
    showToast('Não foi possível salvar os dados localmente.');
  }
}

/* ==================== 4. TELA: PAINEL (DASHBOARD) ==================== */
function renderDashboard() {
  const currentMonth = getLocalDateOffset(0).slice(0, 7); // Ex.: "2026-11"
  const sumValues = (list) => list.reduce((acc, item) => acc + Number(item.value || 0), 0);

  const incomes = state.cash.filter((item) => item.type === 'in');
  const expenses = state.cash.filter((item) => item.type === 'out');

  const balance = sumValues(incomes) - sumValues(expenses);
  const monthIncome = sumValues(incomes.filter((item) => item.date.startsWith(currentMonth)));
  const monthExpense = sumValues(expenses.filter((item) => item.date.startsWith(currentMonth)));
  const lowStockProducts = state.products.filter((prod) => prod.stock <= prod.min);

  // Monta dados dos últimos 7 dias para o gráfico de colunas em SVG
  const last7Days = [6, 5, 4, 3, 2, 1, 0].map((d) => getLocalDateOffset(d));
  const chartSeries = last7Days.map((date) => ({
    date,
    inVal: sumValues(incomes.filter((item) => item.date === date)),
    outVal: sumValues(expenses.filter((item) => item.date === date))
  }));

  const maxValue = Math.max(1, ...chartSeries.flatMap((d) => [d.inVal, d.outVal]));

  const barsSVG = chartSeries.map((dayItem, index) => {
    const x = 14 + index * 58;
    const hIn = (dayItem.inVal / maxValue) * 125;
    const hOut = (dayItem.outVal / maxValue) * 125;
    const label = `${dayItem.date.slice(8, 10)}/${dayItem.date.slice(5, 7)}`;

    return `
      <rect x="${x}" y="${150 - hIn}" width="20" height="${hIn}" rx="3" fill="var(--income)" />
      <rect x="${x + 22}" y="${150 - hOut}" width="20" height="${hOut}" rx="3" fill="var(--expense)" />
      <text x="${x + 21}" y="168" text-anchor="middle">${label}</text>
    `;
  }).join('');

  const recentSales = state.sales.slice(-5).reverse();

  return `
    <h1>Painel</h1>
    <p class="lead">Resumo rápido do caixa, estoque e vendas do negócio.</p>

    <div class="grid grid-4">
      <div class="card">
        <div class="kpi-label">Saldo em caixa</div>
        <div class="kpi-value ${balance >= 0 ? 'income' : 'expense'}">${formatBRL(balance)}</div>
      </div>
      <div class="card">
        <div class="kpi-label">Entradas no mês</div>
        <div class="kpi-value income">${formatBRL(monthIncome)}</div>
      </div>
      <div class="card">
        <div class="kpi-label">Saídas no mês</div>
        <div class="kpi-value expense">${formatBRL(monthExpense)}</div>
      </div>
      <div class="card">
        <div class="kpi-label">Estoque baixo</div>
        <div class="kpi-value ${lowStockProducts.length ? 'warn' : ''}">${lowStockProducts.length}</div>
      </div>
    </div>

    <div class="grid grid-2 section-gap">
      <div class="card">
        <h2>Entradas e saídas (últimos 7 dias)</h2>
        <svg viewBox="0 0 420 180" width="100%" role="img" aria-label="Gráfico de entradas e saídas dos últimos 7 dias">
          ${barsSVG}
        </svg>
        <div class="actions-row">
          <span class="badge income">Entradas</span>
          <span class="badge expense">Saídas</span>
        </div>
      </div>

      <div class="card">
        <h2>Reposição necessária</h2>
        ${lowStockProducts.length
          ? `<div class="table-wrap"><table>
              <thead><tr><th>Produto</th><th class="num">Situação</th></tr></thead>
              <tbody>${lowStockProducts.map((p) => `
                <tr>
                  <td>${escapeHTML(p.name)}</td>
                  <td class="num warn">${p.stock} un. (mín. ${p.min})</td>
                </tr>
              `).join('')}</tbody>
            </table></div>`
          : '<p class="empty-state">Todos os produtos estão acima do estoque mínimo.</p>'}
      </div>
    </div>

    <div class="card section-gap">
      <h2>Últimas vendas</h2>
      ${recentSales.length
        ? `<div class="table-wrap"><table>
            <thead><tr><th>Data</th><th>Venda</th><th>Pagamento</th><th class="num">Total</th></tr></thead>
            <tbody>${recentSales.map((s) => `
              <tr>
                <td>${formatDateBR(s.date)}</td>
                <td>#${s.id}</td>
                <td>${escapeHTML(s.payment)}</td>
                <td class="num">${formatBRL(s.total)}</td>
              </tr>
            `).join('')}</tbody>
          </table></div>`
        : '<p class="empty-state">Nenhuma venda registrada ainda.</p>'}
    </div>
  `;
}

// Fim da explicarcao (1/2) - Wesley

// Inicio - Parte 2 (Modulo de estoque)

/* ==================== 5. TELA: ESTOQUE ==================== */
function renderStock() {
  const editingProduct = state.products.find((p) => p.id === editingProductId) || {
    name: '', price: '', cost: '', stock: '', min: ''
  };

  const filteredProducts = state.products.filter((p) =>
    p.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return `
    <h1>Estoque</h1>
    <p class="lead">Cadastre produtos, acompanhe margem e controle quantidades.</p>

    <div class="card">
      <h2>${editingProductId ? 'Editar produto' : 'Novo produto'}</h2>
      <form id="product-form" class="form-grid">
        <label class="field">
          Nome do produto
          <input id="prod-name" type="text" required value="${escapeHTML(editingProduct.name)}" placeholder="Ex.: Açúcar 1kg">
        </label>
        <label class="field">
          Preço de venda (R$)
          <input id="prod-price" type="number" step="0.01" min="0" required value="${editingProduct.price}">
        </label>
        <label class="field">
          Preço de custo (R$)
          <input id="prod-cost" type="number" step="0.01" min="0" required value="${editingProduct.cost}">
        </label>
        <label class="field">
          Quantidade atual
          <input id="prod-stock" type="number" min="0" required value="${editingProduct.stock}">
        </label>
        <label class="field">
          Estoque mínimo
          <input id="prod-min" type="number" min="0" required value="${editingProduct.min}">
        </label>
        <div class="actions-row">
          <button type="submit" class="btn">${editingProductId ? 'Salvar alterações' : 'Adicionar'}</button>
          ${editingProductId ? '<button type="button" id="btn-cancel-edit" class="btn ghost">Cancelar</button>' : ''}
        </div>
      </form>
    </div>

    <div class="card section-gap">
      <h2>Produtos cadastrados (${state.products.length})</h2>
      <label class="field" style="max-width: 320px; margin-bottom: 12px;">
        Buscar por nome
        <input id="prod-search" type="search" value="${escapeHTML(searchQuery)}" placeholder="Digite para filtrar...">
      </label>
      <div id="product-table-container">${renderProductTable(filteredProducts)}</div>
    </div>
  `;
}

function renderProductTable(products) {
  if (!products.length) {
    return '<p class="empty-state">Nenhum produto encontrado.</p>';
  }

  const rows = products.map((p) => {
    const marginPercent = p.price > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : 0;
    const isLow = p.stock <= p.min;

    return `
      <tr>
        <td>${escapeHTML(p.name)}</td>
        <td class="num">${formatBRL(p.price)}</td>
        <td class="num">${marginPercent}%</td>
        <td class="num ${isLow ? 'warn' : ''}">${p.stock}${isLow ? ' ⚠' : ''}</td>
        <td class="num">
          <button type="button" class="btn ghost sm" data-action="edit-prod" data-id="${p.id}">Editar</button>
          <button type="button" class="btn danger sm" data-action="del-prod" data-id="${p.id}">Excluir</button>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Produto</th>
            <th class="num">Preço</th>
            <th class="num">Margem</th>
            <th class="num">Qtd.</th>
            <th class="num">Ações</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

function handleProductSubmit(event) {
  event.preventDefault(); // Impede que o formulário recarregue a página

  const data = {
    name: $('#prod-name').value.trim(),
    price: Number($('#prod-price').value),
    cost: Number($('#prod-cost').value),
    stock: Math.floor(Number($('#prod-stock').value)),
    min: Math.floor(Number($('#prod-min').value))
  };

  if (!data.name || Number.isNaN(data.price) || data.price < 0 || data.cost < 0 || data.stock < 0 || data.min < 0) {
    showToast('Preencha os campos com valores válidos.');
    return;
  }

  if (editingProductId !== null) {
    const target = state.products.find((p) => p.id === editingProductId);
    if (target) Object.assign(target, data);
    editingProductId = null;
    showToast('Produto atualizado.');
  } else {
    state.products.push({ id: state.nextId.product++, ...data });
    showToast('Produto adicionado ao estoque.');
  }

  saveState();
  render();
}

function deleteProduct(id) {
  if (!confirm('Deseja realmente excluir este produto?')) return;
  state.products = state.products.filter((p) => p.id !== id);
  if (editingProductId === id) editingProductId = null;
  saveState();
  render();
  showToast('Produto removido.');
}

// Fim explicacao - Pessoa 2 (Modulo de estoque)

// Inicio Explicacao - Pessoa 3 (Modulo de vendas)

/* ==================== 6. TELA: VENDAS ==================== */
function renderSales() {
  const totalCart = cart.reduce((sum, item) => sum + item.qty * item.price, 0);

  const productOptions = state.products.map((p) => {
    const disabledAttr = p.stock <= 0 ? 'disabled' : '';
    const stockLabel = p.stock <= 0 ? 'sem estoque' : `${p.stock} un.`;
    return `<option value="${p.id}" ${disabledAttr}>${escapeHTML(p.name)} (${stockLabel})</option>`;
  }).join('');

  const cartRows = cart.map((item, idx) => `
    <tr>
      <td>${item.qty}× ${escapeHTML(item.name)}</td>
      <td class="num">${formatBRL(item.qty * item.price)}</td>
      <td class="num"><button type="button" class="btn danger sm" data-action="remove-cart" data-index="${idx}">Remover</button></td>
    </tr>
  `).join('');

  const historyRows = state.sales.slice().reverse().slice(0, 12).map((sale) => `
    <tr>
      <td>${formatDateBR(sale.date)}<br><span class="badge">${escapeHTML(sale.payment)}</span></td>
      <td>${sale.items.map((i) => `${i.qty}× ${escapeHTML(i.name)}`).join(', ')}</td>
      <td class="num">${formatBRL(sale.total)}</td>
    </tr>
  `).join('');

  return `
    <h1>Vendas</h1>
    <p class="lead">Monte o pedido, dê baixa automática no estoque e lance no caixa.</p>

    <div class="grid grid-2">
      <div class="card">
        <h2>Novo pedido</h2>
        <form id="cart-form" class="form-grid">
          <label class="field">
            Produto
            <select id="sale-product">${productOptions || '<option value="">Sem produtos cadastrados</option>'}</select>
          </label>
          <label class="field">
            Quantidade
            <input id="sale-qty" type="number" min="1" value="1" required>
          </label>
          <div>
            <button type="submit" class="btn" ${state.products.length ? '' : 'disabled'}>Adicionar</button>
          </div>
        </form>

        <div class="section-gap">
          ${cart.length
            ? `<div class="table-wrap"><table><tbody>${cartRows}</tbody></table></div>`
            : '<p class="empty-state">O pedido está vazio.</p>'}
        </div>

        <div class="cart-total">
          <span>Total</span>
          <span>${formatBRL(totalCart)}</span>
        </div>

        <label class="field">
          Forma de pagamento
          <select id="sale-payment">
            <option value="Pix">Pix</option>
            <option value="Dinheiro">Dinheiro</option>
            <option value="Cartão de débito">Cartão de débito</option>
            <option value="Cartão de crédito">Cartão de crédito</option>
          </select>
        </label>

        <div class="actions-row">
          <button type="button" id="btn-finish-sale" class="btn" ${cart.length ? '' : 'disabled'}>Finalizar venda</button>
        </div>
      </div>

      <div class="card">
        <h2>Histórico de vendas</h2>
        ${historyRows
          ? `<div class="table-wrap"><table>
              <thead><tr><th>Data</th><th>Itens</th><th class="num">Total</th></tr></thead>
              <tbody>${historyRows}</tbody>
            </table></div>`
          : '<p class="empty-state">Nenhuma venda registrada ainda.</p>'}
      </div>
    </div>
  `;
}

function handleAddToCart(event) {
  event.preventDefault();

  const productId = Number($('#sale-product').value);
  const qty = Math.floor(Number($('#sale-qty').value));
  const product = state.products.find((p) => p.id === productId);

  if (!product || qty <= 0) {
    showToast('Selecione um produto e quantidade válida.');
    return;
  }

  const existingCartItem = cart.find((item) => item.productId === product.id);
  const alreadyInCart = existingCartItem ? existingCartItem.qty : 0;

  // Garante que o pedido não ultrapasse a quantidade disponível em estoque
  if (alreadyInCart + qty > product.stock) {
    showToast(`Estoque insuficiente: restam ${product.stock - alreadyInCart} un.`);
    return;
  }

  if (existingCartItem) {
    existingCartItem.qty += qty;
  } else {
    cart.push({ productId: product.id, name: product.name, qty, price: product.price });
  }

  render();
}

function finishSale() {
  if (!cart.length) return;

  const total = Number(cart.reduce((sum, item) => sum + item.qty * item.price, 0).toFixed(2));
  const saleId = state.nextId.sale++;
  const date = getLocalDateOffset(0);
  const payment = $('#sale-payment').value;

  // Abate a quantidade vendida do estoque de cada produto
  for (const item of cart) {
    const product = state.products.find((p) => p.id === item.productId);
    if (product) {
      product.stock = Math.max(0, product.stock - item.qty);
    }
  }

  state.sales.push({
    id: saleId,
    date,
    items: cart.map((i) => ({ ...i })),
    total,
    payment
  });

  state.cash.push({
    id: state.nextId.cash++,
    date,
    type: 'in',
    description: `Venda #${saleId}`,
    value: total,
    origin: 'sale'
  });

  cart = [];
  saveState();
  render();
  showToast(`Venda #${saleId} concluída!`);
}

// Fim da explicacao - Pessoa 3 (Modulo de vendas)

// Inicio da explicacao - Pessoa 4 ( Modulo de fluxo de caixa)

/* ==================== 7. TELA: FLUXO DE CAIXA ==================== */
function renderCashflow() {
  const sumByType = (type) =>
    state.cash.filter((item) => item.type === type).reduce((acc, item) => acc + Number(item.value || 0), 0);

  const totalIn = sumByType('in');
  const totalOut = sumByType('out');
  const balance = totalIn - totalOut;

  const filteredCash = state.cash
    .filter((item) => cashFilter === 'all' || item.type === cashFilter)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const rows = filteredCash.map((item) => `
    <tr>
      <td>${formatDateBR(item.date)}</td>
      <td>${escapeHTML(item.description)}</td>
      <td class="num ${item.type === 'in' ? 'income' : 'expense'}">
        ${item.type === 'out' ? '−' : '+'} ${formatBRL(item.value)}
      </td>
      <td class="num">
        <button type="button" class="btn danger sm" data-action="del-cash" data-id="${item.id}">Excluir</button>
      </td>
    </tr>
  `).join('');

  return `
    <h1>Fluxo de caixa</h1>
    <p class="lead">Vendas entram automaticamente. Registre aqui outras entradas e despesas.</p>

    <div class="grid grid-4">
      <div class="card">
        <div class="kpi-label">Entradas</div>
        <div class="kpi-value income">${formatBRL(totalIn)}</div>
      </div>
      <div class="card">
        <div class="kpi-label">Saídas</div>
        <div class="kpi-value expense">${formatBRL(totalOut)}</div>
      </div>
      <div class="card">
        <div class="kpi-label">Saldo atual</div>
        <div class="kpi-value ${balance >= 0 ? 'income' : 'expense'}">${formatBRL(balance)}</div>
      </div>
    </div>

    <div class="card section-gap">
      <h2>Novo lançamento</h2>
      <form id="cash-form" class="form-grid">
        <label class="field">
          Tipo
          <select id="cash-type">
            <option value="out">Saída (despesa)</option>
            <option value="in">Entrada</option>
          </select>
        </label>
        <label class="field">
          Descrição
          <input id="cash-desc" type="text" required placeholder="Ex.: Aluguel, limpeza">
        </label>
        <label class="field">
          Valor (R$)
          <input id="cash-value" type="number" step="0.01" min="0.01" required>
        </label>
        <label class="field">
          Data
          <input id="cash-date" type="date" required value="${getLocalDateOffset(0)}">
        </label>
        <div>
          <button type="submit" class="btn">Lançar</button>
        </div>
      </form>
    </div>

    <div class="card section-gap">
      <h2>Lançamentos</h2>
      <div class="actions-row" style="margin-bottom: 12px;">
        <button type="button" class="btn sm ${cashFilter === 'all' ? '' : 'ghost'}" data-filter="all">Todos</button>
        <button type="button" class="btn sm ${cashFilter === 'in' ? '' : 'ghost'}" data-filter="in">Entradas</button>
        <button type="button" class="btn sm ${cashFilter === 'out' ? '' : 'ghost'}" data-filter="out">Saídas</button>
      </div>
      ${rows
        ? `<div class="table-wrap"><table>
            <thead><tr><th>Data</th><th>Descrição</th><th class="num">Valor</th><th class="num">Ação</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>`
        : '<p class="empty-state">Nenhum lançamento encontrado para este filtro.</p>'}
    </div>
  `;
}

function handleCashSubmit(event) {
  event.preventDefault();

  const description = $('#cash-desc').value.trim();
  const value = Number($('#cash-value').value);
  const date = $('#cash-date').value;
  const type = $('#cash-type').value;

  if (!description || Number.isNaN(value) || value <= 0 || !date) {
    showToast('Preencha os dados do lançamento corretamente.');
    return;
  }

  state.cash.push({
    id: state.nextId.cash++,
    date,
    type,
    description,
    value,
    origin: 'manual'
  });

  saveState();
  render();
  showToast('Lançamento registrado no caixa.');
}

function deleteCashEntry(id) {
  state.cash = state.cash.filter((item) => item.id !== id);
  saveState();
  render();
  showToast('Lançamento removido.');
}

// Fim da explicacao - Pessoa 4 ( Modulo de fluxo de caixa )

// Inicio da explicacao (2/2) - Wesley

/* ==================== 8. EXPORTAR, IMPORTAR, RESETAR E EVENTOS ==================== */
function exportJSON() {
  const jsonContent = JSON.stringify(state, null, 2);
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `erp-dados-${getLocalDateOffset(0)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url); // Libera a URL temporária da memória
  showToast('Dados exportados em JSON.');
}

function importJSON(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!Array.isArray(parsed.products) || !Array.isArray(parsed.sales) || !Array.isArray(parsed.cash)) {
        showToast('Arquivo JSON inválido para este sistema.');
        return;
      }
      state = {
        products: parsed.products,
        sales: parsed.sales,
        cash: parsed.cash,
        nextId: parsed.nextId || { product: 100, sale: 100, cash: 100 }
      };
      cart = [];
      editingProductId = null;
      saveState();
      render();
      showToast('Dados importados com sucesso!');
    } catch {
      showToast('Erro ao ler o arquivo JSON.');
    } finally {
      event.target.value = ''; // Permite reimportar o mesmo arquivo se necessário
    }
  };
  reader.readAsText(file);
}

function resetDemoData() {
  if (!confirm('Apagar os dados atuais e restaurar os dados de exemplo?')) return;
  state = createSeedData();
  cart = [];
  editingProductId = null;
  saveState();
  render();
  showToast('Dados de exemplo restaurados.');
}

const views = {
  dashboard: renderDashboard,
  stock: renderStock,
  sales: renderSales,
  cashflow: renderCashflow
};

function render() {
  $('#main').innerHTML = views[currentView]();
}

// Navegação pelas abas do menu lateral
$('#nav').addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-view]');
  if (!btn) return;

  currentView = btn.dataset.view;
  editingProductId = null;

  document.querySelectorAll('#nav .nav-btn').forEach((navBtn) => {
    navBtn.classList.toggle('active', navBtn === btn);
  });

  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// Delegação de envios de formulários dentro da área principal
$('#main').addEventListener('submit', (event) => {
  if (event.target.id === 'product-form') handleProductSubmit(event);
  if (event.target.id === 'cart-form') handleAddToCart(event);
  if (event.target.id === 'cash-form') handleCashSubmit(event);
});

// Delegação de cliques em botões gerados dinamicamente dentro da área principal
$('#main').addEventListener('click', (event) => {
  const target = event.target;

  if (target.id === 'btn-cancel-edit') {
    editingProductId = null;
    render();
    return;
  }

  if (target.id === 'btn-finish-sale') {
    finishSale();
    return;
  }

  const filterVal = target.dataset.filter;
  if (filterVal) {
    cashFilter = filterVal;
    render();
    return;
  }

  const action = target.dataset.action;
  if (!action) return;

  if (action === 'edit-prod') {
    editingProductId = Number(target.dataset.id);
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (action === 'del-prod') {
    deleteProduct(Number(target.dataset.id));
  } else if (action === 'remove-cart') {
    cart.splice(Number(target.dataset.index), 1);
    render();
  } else if (action === 'del-cash') {
    deleteCashEntry(Number(target.dataset.id));
  }
});

// Busca dinâmica na tabela de estoque sem recarregar a tela inteira
$('#main').addEventListener('input', (event) => {
  if (event.target.id === 'prod-search') {
    searchQuery = event.target.value;
    const filtered = state.products.filter((p) =>
      p.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );
    const container = $('#product-table-container');
    if (container) container.innerHTML = renderProductTable(filtered);
  }
});

// Eventos dos botões fixos no rodapé da barra lateral
$('#btn-export').addEventListener('click', exportJSON);
$('#input-import').addEventListener('change', importJSON);
$('#btn-reset').addEventListener('click', resetDemoData);

// Inicialização da aplicação ao abrir a página
state = loadState();
render();

// Fim da explicacao (2/2) - Wesley