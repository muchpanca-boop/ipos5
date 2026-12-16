import React,{useEffect,useMemo,useState} from 'react';
import SetupAdmin from './SetupAdmin.jsx';
import Login from './Login.jsx';
import Accounting from './Accounting.jsx';
import CustomerStore from './CustomerStore.jsx';
import{createRoot}from'react-dom/client';
import{Home,Package,ShoppingCart,ShoppingBag,Wrench,Boxes,Calculator,ChartNoAxesCombined,Settings,Users,Truck,Barcode,Plus,Search,RefreshCw,Printer,Trash2,Save,Database,Wallet,FileText,ChevronDown,Menu,CheckCircle2,AlertTriangle,ClipboardList}from'lucide-react';import './style.css';
const API_BASE=(import.meta.env.VITE_API_URL||'').replace(/\/$/,'');
const api=async(path,opts={})=>{
  const token=sessionStorage.getItem('ipos_token');
  const r=await fetch(API_BASE+'/api'+path,{
    ...opts,
    headers:{
      'Content-Type':'application/json',
      ...(token?{Authorization:`Bearer ${token}`}:{ }),
      ...(opts.headers||{})
    }
  });
  const d=await r.json();
  if(!r.ok)throw Error(d.error||'Permintaan gagal');
  return d;
};
const money=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(n||0));
const nav=[['Utama',Home],['Master Data',Package],['Pembelian',ShoppingBag],['Penjualan',ShoppingCart],['Pesanan Online',ClipboardList],['Perakitan',Wrench],['Persediaan',Boxes],['Akuntansi',Calculator],['Laporan',ChartNoAxesCombined],['Pengaturan',Settings]];
const configs={products:{label:'Data Item',cols:[['sku','Kode Item'],['barcode','Barcode'],['name','Nama Item'],['purchase_price','Harga Beli'],['selling_price','Harga Jual'],['min_stock','Min. Stok']],fields:[['sku','Kode Item'],['barcode','Barcode'],['name','Nama Item'],['purchase_price','Harga Beli','number'],['selling_price','Harga Jual','number'],['min_stock','Stok Minimum','number']]},categories:{label:'Kategori',cols:[['name','Nama Kategori']],fields:[['name','Nama Kategori']]},units:{label:'Satuan',cols:[['name','Nama Satuan'],['abbreviation','Singkatan']],fields:[['name','Nama Satuan'],['abbreviation','Singkatan']]},suppliers:{label:'Supplier',cols:[['name','Nama Supplier'],['phone','Telepon'],['address','Alamat']],fields:[['name','Nama Supplier'],['phone','Telepon'],['address','Alamat']]},customers:{label:'Pelanggan',cols:[['name','Nama Pelanggan'],['phone','Telepon'],['address','Alamat']],fields:[['name','Nama Pelanggan'],['phone','Telepon'],['address','Alamat']]},warehouses:{label:'Dept/Gudang',cols:[['name','Nama Gudang']],fields:[['name','Nama Gudang']]},cash_entries:{label:'Kas & Bank',cols:[['entry_type','Jenis'],['category','Kategori'],['description','Keterangan'],['amount','Jumlah']],fields:[['entry_type','Jenis (Masuk/Keluar)'],['category','Kategori'],['description','Keterangan'],['amount','Jumlah','number']]}};

function StoreProfile({api,tell}){
  const [form,setForm]=useState({
    store_name:'',
    address:'',
    phone:'',
    email:''
  });
  const [loading,setLoading]=useState(false);

  useEffect(()=>{
    api('/store-profile')
      .then(data=>setForm({
        store_name:data.store_name||'',
        address:data.address||'',
        phone:data.phone||'',
        email:data.email||''
      }))
      .catch(e=>tell(e.message));
  },[]);

  const save=async()=>{
    try{
      setLoading(true);
      await api('/store-profile',{
        method:'PUT',
        body:JSON.stringify(form)
      });
      tell('Profil toko berhasil disimpan');
    }catch(e){
      tell(e.message);
    }finally{
      setLoading(false);
    }
  };

  return (
    <div className="page">
      <PageHead
        title="Profil Toko"
        subtitle="Atur informasi identitas toko"
      />
      <div className="panel" style={{padding:20,maxWidth:700}}>
        <h3>Informasi Toko</h3>

        <label>Nama Toko</label>
        <input
          value={form.store_name}
          onChange={e=>setForm({...form,store_name:e.target.value})}
          placeholder="Masukkan nama toko"
        />

        <label>Alamat Toko</label>
        <textarea
          value={form.address}
          onChange={e=>setForm({...form,address:e.target.value})}
          placeholder="Masukkan alamat toko"
        />

        <label>Nomor Telepon</label>
        <input
          value={form.phone}
          onChange={e=>setForm({...form,phone:e.target.value})}
          placeholder="Masukkan nomor telepon"
        />

        <label>Email Toko</label>
        <input
          value={form.email}
          onChange={e=>setForm({...form,email:e.target.value})}
          placeholder="Masukkan email toko"
        />

        <button className="primary" onClick={save} disabled={loading}>
          {loading?'Menyimpan...':'Simpan Profil Toko'}
        </button>
      </div>
    </div>
  );
}

function App(){
const [currentUser,setCurrentUser]=useState(null);
const [authChecked,setAuthChecked]=useState(false);

const handleLogin=(data)=>{
  sessionStorage.setItem('ipos_token',data.token);
  setCurrentUser(data.user);
};

const handleLogout=async()=>{
  try{
    await api('/auth/logout',{method:'POST'});
  }catch(e){}
  sessionStorage.removeItem('ipos_token');
  setCurrentUser(null);
};
useEffect(()=>{
  const token=sessionStorage.getItem('ipos_token');

  if(!token){
    setAuthChecked(true);
    return;
  }

  api('/auth/me')
    .then(data=>setCurrentUser(data.user))
    .catch(()=>{
      sessionStorage.removeItem('ipos_token');
      setCurrentUser(null);
    })
    .finally(()=>setAuthChecked(true));
},[]);
const[section,setSection]=useState('Utama'),[sub,setSub]=useState(''),[data,setData]=useState([]),[products,setProducts]=useState([]),[warehouses,setWarehouses]=useState([]),[customers,setCustomers]=useState([]),[suppliers,setSuppliers]=useState([]),[summary,setSummary]=useState({}),[q,setQ]=useState(''),[modal,setModal]=useState(false),[form,setForm]=useState({}),[edit,setEdit]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[cart,setCart]=useState([]),[saleCustomer,setSaleCustomer]=useState(''),[warehouse,setWarehouse]=useState(''),[paid,setPaid]=useState(''),[discount,setDiscount]=useState(0),[tax,setTax]=useState(0),[barcode,setBarcode]=useState('');
  
const [users,setUsers]=useState([]);
const [userForm,setUserForm]=useState({username:'',password:''});
const [userBusy,setUserBusy]=useState(false);
const [saleHistory,setSaleHistory]=useState([]);
const [historySearch,setHistorySearch]=useState('');
const [selectedSale,setSelectedSale]=useState(null);
const [saleDetails,setSaleDetails]=useState([]);
const [historyLoading,setHistoryLoading]=useState(false);
const [onlineOrders,setOnlineOrders]=useState([]);
const [orderLoading,setOrderLoading]=useState(false);
const [selectedOrder,setSelectedOrder]=useState(null);
const [orderItems,setOrderItems]=useState([]);
const [selectedWarehouseId,setSelectedWarehouseId]=useState('');

const tell=s=>{setNotice(s);setTimeout(()=>setNotice(''),3500)};
  
const loadUsers=async()=>{
  try{
    const result=await api('/users');
    setUsers(result);
  }catch(e){
    tell(e.message);
  }
};

const createCashier=async()=>{
  if(!userForm.username||!userForm.password){
    return tell('Username dan password wajib diisi');
  }

  try{
    setUserBusy(true);
    await api('/users',{
      method:'POST',
      body:JSON.stringify(userForm)
    });
    setUserForm({username:'',password:''});
    await loadUsers();
    tell('Akun Kasir berhasil dibuat');
  }catch(e){
    tell(e.message);
  }finally{
    setUserBusy(false);
  }
};

const changeUserStatus=async(user)=>{
  try{
    await api('/users/'+user.id+'/status',{
      method:'PATCH',
      body:JSON.stringify({is_active:!user.is_active})
    });
    await loadUsers();
    tell('Status pengguna berhasil diperbarui');
  }catch(e){
    tell(e.message);
  }
};

const changeUserPassword=async(user)=>{
  const password=prompt('Masukkan password baru (minimal 10 karakter):');
  if(password===null)return;

  try{
    await api('/users/'+user.id+'/password',{
      method:'PATCH',
      body:JSON.stringify({password})
    });
    tell('Password berhasil diganti');
  }catch(e){
    tell(e.message);
  }
};
const loadSaleHistory = async () => {
  try {
    setHistoryLoading(true);
    const result = await api('/sales');
    setSaleHistory(Array.isArray(result) ? result : []);
  } catch (e) {
    tell(e.message);
  } finally {
    setHistoryLoading(false);
  }
};
const loadOnlineOrders = async () => {
  try {
    setOrderLoading(true);
    const result = await api('/store/orders');
    setOnlineOrders(Array.isArray(result) ? result : []);
  } catch (e) {
    tell(e.message);
  } finally {
    setOrderLoading(false);
  }
};

const openOrderDetail = async (order) => {
  try {
    const result = await api('/store/orders/' + order.id);
    setSelectedOrder(result.order);
    setOrderItems(result.items || []);
    setSelectedWarehouseId(
  result.order.warehouse_id
    ? String(result.order.warehouse_id)
    : ''
);
  } catch (e) {
    tell(e.message);
  }
};

const updateOrderStatus = async (order, status) => {
  try {
    await api('/store/orders/' + order.id + '/status', {
      method: 'PATCH',
      body: JSON.stringify({ order_status: status })
    });
    await loadOnlineOrders();
    setSelectedOrder(null);
    tell('Status pesanan berhasil diperbarui');
  } catch (e) {
    tell(e.message);
  }
};

const updateOrderPayment = async (order, paymentStatus) => {
  try {
    await api('/store/orders/' + order.id + '/payment', {
      method: 'PATCH',
      body: JSON.stringify({
        payment_status: paymentStatus
      })
    });

    await loadOnlineOrders();

    const result = await api('/store/orders/' + order.id);
    setSelectedOrder(result.order);
    setOrderItems(result.items || []);

    tell('Status pembayaran berhasil diperbarui');
  } catch (e) {
    tell(e.message);
  }
};

const completeOnlineOrder = async (order) => {
  try {
    if (!selectedWarehouseId) {
      tell('Pilih gudang terlebih dahulu');
      return;
    }

    if (order.payment_status !== 'Dibayar') {
      tell('Konfirmasi pembayaran terlebih dahulu');
      return;
    }

    const result = await api(
      '/store/orders/' + order.id + '/complete',
      {
        method: 'POST',
        body: JSON.stringify({
          warehouse_id: Number(selectedWarehouseId)
        })
      }
    );

    await loadOnlineOrders();
    setSelectedOrder(null);
    setOrderItems([]);

    tell('Pesanan berhasil menjadi transaksi penjualan: ' +
      result.sale.invoice_no);
  } catch (e) {
    tell(e.message);
  }
};

const openSaleDetail = async (sale) => {
  try {
    setSelectedSale(sale);
    setSaleDetails([]);
    const result = await api('/ledger/sales/' + sale.id);
    setSaleDetails(Array.isArray(result) ? result : []);
  } catch (e) {
    tell(e.message);
  }
};

const closeSaleDetail = () => {
  setSelectedSale(null);
  setSaleDetails([]);
};
const loadBasics=async()=>{try{const [p,w,c,s,b]=await Promise.all([api('/products'),api('/warehouses'),api('/customers'),api('/suppliers'),api('/bootstrap')]);setProducts(p);setWarehouses(w);setCustomers(c);setSuppliers(s);setSummary(b);if(!warehouse&&w[0])setWarehouse(String(w[0].id));}catch(e){tell(e.message)}};
useEffect(()=>{
  if(currentUser){
    loadBasics();
  }
},[currentUser]);
useEffect(() => {
  if (
    currentUser?.role === 'admin' &&
    section === 'Pesanan Online'
  ) {
    loadOnlineOrders();
  }
}, [currentUser, section]);
  useEffect(()=>{
  if(
    currentUser?.role==='admin' &&
    section==='Pengaturan' &&
    sub==='Pengguna'
  ){
    loadUsers();
  }
},[currentUser,section,sub]);
const key=useMemo(()=>({ 'Master Data':'products','Pembelian':'purchases','Penjualan':'sales','Persediaan':'stock','Akuntansi':'cash_entries','Laporan':'reports','Pengaturan':'settings'}[section]),[section]);
const load=async()=>{try{let d=[];if(section==='Master Data')d=await api('/'+(sub||'products')+'?q='+encodeURIComponent(q));else if(section==='Persediaan')d=await api(sub==='Kartu Stok'?'/ledger/stock':'/stock');else if(section==='Penjualan')d=await api('/sales');else if(section==='Pembelian')d=await api('/purchases');else if(section==='Akuntansi')d=await api('/cash_entries');else if(section==='Laporan')d=await api('/reports/summary');setData(d);}catch(e){tell(e.message)}};
useEffect(()=>{if(section!=='Utama'&&section!=='Perakitan'&&section!=='Pengaturan')load();},[section,sub]);
useEffect(() => {
  if (
    currentUser &&
    section === 'Penjualan' &&
    sub === 'Riwayat Transaksi'
  ) {
    loadSaleHistory();
  }
}, [currentUser, section, sub]);
const openForm=(row=null)=>{setEdit(row?.id||null);const cfg=configs[sub||'products'];let f={};cfg?.fields.forEach(([k])=>f[k]=row?.[k]??'');setForm(f);setModal(true)};
const save=async()=>{try{setBusy(true);const path='/'+(sub||'products');await api(path+(edit?'/'+edit:''),{method:edit?'PUT':'POST',body:JSON.stringify(form)});setModal(false);await load();await loadBasics();tell('Data berhasil disimpan');}catch(e){tell(e.message)}finally{setBusy(false)}};
const addCart=prod=>{const old=cart.find(x=>x.product_id===prod.id);setCart(old?cart.map(x=>x.product_id===prod.id?{...x,qty:Number(x.qty)+1}:x):[...cart,{product_id:prod.id,name:prod.name,qty:1,price:Number(prod.selling_price)}]);};
const cartTotal=cart.reduce((a,x)=>a+x.qty*x.price,0),grand=Math.max(0,cartTotal-Number(discount||0)+Number(tax||0));
const checkout=async()=>{try{setBusy(true);const r=await api('/sales',{method:'POST',body:JSON.stringify({customer_id:saleCustomer||null,warehouse_id:warehouse,discount:Number(discount),tax:Number(tax),paid:Number(paid||grand),items:cart.map(({product_id,qty,price})=>({product_id,qty,price}))})});tell('Transaksi '+r.invoice_no+' berhasil. Kembalian '+money(r.change_amount));setCart([]);setPaid('');setDiscount(0);await loadBasics();await load();}catch(e){tell(e.message)}finally{setBusy(false)}};
const purchase=async()=>{if(!cart.length)return tell('Tambahkan barang terlebih dahulu');try{setBusy(true);const r=await api('/purchases',{method:'POST',body:JSON.stringify({supplier_id:saleCustomer||null,warehouse_id:warehouse,items:cart.map(({product_id,qty,price})=>({product_id,qty,cost:price}))})});tell('Pembelian '+r.invoice_no+' berhasil');setCart([]);await loadBasics();await load();}catch(e){tell(e.message)}finally{setBusy(false)}};
const selectSection=s=>{setSection(s);setSub(s==='Master Data'?'products':s==='Akuntansi'?'cash_entries':'');setQ('');};
const title=section==='Master Data'?(configs[sub]?.label||'Master Data'):section;
if(window.location.pathname==='/setup-admin')return <SetupAdmin/>;
if(!authChecked)return <div style={{padding:40,textAlign:'center'}}>Memeriksa login...</div>;
if(!currentUser)return <Login onLogin={handleLogin}/>;

return <div className="app"><header className="top"><div className="brand"><span className="brandmark">i</span><b>iPOS</b><small> Web Professional</small></div><div className="topinfo">Menu Utama - iPOS Web Professional <span>|</span> User : {currentUser?.username || 'ADMIN'} <span>|</span> Database : PostgreSQL</div><div className="topright"><span className="online"><i/> Online</span><button className="iconbtn" onClick={loadBasics}><RefreshCw size={16}/></button><button className="iconbtn" onClick={handleLogout} title="Logout">Logout</button></div></header>
<nav className="tabs">{nav.map(([n,I])=><button key={n} className={section===n?'active':''} onClick={()=>selectSection(n)}><I size={16}/>{n}</button>)}</nav>
<div className="ribbon">{(section==='Master Data'?[['Item Baru',Package,()=>openForm()],['Datasheet',FileText,load],['Supplier',Truck,()=>{setSub('suppliers')}],['Pelanggan',Users,()=>setSub('customers')],['Kategori',Boxes,()=>setSub('categories')],['Satuan',Barcode,()=>setSub('units')],['Gudang',Database,()=>setSub('warehouses')]]:section==='Penjualan'?[['Transaksi Baru',ShoppingCart,()=>setCart([])],['Pelanggan',Users,()=>setSaleCustomer('')],['Cetak Struk',Printer,()=>window.print()]]:section==='Pembelian'?[['Pembelian Baru',ShoppingBag,()=>setCart([])],['Supplier',Truck,()=>setSection('Master Data')]]:section==='Persediaan'?[['Kartu Stok',FileText,load],['Refresh Stok',RefreshCw,load]]:section==='Laporan'?[['Refresh Laporan',RefreshCw,load],['Cetak',Printer,()=>window.print()]]:section==='Akuntansi'?[['Kas Masuk/Keluar',Wallet,()=>openForm()]]:[['Menu Utama',Home,()=>selectSection('Utama')],['Data Item',Package,()=>selectSection('Master Data')]]).map(([n,I,fn])=><button className="ribbonitem" key={n} onClick={fn}><I size={21}/><span>{n}</span></button>)}</div>
<div className="workspace"><aside className="leftnav"><div className="lefttitle">{section}</div>{(section==='Master Data'?Object.keys(configs).filter(k=>k!=='cash_entries'):section==='Penjualan'?['Kasir','Riwayat Transaksi']:section==='Pembelian'?['Penerimaan Barang','Riwayat Pembelian']:section==='Persediaan'?['Stok Barang','Kartu Stok']:section==='Akuntansi'?['Kas & Bank']:section==='Laporan'?['Ringkasan','Stok Minimum']:section==='Pengaturan'?['Profil Toko','Pengguna','Database']:['Dashboard','Aktivitas Terbaru']).map(k=><button key={k} className={(sub===k||sub===k.toLowerCase())?'sel':''} onClick={()=>{if(section==='Master Data')setSub(k);else if(section==='Penjualan')setSub(k);else if(section==='Persediaan')setSub(k);else setSub(section==='Akuntansi'?'cash_entries':k)}}>{configs[k]?.label||k}</button>)}</aside>
<main className="main">{section==='Utama'?<Dashboard summary={summary} products={products} onGo={selectSection}/>:section==='Pesanan Online' ? (
  <div className="page">
    <div className="pagehead">
      <div>
        <h2>Pesanan Online</h2>
        <p>Kelola pesanan yang dibuat melalui halaman pelanggan</p>
      </div>
      <button className="secondary" onClick={loadOnlineOrders}>
        <RefreshCw size={15}/> Refresh
      </button>
    </div>

    <div className="stats">
      <Stat
        icon={ClipboardList}
        label="Total Pesanan"
        value={onlineOrders.length}
      />
      <Stat
        icon={AlertTriangle}
        label="Menunggu Konfirmasi"
        value={onlineOrders.filter(o => o.order_status === 'Menunggu Konfirmasi').length}
      />
      <Stat
        icon={CheckCircle2}
        label="Pesanan Selesai"
        value={onlineOrders.filter(o => o.order_status === 'Selesai').length}
      />
    </div>

    <div className="panel" style={{padding:18}}>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>No.</th>
              <th>No. Pesanan</th>
              <th>Pelanggan</th>
              <th>WhatsApp</th>
              <th>Tanggal</th>
              <th>Pengiriman</th>
              <th>Total</th>
              <th>Pembayaran</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {onlineOrders.map((o,i) => (
              <tr key={o.id}>
                <td>{i+1}</td>
                <td><b>{o.order_no}</b></td>
                <td>{o.customer_name}</td>
                <td>{o.customer_phone}</td>
                <td>{o.created_at ? new Date(o.created_at).toLocaleString('id-ID') : '-'}</td>
                <td>{o.delivery_type}</td>
                <td><b>{money(o.total)}</b></td>
                <td>{o.payment_method}</td>
                <td>{o.order_status}</td>
                <td>
                  <button
                    className="secondary"
                    onClick={() => openOrderDetail(o)}
                  >
                    Detail
                  </button>
                </td>
              </tr>
            ))}

            {!orderLoading && onlineOrders.length === 0 && (
              <tr>
                <td colSpan="10" className="empty">
                  Belum ada pesanan pelanggan.
                </td>
              </tr>
            )}

            {orderLoading && (
              <tr>
                <td colSpan="10" className="empty">
                  Memuat pesanan...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  </div>
) :section==='Penjualan'&&sub==='Riwayat Transaksi'?<SaleHistory
  rows={saleHistory}
  loading={historyLoading}
  search={historySearch}
  setSearch={setHistorySearch}
  onRefresh={loadSaleHistory}
  onDetail={openSaleDetail}
  selectedSale={selectedSale}
  details={saleDetails}
  onClose={closeSaleDetail}
  money={money}
/>:section==='Penjualan'?<div className="page"><div className="pagehead"><div><h2>Transaksi Penjualan</h2><p>Kasir • scan barcode atau pilih barang</p></div><span className="status"><CheckCircle2 size={15}/> Siap transaksi</span></div><div className="posgrid"><div className="panel"><div className="panelhead"><b>Pilih Barang</b><div className="search"><Search size={15}/><input placeholder="Cari nama, kode, atau barcode" value={q} onChange={e=>setQ(e.target.value)}/></div></div><div className="productgrid">{products.filter(p=>(p.name+' '+p.sku+' '+(p.barcode||'')).toLowerCase().includes(q.toLowerCase())).map(p=><button className="producttile" key={p.id} onClick={()=>addCart(p)}><span className="tileicon"><Package/></span><b>{p.name}</b><small>{p.sku}</small><strong>{money(p.selling_price)}</strong></button>)}</div></div><div className="panel cartpanel"><div className="panelhead"><b>Keranjang</b><button className="textbtn" onClick={()=>setCart([])}>Kosongkan</button></div><div className="cartrows">{cart.map(x=><div className="cartrow" key={x.product_id}><div><b>{x.name}</b><small>{money(x.price)} / unit</small></div><input type="number" min="0.001" step="1" value={x.qty} onChange={e=>setCart(cart.map(y=>y.product_id===x.product_id?{...y,qty:Number(e.target.value)}:y))}/><b>{money(x.qty*x.price)}</b><button className="dangericon" onClick={()=>setCart(cart.filter(y=>y.product_id!==x.product_id))}><Trash2 size={15}/></button></div>)}{!cart.length&&<div className="empty">Keranjang masih kosong</div>}</div><div className="checkout"><label>Pelanggan<select value={saleCustomer} onChange={e=>setSaleCustomer(e.target.value)}><option value="">Pelanggan Umum</option>{customers.map(c=><option value={c.id}>{c.name}</option>)}</select></label><label>Gudang<select value={warehouse} onChange={e=>setWarehouse(e.target.value)}>{warehouses.map(w=><option value={w.id}>{w.name}</option>)}</select></label><div className="totalrow"><span>Subtotal</span><b>{money(cartTotal)}</b></div><label>Diskon (Rp)<input type="number" value={discount} onChange={e=>setDiscount(e.target.value)}/></label><label>Pajak (Rp)<input type="number" value={tax} onChange={e=>setTax(e.target.value)}/></label><div className="grand"><span>Total</span><b>{money(grand)}</b></div><label>Bayar (Rp)<input type="number" value={paid} placeholder={String(grand)} onChange={e=>setPaid(e.target.value)}/></label><button className="primary full" disabled={!cart.length||busy} onClick={checkout}><Wallet size={17}/> Proses Pembayaran</button></div></div></div></div>
:section==='Pembelian'&&sub==='Riwayat Pembelian'?(
  <div className="page">
    <PageHead
      title="Riwayat Pembelian"
      subtitle="Daftar transaksi pembelian barang dari supplier"
      onRefresh={load}
    />
    <div className="panel" style={{padding:18}}>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>No.</th>
              <th>Nomor Invoice</th>
              <th>Tanggal</th>
              <th>Supplier</th>
              <th>Gudang</th>
              <th>Total Pembelian</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p,i)=>(
              <tr key={p.id}>
                <td>{i+1}</td>
                <td><b>{p.invoice_no || '-'}</b></td>
                <td>{p.created_at ? new Date(p.created_at).toLocaleString('id-ID') : '-'}</td>
                <td>{p.supplier || '-'}</td>
                <td>{p.warehouse || '-'}</td>
                <td><b>{money(p.total)}</b></td>
              </tr>
            ))}
            {data.length===0&&(
              <tr>
                <td colSpan="6" className="empty">
                  Belum ada riwayat pembelian.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  </div>
):section==='Pembelian'?<div className="page"><div className="pagehead"><div><h2>Pembelian Barang</h2><p>Catat penerimaan barang dari supplier dan tambah stok</p></div></div><div className="posgrid"><div className="panel"><div className="panelhead"><b>Pilih Barang</b><div className="search"><Search size={15}/><input placeholder="Cari barang" value={q} onChange={e=>setQ(e.target.value)}/></div></div><div className="productgrid">{products.filter(p=>p.name.toLowerCase().includes(q.toLowerCase())).map(p=><button className="producttile" key={p.id} onClick={()=>setCart(cart.find(x=>x.product_id===p.id)?cart.map(x=>x.product_id===p.id?{...x,qty:x.qty+1}:x):[...cart,{product_id:p.id,name:p.name,qty:1,price:Number(p.purchase_price)}])}><span className="tileicon"><Package/></span><b>{p.name}</b><small>{p.sku}</small><strong>{money(p.purchase_price)}</strong></button>)}</div></div><div className="panel cartpanel"><div className="panelhead"><b>Detail Pembelian</b><button className="textbtn" onClick={()=>setCart([])}>Kosongkan</button></div><div className="cartrows">{cart.map(x=><div className="cartrow" key={x.product_id}><div><b>{x.name}</b><small>{money(x.price)}</small></div><input type="number" min="1" value={x.qty} onChange={e=>setCart(cart.map(y=>y.product_id===x.product_id?{...y,qty:Number(e.target.value)}:y))}/><b>{money(x.qty*x.price)}</b><button className="dangericon" onClick={()=>setCart(cart.filter(y=>y.product_id!==x.product_id))}><Trash2 size={15}/></button></div>)}</div><div className="checkout"><label>Supplier<select value={saleCustomer} onChange={e=>setSaleCustomer(e.target.value)}><option value="">Pilih supplier</option>{suppliers.map(s=><option value={s.id}>{s.name}</option>)}</select></label><label>Gudang<select value={warehouse} onChange={e=>setWarehouse(e.target.value)}>{warehouses.map(w=><option value={w.id}>{w.name}</option>)}</select></label><div className="grand"><span>Total Pembelian</span><b>{money(cart.reduce((a,x)=>a+x.qty*x.price,0))}</b></div><button className="primary full" disabled={!cart.length||busy} onClick={purchase}><Save size={17}/> Simpan Pembelian</button></div></div></div></div>
:section==='Persediaan'&&sub==='Kartu Stok'?(
  <div className="page">
    <PageHead
      title="Kartu Stok"
      subtitle="Riwayat barang masuk dan keluar"
      onRefresh={load}
    />
    <div className="panel" style={{padding:18}}>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>No.</th>
              <th>Tanggal</th>
              <th>Nama Barang</th>
              <th>Gudang</th>
              <th>Jenis Pergerakan</th>
              <th>No. Referensi</th>
              <th>Jumlah</th>
              <th>Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {data.map((m,i)=>(
              <tr key={m.id}>
                <td>{i+1}</td>
                <td>
                  {m.created_at
                    ? new Date(m.created_at).toLocaleString('id-ID')
                    : '-'}
                </td>
                <td><b>{m.product || '-'}</b></td>
                <td>{m.warehouse || '-'}</td>
                <td>{m.movement_type || '-'}</td>
                <td>{m.reference_no || '-'}</td>
                <td>{m.qty}</td>
                <td>{m.note || '-'}</td>
              </tr>
            ))}
            {data.length===0&&(
              <tr>
                <td colSpan="8" className="empty">
                  Belum ada riwayat pergerakan stok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  </div>
):section==='Persediaan'?(
  <div className="page">
    <PageHead
      title="Persediaan Barang"
      subtitle="Posisi stok per gudang"
      onRefresh={load}
    />
    <Table
      rows={data}
      cols={[
        ['sku','Kode'],
        ['name','Nama Barang'],
        ['warehouse','Gudang'],
        ['qty','Stok'],
        ['min_stock','Min. Stok'],
        ['selling_price','Harga Jual']
      ]}
    />
  </div>
):section==='Akuntansi'?
<Accounting api={api} money={money} tell={tell}/>:section==='Master Data'?<div className="page"><PageHead title={title} subtitle="Kelola data referensi toko" onRefresh={load} onAdd={()=>openForm()}/><div className="toolbar"><div className="search"><Search size={15}/><input placeholder="Cari data..." value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>e.key==='Enter'&&load()}/></div><button className="secondary" onClick={load}><RefreshCw size={15}/> Cari</button><button className="primary" onClick={()=>openForm()}><Plus size={16}/> Tambah Data</button></div><Table rows={data} cols={configs[sub||'products']?.cols||configs.cash_entries.cols} onEdit={openForm} onDelete={async r=>{if(confirm('Hapus data ini?')){try{await api('/'+(sub||'products')+'/'+r.id,{method:'DELETE'});load();tell('Data dihapus')}catch(e){tell(e.message)}}}}/></div>:section==='Laporan'?<Reports data={data}/>:section==='Perakitan'?<div className="page"><div className="pagehead"><div><h2>Perakitan</h2><p>Modul perakitan produk disiapkan untuk tahap berikutnya.</p></div></div><div className="noticebox">Struktur modul tersedia. Alur BOM, pemakaian bahan baku, dan hasil produksi belum diaktifkan pada rilis awal.</div></div>:section==='Pengaturan' && sub==='Pengguna' ? (
  <div className="page">
    <div className="pagehead">
      <div>
        <h2>Manajemen Pengguna</h2>
        <p>Kelola akun Admin dan Kasir</p>
      </div>
      <button className="secondary" onClick={loadUsers}>
        <RefreshCw size={16}/> Refresh
      </button>
    </div>

    <div className="panel" style={{padding:20,marginBottom:20}}>
      <h3>Tambah Akun Kasir</h3>
      <form
        onSubmit={e=>{e.preventDefault();createCashier();}}
        style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:15}}
      >
        <input
          placeholder="Username Kasir"
          value={userForm.username}
          onChange={e=>setUserForm({...userForm,username:e.target.value})}
          required
        />
        <input
          type="password"
          placeholder="Password minimal 10 karakter"
          minLength={10}
          value={userForm.password}
          onChange={e=>setUserForm({...userForm,password:e.target.value})}
          required
        />
        <button className="primary" type="submit" disabled={userBusy}>
          <Plus size={16}/> {userBusy?'Menyimpan...':'Tambah Kasir'}
        </button>
      </form>
    </div>

    <div className="panel" style={{padding:20}}>
      <h3>Daftar Pengguna</h3>
      <div className="tablewrap" style={{marginTop:15}}>
        <table>
          <thead>
            <tr>
              <th>No.</th>
              <th>Username</th>
              <th>Hak Akses</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u,i)=>(
              <tr key={u.id}>
                <td>{i+1}</td>
                <td>{u.username}</td>
                <td>{u.role==='admin'?'Admin':'Kasir'}</td>
                <td>{u.is_active?'Aktif':'Nonaktif'}</td>
                <td>
                  {u.role==='cashier' ? (
                    <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
                      <button
                        className="secondary"
                        onClick={()=>changeUserStatus(u)}
                      >
                        {u.is_active?'Nonaktifkan':'Aktifkan'}
                      </button>
                      <button
                        className="secondary"
                        onClick={()=>changeUserPassword(u)}
                      >
                        Ganti Password
                      </button>
                    </div>
                  ) : (
                    <span>Administrator</span>
                  )}
                </td>
              </tr>
            ))}
            {users.length===0 && (
              <tr>
                <td colSpan="5" style={{textAlign:'center'}}>
                  Belum ada data pengguna.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  </div>
) : (

{section==='Pengaturan'&&sub==='Profil Toko'?(
  <StoreProfile api={api} tell={tell}/>
):section==='Pengaturan'?(
  <div className="page">
    <div className="pagehead">
      <div>
        <h2>Pengaturan</h2>
        <p>Konfigurasi aplikasi dan koneksi database</p>
      </div>
    </div>
    <div className="panel settings">
      <div>
        <Database/>
        <b>PostgreSQL</b>
        <span>Database aktif dan terhubung melalui API.</span>
      </div>
      <div>
        <CheckCircle2/>
        <b>API Status</b>
        <span>Terhubung ke layanan POS.</span>
      </div>
      <div>
        <Settings/>
        <b>Profil Toko</b>
        <span>Atur identitas dan informasi toko melalui menu Profil Toko.</span>
      </div>
    </div>
  </div>
):null}
</main></div>
{notice&&<div className="toast">{notice}</div>}
</>
</>
</>

  
{selectedOrder && (
  <div className="overlay">
    <div className="modal" style={{width:'min(900px,95vw)'}}>
      <div className="modalhead">
        <h3>Detail Pesanan {selectedOrder.order_no}</h3>
        <button onClick={() => setSelectedOrder(null)}>×</button>
      </div>

      <div style={{
        display:'grid',
        gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))',
        gap:16,
        marginBottom:20
      }}>
        <div>
          <small>Nama Pelanggan</small>
          <b style={{display:'block'}}>{selectedOrder.customer_name}</b>
        </div>
        <div>
          <small>Nomor WhatsApp</small>
          <b style={{display:'block'}}>{selectedOrder.customer_phone}</b>
        </div>
        <div>
          <small>Tanggal Pesanan</small>
          <b style={{display:'block'}}>
            {new Date(selectedOrder.created_at).toLocaleString('id-ID')}
          </b>
        </div>
        <div>
          <small>Jenis Pengiriman</small>
          <b style={{display:'block'}}>{selectedOrder.delivery_type}</b>
        </div>
        <div>
          <small>Metode Pembayaran</small>
          <b style={{display:'block'}}>{selectedOrder.payment_method}</b>
        </div>
        <div>
          <small>Status Pembayaran</small>
          <b style={{display:'block'}}>{selectedOrder.payment_status}</b>
        </div>
      </div>

      {selectedOrder.delivery_type === 'Diantar' && (
        <div style={{
          padding:14,
          background:'#f5f5f5',
          borderRadius:10,
          marginBottom:18
        }}>
          <b>Alamat Pengiriman</b>
          <p>{selectedOrder.customer_address || '-'}</p>
        </div>
      )}

      <h3>Barang yang Dipesan</h3>

      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>No.</th>
              <th>Nama Barang</th>
              <th>Jumlah</th>
              <th>Harga</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {orderItems.map((item,i) => (
              <tr key={item.id}>
                <td>{i+1}</td>
                <td>{item.product_name}</td>
                <td>{item.qty}</td>
                <td>{money(item.price)}</td>
                <td>{money(item.line_total)}</td>
              </tr>
            ))}
            {orderItems.length === 0 && (
              <tr>
                <td colSpan="5" className="empty">
                  Tidak ada detail barang.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{
        maxWidth:350,
        marginLeft:'auto',
        marginTop:20
      }}>
        <div className="totalrow">
          <span>Subtotal</span>
          <b>{money(selectedOrder.subtotal)}</b>
        </div>
        <div className="grand">
          <span>Total Pembayaran</span>
          <b>{money(selectedOrder.total)}</b>
        </div>
      </div>

<div style={{
  marginTop: 20,
  padding: 16,
  background: '#f8f7ff',
  borderRadius: 12
}}>
  <h3>Proses Pesanan Online</h3>

  <p>
    Status pembayaran: <strong>
      {selectedOrder.payment_status}
    </strong>
  </p>

  {!selectedOrder.sale_id &&
   selectedOrder.order_status !== 'Ditolak' && (
    <>
      {selectedOrder.payment_status !== 'Dibayar' && (
        <button
          onClick={() =>
            updateOrderPayment(selectedOrder, 'Dibayar')
          }
          style={{
            padding: '10px 16px',
            border: 0,
            borderRadius: 8,
            background: '#16a34a',
            color: 'white',
            cursor: 'pointer',
            marginBottom: 14
          }}
        >
          Konfirmasi Pembayaran Diterima
        </button>
      )}

      <div style={{ marginTop: 10 }}>
        <label>Pilih Gudang untuk Penjualan</label>
        <select
          value={selectedWarehouseId}
          onChange={e => setSelectedWarehouseId(e.target.value)}
          style={{
            display: 'block',
            width: '100%',
            padding: 10,
            marginTop: 8,
            borderRadius: 8
          }}
        >
          <option value="">-- Pilih Gudang --</option>
          {warehouses.map(w => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>

      <button
        onClick={() => completeOnlineOrder(selectedOrder)}
        disabled={selectedOrder.payment_status !== 'Dibayar'}
        style={{
          width: '100%',
          padding: 12,
          marginTop: 14,
          border: 0,
          borderRadius: 8,
          background: selectedOrder.payment_status === 'Dibayar'
            ? '#6d5dfc'
            : '#aaa',
          color: 'white',
          cursor: 'pointer'
        }}
      >
        Selesaikan Pesanan & Buat Penjualan
      </button>
    </>
  )}

  {selectedOrder.sale_id && (
    <p style={{ color: '#16834f', fontWeight: 600 }}>
      Pesanan sudah menjadi transaksi penjualan.
      ID Penjualan: {selectedOrder.sale_id}
    </p>
  )}
</div>

      <div style={{marginTop:22}}>
        <label>
          <b>Ubah Status Pesanan</b>
          <select
            value={selectedOrder.order_status}
            onChange={e => updateOrderStatus(selectedOrder,e.target.value)}
            style={{width:'100%',marginTop:8}}
          >
            <option value="Menunggu Konfirmasi">Menunggu Konfirmasi</option>
            <option value="Diproses">Diproses</option>
            <option value="Siap Diambil">Siap Diambil</option>
            <option value="Dalam Pengiriman">Dalam Pengiriman</option>
            <option value="Ditolak">Ditolak</option>
          </select>
        </label>
      </div>

      <div className="modalactions">
        <button
          className="secondary"
          onClick={() => setSelectedOrder(null)}
        >
          Tutup
        </button>
      </div>
    </div>
  </div>
)}
{modal&&<div className="overlay"><div className="modal"><div className="modalhead"><h3>{edit?'Ubah':'Tambah'} {configs[sub||'products']?.label}</h3><button onClick={()=>setModal(false)}>×</button></div><div className="formgrid">{configs[sub||'products']?.fields.map(([k,l,t])=><label>{l}<input type={t||'text'} value={form[k]??''} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}</div><div className="modalactions"><button className="secondary" onClick={()=>setModal(false)}>Batal</button><button className="primary" disabled={busy} onClick={save}><Save size={15}/> Simpan</button></div></div></div>}</div>}

function SaleHistory({
  rows,
  loading,
  search,
  setSearch,
  onRefresh,
  onDetail,
  selectedSale,
  details,
  onClose,
  money
}) {
  const filtered = rows.filter(s =>
    [
      s.invoice_no,
      s.customer,
      s.payment_method,
      s.warehouse
    ].join(' ').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="page">
      <div className="pagehead">
        <div>
          <h2>Riwayat Transaksi Penjualan</h2>
          <p>Daftar seluruh transaksi penjualan yang tersimpan</p>
        </div>
        <button className="secondary" onClick={onRefresh}>
          <RefreshCw size={15}/> Refresh
        </button>
      </div>

      <div className="stats">
        <Stat
          icon={ShoppingCart}
          label="Jumlah Transaksi"
          value={rows.length}
        />
        <Stat
          icon={Wallet}
          label="Total Penjualan"
          value={money(rows.reduce((a,s) => a + Number(s.total || 0), 0))}
        />
      </div>

      <div className="panel" style={{padding:18}}>
        <div className="toolbar">
          <div className="search">
            <Search size={15}/>
            <input
              placeholder="Cari invoice, pelanggan, atau metode pembayaran..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <button className="secondary" onClick={onRefresh}>
            <RefreshCw size={15}/> Muat Ulang
          </button>
        </div>

        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>No.</th>
                <th>Nomor Invoice</th>
                <th>Tanggal</th>
                <th>Pelanggan</th>
                <th>Gudang</th>
                <th>Metode Bayar</th>
                <th>Total</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s,i) => (
                <tr key={s.id}>
                  <td>{i+1}</td>
                  <td><b>{s.invoice_no}</b></td>
                  <td>
                    {s.created_at
                      ? new Date(s.created_at).toLocaleString('id-ID')
                      : '-'}
                  </td>
                  <td>{s.customer || 'Pelanggan Umum'}</td>
                  <td>{s.warehouse || '-'}</td>
                  <td>{s.payment_method || 'Tunai'}</td>
                  <td><b>{money(s.total)}</b></td>
                  <td>
                    <button
                      className="secondary"
                      onClick={() => onDetail(s)}
                    >
                      Detail
                    </button>
                  </td>
                </tr>
              ))}

              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan="8" className="empty">
                    Tidak ada transaksi yang ditemukan.
                  </td>
                </tr>
              )}

              {loading && (
                <tr>
                  <td colSpan="8" className="empty">
                    Memuat riwayat transaksi...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p style={{color:'#777',fontSize:12}}>
          Menampilkan maksimal 300 transaksi terbaru.
        </p>
      </div>

      {selectedSale && (
        <div className="overlay">
          <div className="modal" style={{width:'min(850px,95vw)'}}>
            <div className="modalhead">
              <h3>Detail Transaksi {selectedSale.invoice_no}</h3>
              <button onClick={onClose}>×</button>
            </div>

            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12,marginBottom:18}}>
              <div>
                <small>Pelanggan</small>
                <b style={{display:'block'}}>
                  {selectedSale.customer || 'Pelanggan Umum'}
                </b>
              </div>
              <div>
                <small>Tanggal</small>
                <b style={{display:'block'}}>
                  {selectedSale.created_at
                    ? new Date(selectedSale.created_at).toLocaleString('id-ID')
                    : '-'}
                </b>
              </div>
              <div>
                <small>Gudang</small>
                <b style={{display:'block'}}>
                  {selectedSale.warehouse || '-'}
                </b>
              </div>
              <div>
                <small>Metode Pembayaran</small>
                <b style={{display:'block'}}>
                  {selectedSale.payment_method || 'Tunai'}
                </b>
              </div>
            </div>

            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Nama Barang</th>
                    <th>Jumlah</th>
                    <th>Harga</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {details.map((item,i) => (
                    <tr key={item.id || i}>
                      <td>{item.sku_name || '-'}</td>
                      <td>{item.qty}</td>
                      <td>{money(item.price)}</td>
                      <td>{money(item.line_total)}</td>
                    </tr>
                  ))}
                  {!details.length && (
                    <tr>
                      <td colSpan="4" className="empty">
                        Belum ada detail barang.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div style={{maxWidth:350,marginLeft:'auto',marginTop:18}}>
              <div className="totalrow">
                <span>Subtotal</span>
                <b>{money(selectedSale.subtotal)}</b>
              </div>
              <div className="totalrow">
                <span>Diskon</span>
                <b>{money(selectedSale.discount)}</b>
              </div>
              <div className="totalrow">
                <span>Pajak</span>
                <b>{money(selectedSale.tax)}</b>
              </div>
              <div className="grand">
                <span>Total</span>
                <b>{money(selectedSale.total)}</b>
              </div>
              <div className="totalrow">
                <span>Dibayar</span>
                <b>{money(selectedSale.paid)}</b>
              </div>
              <div className="totalrow">
                <span>Kembalian</span>
                <b>{money(selectedSale.change_amount)}</b>
              </div>
            </div>

            <div className="modalactions">
              <button className="secondary" onClick={onClose}>
                Tutup
              </button>
              <button className="primary" onClick={() => window.print()}>
                <Printer size={15}/> Cetak
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
function Dashboard({summary,products,onGo}){return <div className="dashboard"><div className="hero"><div><div className="eyebrow">INSPIRASIBIZ • BUSINESS MANAGEMENT</div><h1>PROGRAM TOKO</h1><p>Edisi Profesional — Web Edition</p></div><div className="heroart"><div className="monitor">▰</div><strong>5</strong></div><div className="ribbonshape"/></div><div className="dashhead"><div><h2>Ringkasan Toko</h2><p>Ikhtisar operasional bisnis Anda</p></div><span className="date">{new Date().toLocaleDateString('id-ID',{day:'2-digit',month:'long',year:'numeric'})}</span></div><div className="stats"><Stat icon={ShoppingCart} label="Penjualan Hari Ini" value={money(summary.today_sales)}/><Stat icon={Package} label="Jumlah Item" value={summary.products??products.length}/><Stat icon={Users} label="Pelanggan" value={summary.customers??0}/><Stat icon={Boxes} label="Total Stok" value={summary.total_stock??0}/></div><div className="quick"><h3>Akses Cepat</h3><div>{[['Penjualan',ShoppingCart],['Pembelian',ShoppingBag],['Data Item',Package],['Persediaan',Boxes],['Laporan',ChartNoAxesCombined]].map(([n,I])=><button onClick={()=>onGo(n==='Data Item'?'Master Data':n)}><I/><b>{n}</b><small>Buka modul</small></button>)}</div></div><div className="welcome"><b>Informasi Sistem</b><span>Pastikan data barang dan stok awal sudah benar sebelum memulai transaksi. Seluruh transaksi penjualan dan pembelian akan memperbarui stok secara otomatis.</span></div></div>}
function Stat({icon:I,label,value}){return <div className="stat"><span><I size={19}/></span><div><small>{label}</small><b>{value}</b></div></div>}
function PageHead({title,subtitle,onRefresh,onAdd}){return <div className="pagehead"><div><h2>{title}</h2><p>{subtitle}</p></div><div className="headactions"><button className="secondary" onClick={onRefresh}><RefreshCw size={15}/> Refresh</button>{onAdd&&<button className="primary" onClick={onAdd}><Plus size={16}/> Tambah</button>}</div></div>}
function Table({rows=[],cols=[],onEdit,onDelete}){return <div className="tablewrap"><table><thead><tr>{cols.map(([k,l])=><th>{l}</th>)}{(onEdit||onDelete)&&<th>Aksi</th>}</tr></thead><tbody>{rows.map(r=><tr>{cols.map(([k])=><td>{['purchase_price','selling_price','amount','total'].includes(k)?money(r[k]):r[k]??'-'}</td>)}{(onEdit||onDelete)&&<td className="actions">{onEdit&&<button onClick={()=>onEdit(r)}>Ubah</button>}{onDelete&&<button className="del" onClick={()=>onDelete(r)}>Hapus</button>}</td>}</tr>)}{!rows.length&&<tr><td colSpan={cols.length+1} className="empty">Belum ada data untuk ditampilkan</td></tr>}</tbody></table></div>}
function Reports({data}){if(!data?.sales)return <div className="page"><PageHead title="Laporan" subtitle="Ringkasan penjualan, pembelian, dan persediaan" onRefresh={()=>location.reload()}/><div className="empty">Memuat laporan...</div></div>;return <div className="page"><PageHead title="Laporan" subtitle="Ringkasan 30 hari terakhir" onRefresh={()=>location.reload()}/><div className="stats"><Stat icon={ShoppingCart} label="Total Penjualan" value={money(data.sales.total)}/><Stat icon={ShoppingBag} label="Total Pembelian" value={money(data.purchases.total)}/><Stat icon={FileText} label="Transaksi Jual" value={data.sales.count}/><Stat icon={AlertTriangle} label="Stok Menipis" value={data.low_stock.length}/></div><h3 className="sectionlabel">Barang di bawah stok minimum</h3><Table rows={data.low_stock} cols={ [['sku','Kode'],['name','Nama Barang'],['qty','Stok'],['min_stock','Minimum']] }/><h3 className="sectionlabel">Penjualan 7 hari terakhir</h3><div className="panel chartlist">{data.sales_by_day.map(x=><div><span>{new Date(x.day).toLocaleDateString('id-ID')}</span><div><i style={{width:Math.max(3,Number(x.total)/(Math.max(...data.sales_by_day.map(y=>Number(y.total)),1))*100)+'%'}}/></div><b>{money(x.total)}</b></div>)}</div></div>}

const currentPath = window.location.pathname;

createRoot(document.getElementById('root')).render(
  currentPath === '/customer' || currentPath === '/customer/'
    ? <CustomerStore />
    : <App />
);
