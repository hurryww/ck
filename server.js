const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const db = require('./db');

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server);

const PORT = 3000;

// Utility: send refresh event
function broadcastRefresh() {
  io.emit('refresh');
}

// APIs

// 获取历史输入选项（用于自动完成）
app.get('/api/history-choices', async (req, res) => {
  try {
    const [types] = await db.query('SELECT DISTINCT device_type FROM inventory_batches ORDER BY device_type');
    const [brands] = await db.query('SELECT DISTINCT brand FROM inventory_batches ORDER BY brand');
    const [models] = await db.query('SELECT DISTINCT model FROM inventory_batches ORDER BY model');
    const [prices] = await db.query('SELECT DISTINCT purchase_price FROM inventory_batches ORDER BY purchase_price');
    const [contracts] = await db.query('SELECT DISTINCT contract_no FROM inventory_batches ORDER BY contract_no');
    res.json({
      device_types: types.map(r => r.device_type).filter(v => v),
      brands: brands.map(r => r.brand).filter(v => v),
      models: models.map(r => r.model).filter(v => v),
      purchase_prices: prices.map(r => r.purchase_price).filter(v => v),
      contract_nos: contracts.map(r => r.contract_no).filter(v => v),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取历史选项失败' });
  }
});

// 入库：新增批次
app.post('/api/inbound', async (req, res) => {
  try {
    const { device_type, brand, model, purchase_price, contract_no, quantity } = req.body;
    if (!device_type || !brand || !model || !purchase_price || !quantity) {
      return res.status(400).json({ error: '缺少必填字段' });
    }
    const created_at = new Date();
    const sql = `INSERT INTO inventory_batches
      (device_type, brand, model, purchase_price, contract_no, quantity, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`;
    const [result] = await db.query(sql, [device_type, brand, model, purchase_price, contract_no || '', quantity, created_at]);
    broadcastRefresh();
    res.json({ success: true, insertId: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '入库失败' });
  }
});

// 获取原始批次（用于出库选择）
app.get('/api/inventory/raw', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM inventory_batches ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: '获取原始批次失败' });
  }
});

// 库存报表（合并相同属性项）
app.get('/api/inventory', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT device_type, brand, model, purchase_price, contract_no,
             SUM(quantity) AS total_quantity,
             SUM(quantity * purchase_price) AS total_amount
      FROM inventory_batches
      GROUP BY device_type, brand, model, purchase_price, contract_no
      ORDER BY device_type, brand, model
    `);
    // 计算整体金额
    const totalAmount = rows.reduce((s, r) => s + Number(r.total_amount || 0), 0);
    res.json({ rows, totalAmount });
  } catch (err) {
    res.status(500).json({ error: '获取库存报表失败' });
  }
});

// 出库：从指定批次批量出库（可分批）
app.post('/api/outbound', async (req, res) => {
  try {
    const { batch_id, quantity, outbound_price } = req.body;
    if (!batch_id || !quantity || !outbound_price) {
      return res.status(400).json({ error: '缺少必填字段' });
    }
    // 先查询批次
    const [[batch]] = await db.query('SELECT * FROM inventory_batches WHERE id = ?', [batch_id]);
    if (!batch) return res.status(400).json({ error: '指定批次不存在' });
    if (quantity > batch.quantity) return res.status(400).json({ error: '出库数量超过库存' });

    const created_at = new Date();
    const profit = (Number(outbound_price) - Number(batch.purchase_price)) * Number(quantity);
    const outboundSql = `INSERT INTO outbound_records
      (batch_id, device_type, brand, model, purchase_price, contract_no, quantity, outbound_price, profit, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    await db.query(outboundSql, [
      batch_id, batch.device_type, batch.brand, batch.model, batch.purchase_price, batch.contract_no,
      quantity, outbound_price, profit, created_at
    ]);

    // 更新/删除库存批次
    if (quantity === batch.quantity) {
      await db.query('DELETE FROM inventory_batches WHERE id = ?', [batch_id]);
    } else {
      await db.query('UPDATE inventory_batches SET quantity = quantity - ? WHERE id = ?', [quantity, batch_id]);
    }
    broadcastRefresh();
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '出库失败' });
  }
});

// 出库报表（合并出库记录）
app.get('/api/outbound/report', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT device_type, brand, model, purchase_price, contract_no,
             SUM(quantity) AS total_quantity,
             SUM(quantity * outbound_price) AS total_out_amount,
             SUM(profit) AS total_profit
      FROM outbound_records
      GROUP BY device_type, brand, model, purchase_price, contract_no
      ORDER BY created_at DESC
    `);
    const totalProfit = rows.reduce((s, r) => s + Number(r.total_profit || 0), 0);
    res.json({ rows, totalProfit });
  } catch (err) {
    res.status(500).json({ error: '获取出库报表失败' });
  }
});

// 搜索库存（按字段匹配）
app.get('/api/search', async (req, res) => {
  try {
    const { device_type, brand, model, contract_no } = req.query;
    const where = [];
    const params = [];
    if (device_type) { where.push('device_type = ?'); params.push(device_type); }
    if (brand) { where.push('brand = ?'); params.push(brand); }
    if (model) { where.push('model = ?'); params.push(model); }
    if (contract_no) { where.push('contract_no = ?'); params.push(contract_no); }
    const whereSQL = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const [rows] = await db.query(`
      SELECT device_type, brand, model, purchase_price, contract_no,
             SUM(quantity) AS total_quantity,
             SUM(quantity * purchase_price) AS total_amount
      FROM inventory_batches
      ${whereSQL}
      GROUP BY device_type, brand, model, purchase_price, contract_no
      ORDER BY device_type, brand, model
    `, params);
    const totalAmount = rows.reduce((s, r) => s + Number(r.total_amount || 0), 0);
    res.json({ rows, totalAmount });
  } catch (err) {
    res.status(500).json({ error: '搜索失败' });
  }
});

// 获取单个批次信息（用于显示详情）
app.get('/api/batch/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const [[row]] = await db.query('SELECT * FROM inventory_batches WHERE id = ?', [id]);
    res.json(row || null);
  } catch (err) {
    res.status(500).json({ error: '获取批次失败' });
  }
});

// 默认路由：返回前端页面
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

server.listen(PORT, () => {
  console.log(`Server started at http://localhost:${PORT}`);
});

// socket
io.on('connection', (socket) => {
  console.log('client connected');
  socket.on('disconnect', () => {
    console.log('client disconnected');
  });
});