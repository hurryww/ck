// 前端逻辑：调用后端 API，渲染报表，订阅刷新事件
const socket = io ? io() : null;

async function api(path, opts) {
  const res = await fetch(path, opts);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  return res.json();
}

async function loadHistoryChoices() {
  try {
    const data = await api('/api/history-choices');
    fillDatalist('deviceTypes', data.device_types);
    fillDatalist('brands', data.brands);
    fillDatalist('models', data.models);
    fillDatalist('prices', data.purchase_prices.map(String));
    fillDatalist('contracts', data.contract_nos);
  } catch (err) {
    console.error('加载历史选项失败', err);
  }
}
function fillDatalist(id, arr) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = arr.map(v => `<option value="${escapeHtml(v)}">`).join('');
}
function escapeHtml(s) {
  if (!s && s !== 0) return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

document.getElementById('inbound-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    device_type: document.getElementById('in-device_type').value.trim(),
    brand: document.getElementById('in-brand').value.trim(),
    model: document.getElementById('in-model').value.trim(),
    purchase_price: parseFloat(document.getElementById('in-price').value),
    contract_no: document.getElementById('in-contract').value.trim(),
    quantity: parseInt(document.getElementById('in-quantity').value, 10)
  };
  try {
    await api('/api/inbound', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    });
    alert('入库成功');
    document.getElementById('inbound-form').reset();
    await refreshAll();
  } catch (err) {
    alert('入库失败：' + err.message);
  }
});

async function loadBatches() {
  const select = document.getElementById('batch-select');
  select.innerHTML = '<option>加载中...</option>';
  try {
    const rows = await api('/api/inventory/raw');
    if (!rows.length) {
      select.innerHTML = '<option value="">暂无库存</option>';
      return;
    }
    select.innerHTML = rows.map(r => {
      const label = `${r.id} | ${r.device_type} / ${r.brand} / ${r.model} | 单价:${r.purchase_price} | 数量:${r.quantity} | 合同:${r.contract_no || '-'}`
      return `<option value="${r.id}" data-qty="${r.quantity}" data-price="${r.purchase_price}">${escapeHtml(label)}</option>`;
    }).join('');
  } catch (err) {
    select.innerHTML = '<option value="">加载失败</option>';
  }
}

document.getElementById('batch-select').addEventListener('change', (e) => {
  const opt = e.target.selectedOptions[0];
  if (!opt) return;
  const qty = opt.dataset.qty;
  const price = opt.dataset.price;
  document.getElementById('out-quantity').max = qty;
  // 默认出库单价建议为进货价的 1.1 倍（只是建议）
  document.getElementById('out-price').value = (Number(price) * 1.1).toFixed(2);
});

document.getElementById('outbound-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const batch_id = parseInt(document.getElementById('batch-select').value, 10);
  const quantity = parseInt(document.getElementById('out-quantity').value, 10);
  const outbound_price = parseFloat(document.getElementById('out-price').value);
  if (!batch_id) { alert('请选择批次'); return; }
  try {
    await api('/api/outbound', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ batch_id, quantity, outbound_price })
    });
    alert('出库成功');
    document.getElementById('outbound-form').reset();
    await refreshAll();
  } catch (err) {
    alert('出库失败：' + err.message);
  }
});

async function renderInventory(filter = {}) {
  const container = document.getElementById('inventory-report');
  container.innerHTML = '加载中...';
  const params = new URLSearchParams(filter);
  const data = await api('/api/search?' + params.toString());
  if (!data.rows.length) {
    container.innerHTML = '<div class="text-muted">暂无库存</div>';
    return;
  }
  const rows = data.rows;
  let html = `<div class="table-responsive"><table class="table table-sm table-striped align-middle">
    <thead><tr>
      <th>设备类型</th><th>品牌</th><th>型号</th><th>进货价</th><th>合同编号</th><th>数量</th><th>金额</th>
    </tr></thead><tbody>`;
  for (const r of rows) {
    html += `<tr>
      <td>${escapeHtml(r.device_type)}</td>
      <td>${escapeHtml(r.brand)}</td>
      <td>${escapeHtml(r.model)}</td>
      <td>${Number(r.purchase_price).toFixed(2)}</td>
      <td>${escapeHtml(r.contract_no)}</td>
      <td>${r.total_quantity}</td>
      <td>${Number(r.total_amount).toFixed(2)}</td>
    </tr>`;
  }
  html += `</tbody></table></div>`;
  html += `<div class="text-end fw-bold">库存总金额：￥${Number(data.totalAmount).toFixed(2)}</div>`;
  container.innerHTML = html;
}

async function renderOutboundReport() {
  const container = document.getElementById('outbound-report');
  container.innerHTML = '加载中...';
  const data = await api('/api/outbound/report');
  if (!data.rows.length) {
    container.innerHTML = '<div class="text-muted">暂无出库记录</div>';
    return;
  }
  let html = `<div class="table-responsive"><table class="table table-sm table-striped align-middle">
    <thead><tr>
      <th>设备类型</th><th>品牌</th><th>型号</th><th>进货价</th><th>合同编号</th><th>数量</th><th>出库金额</th><th>盈利</th>
    </tr></thead><tbody>`;
  for (const r of data.rows) {
    html += `<tr>
      <td>${escapeHtml(r.device_type)}</td>
      <td>${escapeHtml(r.brand)}</td>
      <td>${escapeHtml(r.model)}</td>
      <td>${Number(r.purchase_price).toFixed(2)}</td>
      <td>${escapeHtml(r.contract_no)}</td>
      <td>${r.total_quantity}</td>
      <td>${Number(r.total_out_amount).toFixed(2)}</td>
      <td>${Number(r.total_profit).toFixed(2)}</td>
    </tr>`;
  }
  html += `</tbody></table></div>`;
  html += `<div class="text-end fw-bold">总盈利：￥${Number(data.totalProfit).toFixed(2)}</div>`;
  container.innerHTML = html;
}

document.getElementById('search-btn').addEventListener('click', async () => {
  const filter = {
    device_type: document.getElementById('search-type').value.trim(),
    brand: document.getElementById('search-brand').value.trim(),
    model: document.getElementById('search-model').value.trim(),
    contract_no: document.getElementById('search-contract').value.trim()
  };
  // remove empty keys
  Object.keys(filter).forEach(k => { if (!filter[k]) delete filter[k]; });
  await renderInventory(filter);
});

async function refreshAll() {
  await loadHistoryChoices();
  await loadBatches();
  await renderInventory({});
  await renderOutboundReport();
}

// 首次加载
refreshAll();

// socket 实时刷新
if (socket) {
  socket.on('refresh', () => {
    console.log('收到刷新通知');
    refreshAll();
  });
}