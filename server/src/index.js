import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pg from 'pg';
import dotenv from 'dotenv';
import { registerTransactionRoutes } from './transactions.js';
import { registerCashRoutes } from './cash.js';
import { registerAuthRoutes } from './auth.js';
import { registerAccountingRoutes } from './accounting.js';
dotenv.config();
const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL || 'postgres://ipos:ipos_local_change_me@localhost:5432/iposdb';
const pool = new Pool({ connectionString: databaseUrl, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 });
const app = express();
const asyncRoute = fn => (req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
app.use(helmet());
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map(x => x.trim()).filter(Boolean);
app.use(cors({ origin(origin, callback) { if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return callback(null, true); return callback(new Error('Origin tidak diizinkan oleh CORS')); } }));
app.use(express.json({limit:'1mb'}));
const { requireAuth } = registerAuthRoutes(app, pool, asyncRoute);
const tables = {products:{fields:['sku','barcode','name','category_id','unit_id','purchase_price','selling_price','min_stock','active'],search:['sku','barcode','name']},categories:{fields:['name'],search:['name']},units:{fields:['name','abbreviation'],search:['name','abbreviation']},warehouses:{fields:['name'],search:['name']},suppliers:{fields:['name','phone','address'],search:['name','phone']},customers:{fields:['name','phone','address'],search:['name','phone']},cash_entries:{fields:['entry_type','category','description','amount'],search:['category','description']}};
app.get('/api/health', asyncRoute(async(req,res)=>{await pool.query('SELECT 1');res.json({ok:true,database:'connected'});}));

// KATALOG PRODUK PUBLIK UNTUK HALAMAN PEMBELI
app.get('/api/store/products', asyncRoute(async (req, res) => {
  const result = await pool.query(`
    SELECT
      p.id,
      p.sku,
      p.name,
      p.selling_price,
      c.name AS category,
      u.name AS unit,
      COALESCE(SUM(sb.qty), 0)::numeric AS stock
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN units u ON u.id = p.unit_id
    LEFT JOIN stock_balances sb ON sb.product_id = p.id
    WHERE p.active = TRUE
    GROUP BY p.id, c.name, u.name
    ORDER BY p.name ASC
  `);

  res.json(result.rows);
}));

app.use('/api', requireAuth);

// Pembatasan hak akses Admin dan Kasir
app.use('/api', (req, res, next) => {
  if (req.user.role === 'admin') {
    return next();
  }

  const method = req.method;
  const path = req.path;

  const cashierAllowed =
    (method === 'GET' && (
      path === '/bootstrap' ||
      path === '/sales' ||
      /^\/ledger\/sales\/\d+$/.test(path) ||
      path === '/stock' ||
      path === '/ledger/stock' ||
      /^\/(products|categories|units|warehouses|suppliers|customers)$/.test(path)
    )) ||
    (method === 'POST' && path === '/sales');

  if (!cashierAllowed) {
    return res.status(403).json({
      error: 'Akses ditolak. Fitur ini hanya tersedia untuk Admin.'
    });
  }

  next();
});

registerAccountingRoutes(app, pool, asyncRoute);
registerTransactionRoutes(app, pool, asyncRoute);
registerCashRoutes(app, pool, asyncRoute);

app.get('/api/bootstrap', asyncRoute(async(req,res)=>{const q=await pool.query(`SELECT (SELECT count(*) FROM products)::int products,(SELECT count(*) FROM customers)::int customers,(SELECT count(*) FROM suppliers)::int suppliers,(SELECT count(*) FROM sales)::int sales,(SELECT COALESCE(sum(total),0) FROM sales WHERE created_at::date=CURRENT_DATE) today_sales,(SELECT COALESCE(sum(qty),0) FROM stock_balances) total_stock`);res.json(q.rows[0]);}));
app.get('/api/:table', asyncRoute(async(req,res,next)=>{const t=tables[req.params.table]; if(!t)return next(); const term=(req.query.q||'').trim(); let sql=`SELECT * FROM ${req.params.table}`;let vals=[]; if(term){vals=[`%${term}%`];sql+=` WHERE `+t.search.map(f=>`CAST(${f} AS TEXT) ILIKE $1`).join(' OR ');} sql+=' ORDER BY id DESC LIMIT 500'; const r=await pool.query(sql,vals);res.json(r.rows);}));
app.post('/api/:table', asyncRoute(async(req,res,next)=>{const name=req.params.table,t=tables[name];if(!t)return next();const keys=t.fields.filter(k=>req.body[k]!==undefined);if(!keys.length)return res.status(400).json({error:'Tidak ada data'});const vals=keys.map(k=>req.body[k]);const sql=`INSERT INTO ${name} (${keys.join(',')}) VALUES (${keys.map((_,i)=>`$${i+1}`).join(',')}) RETURNING *`;const r=await pool.query(sql,vals);res.status(201).json(r.rows[0]);}));
app.put('/api/:table/:id', asyncRoute(async(req,res)=>{const name=req.params.table,t=tables[name];if(!t)return res.status(404).json({error:'Modul tidak ditemukan'});const keys=t.fields.filter(k=>req.body[k]!==undefined);if(!keys.length)return res.status(400).json({error:'Tidak ada perubahan'});const vals=keys.map(k=>req.body[k]);vals.push(req.params.id);const r=await pool.query(`UPDATE ${name} SET ${keys.map((k,i)=>`${k}=$${i+1}`).join(',')} WHERE id=$${vals.length} RETURNING *`,vals);if(!r.rowCount)return res.status(404).json({error:'Data tidak ditemukan'});res.json(r.rows[0]);}));
app.delete('/api/:table/:id', asyncRoute(async(req,res)=>{const name=req.params.table;if(!tables[name])return res.status(404).json({error:'Modul tidak ditemukan'});const r=await pool.query(`DELETE FROM ${name} WHERE id=$1 RETURNING id`,[req.params.id]);if(!r.rowCount)return res.status(404).json({error:'Data tidak ditemukan'});res.json({ok:true});}));
app.get('/api/stock',asyncRoute(async(req,res)=>{const r=await pool.query(`SELECT p.id,p.sku,p.barcode,p.name,p.selling_price,p.min_stock,COALESCE(sum(sb.qty),0) qty,w.name warehouse FROM products p CROSS JOIN warehouses w LEFT JOIN stock_balances sb ON sb.product_id=p.id AND sb.warehouse_id=w.id GROUP BY p.id,w.id ORDER BY p.name`);res.json(r.rows);}));
app.get('/api/purchases',asyncRoute(async(req,res)=>{const r=await pool.query('SELECT p.*,s.name supplier,w.name warehouse FROM purchases p LEFT JOIN suppliers s ON s.id=p.supplier_id JOIN warehouses w ON w.id=p.warehouse_id ORDER BY p.id DESC LIMIT 300');res.json(r.rows);}));
app.post('/api/purchases',asyncRoute(async(req,res)=>{const {supplier_id,warehouse_id,items=[]}=req.body;if(!warehouse_id||!items.length)return res.status(400).json({error:'Gudang dan barang wajib diisi'});const c=await pool.connect();try{await c.query('BEGIN');let subtotal=0;const lines=[];for(const it of items){const p=(await c.query('SELECT * FROM products WHERE id=$1 FOR UPDATE',[it.product_id])).rows[0];if(!p)throw Error('Produk tidak ditemukan');const qty=Number(it.qty),cost=Number(it.cost??p.purchase_price);if(!(qty>0&&cost>=0))throw Error('Jumlah atau harga beli tidak valid');subtotal+=qty*cost;lines.push({p,qty,cost});}const invoice='PB-'+Date.now();const pur=(await c.query('INSERT INTO purchases(invoice_no,supplier_id,warehouse_id,subtotal,total) VALUES($1,$2,$3,$4,$4) RETURNING *',[invoice,supplier_id||null,warehouse_id,subtotal])).rows[0];for(const x of lines){await c.query('INSERT INTO purchase_items(purchase_id,product_id,qty,cost,line_total) VALUES($1,$2,$3,$4,$5)',[pur.id,x.p.id,x.qty,x.cost,x.qty*x.cost]);await c.query('INSERT INTO stock_balances(product_id,warehouse_id,qty) VALUES($1,$2,$3) ON CONFLICT(product_id,warehouse_id) DO UPDATE SET qty=stock_balances.qty+EXCLUDED.qty',[x.p.id,warehouse_id,x.qty]);await c.query('INSERT INTO stock_movements(product_id,warehouse_id,movement_type,reference_no,qty,note) VALUES($1,$2,$3,$4,$5,$6)',[x.p.id,warehouse_id,'Pembelian',invoice,x.qty,'Penerimaan barang']);}await c.query('COMMIT');res.status(201).json(pur);}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}));
app.get('/api/reports/summary',asyncRoute(async(req,res)=>{const [sales,purchases,low,flow]=await Promise.all([pool.query(`SELECT count(*)::int count,COALESCE(sum(total),0) total FROM sales WHERE created_at::date BETWEEN COALESCE($1::date,CURRENT_DATE-30) AND COALESCE($2::date,CURRENT_DATE)`,[req.query.from||null,req.query.to||null]),pool.query(`SELECT count(*)::int count,COALESCE(sum(total),0) total FROM purchases WHERE created_at::date BETWEEN COALESCE($1::date,CURRENT_DATE-30) AND COALESCE($2::date,CURRENT_DATE)`,[req.query.from||null,req.query.to||null]),pool.query(`SELECT p.sku,p.name,COALESCE(sum(sb.qty),0) qty,p.min_stock FROM products p LEFT JOIN stock_balances sb ON sb.product_id=p.id GROUP BY p.id HAVING COALESCE(sum(sb.qty),0)<=p.min_stock ORDER BY p.name`),pool.query(`SELECT created_at::date AS "day",COALESCE(sum(total),0) total FROM sales WHERE created_at>=CURRENT_DATE-6 GROUP BY 1 ORDER BY 1`)]);res.json({sales:sales.rows[0],purchases:purchases.rows[0],low_stock:low.rows,sales_by_day:flow.rows});}));
app.get('/api/ledger/stock',asyncRoute(async(req,res)=>{const r=await pool.query(`SELECT m.*,p.name product,w.name warehouse FROM stock_movements m JOIN products p ON p.id=m.product_id JOIN warehouses w ON w.id=m.warehouse_id ORDER BY m.id DESC LIMIT 500`);res.json(r.rows);}))
app.use((err,req,res,next)=>{console.error(err);res.status(400).json({error:err.message||'Terjadi kesalahan server'});});
const port=process.env.PORT||4000;
app.listen(port, '0.0.0.0', ()=>console.log(`iPOS-style API listening on ${port}`));
