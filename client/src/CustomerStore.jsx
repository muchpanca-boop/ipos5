
import React, { useEffect, useMemo, useState } from 'react';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const formatRupiah = (value) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(Number(value || 0));

function getProductVisual(product) {
  const text = `${product.category || ''} ${product.name || ''}`.toLowerCase();

  if (text.includes('vitamin') || text.includes('suplemen')) {
    return { icon: '🍊', bg: '#fff3d9', accent: '#e69a27' };
  }

  if (text.includes('masker')) {
    return { icon: '😷', bg: '#e4f3ff', accent: '#479bd1' };
  }

  if (
    text.includes('kasa') ||
    text.includes('perban') ||
    text.includes('plester')
  ) {
    return { icon: '🩹', bg: '#fff0e8', accent: '#e68b61' };
  }

  if (
    text.includes('termometer') ||
    text.includes('tensimeter') ||
    text.includes('medis')
  ) {
    return { icon: '🩺', bg: '#e6f5f2', accent: '#319c8b' };
  }

  if (
    text.includes('sabun') ||
    text.includes('antiseptik') ||
    text.includes('perawatan')
  ) {
    return { icon: '🧴', bg: '#f1eaff', accent: '#9470c9' };
  }

  if (
    text.includes('obat') ||
    text.includes('paracetamol') ||
    text.includes('parasetamol') ||
    text.includes('antasida') ||
    text.includes('promag') ||
    text.includes('diapet') ||
    text.includes('oralit') ||
    text.includes('obh')
  ) {
    return { icon: '💊', bg: '#e8f5e9', accent: '#399b61' };
  }

  return { icon: '🏥', bg: '#edf3f0', accent: '#16834f' };
}

export default function CustomerStore() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Semua');
  const [cart, setCart] = useState([]);
  const [showCart, setShowCart] = useState(false);

  useEffect(() => {
    loadProducts();
  }, []);

  async function loadProducts() {
    try {
      setLoading(true);
      setError('');

      const response = await fetch(`${API_BASE}/api/store/products`);
      if (!response.ok) throw new Error('Gagal mengambil data produk.');

      const data = await response.json();
      setProducts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan saat memuat produk.');
    } finally {
      setLoading(false);
    }
  }

  const categories = useMemo(() => {
    return [
      'Semua',
      ...new Set(products.map(p => p.category).filter(Boolean))
    ];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter(product => {
      const keyword = search.toLowerCase();

      const matchesSearch =
        product.name.toLowerCase().includes(keyword) ||
        String(product.sku || '').toLowerCase().includes(keyword);

      const matchesCategory =
        category === 'Semua' || product.category === category;

      return matchesSearch && matchesCategory;
    });
  }, [products, search, category]);

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);

  const cartTotal = cart.reduce(
    (sum, item) => sum + Number(item.selling_price) * item.qty,
    0
  );

  function addToCart(product) {
    if (Number(product.stock) <= 0) return;

    setCart(current => {
      const found = current.find(item => item.id === product.id);

      if (found) {
        if (found.qty >= Number(product.stock)) return current;

        return current.map(item =>
          item.id === product.id
            ? { ...item, qty: item.qty + 1 }
            : item
        );
      }

      return [...current, { ...product, qty: 1 }];
    });
  }

  function changeQty(id, amount) {
    setCart(current =>
      current
        .map(item =>
          item.id === id
            ? {
                ...item,
                qty: Math.min(
                  Number(item.stock),
                  item.qty + amount
                )
              }
            : item
        )
        .filter(item => item.qty > 0)
    );
  }

  const styles = {
    page: {
      minHeight: '100vh',
      background: '#f5f8f6',
      color: '#20352b',
      fontFamily: 'Arial, sans-serif'
    },
    header: {
      background: '#ffffff',
      padding: '16px 6%',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 16,
      flexWrap: 'wrap',
      borderBottom: '1px solid #e5eee8',
      position: 'sticky',
      top: 0,
      zIndex: 10
    },
    logo: {
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      fontSize: 21,
      fontWeight: 800,
      color: '#16794b'
    },
    search: {
      flex: 1,
      maxWidth: 470,
      minWidth: 200,
      padding: '13px 17px',
      border: '1px solid #dce8df',
      borderRadius: 12,
      fontSize: 14,
      outline: 'none',
      background: '#f8fbf9'
    },
    cartButton: {
      border: 0,
      borderRadius: 12,
      padding: '13px 18px',
      background: '#16834f',
      color: 'white',
      fontWeight: 700,
      cursor: 'pointer'
    },
    hero: {
      margin: '28px auto',
      width: '88%',
      maxWidth: 1200,
      padding: '45px 40px',
      borderRadius: 24,
      background: 'linear-gradient(120deg,#e0f5e8,#f1fbf3)',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 20,
      flexWrap: 'wrap'
    },
    section: {
      width: '88%',
      maxWidth: 1200,
      margin: '35px auto'
    },
    category: {
      border: '1px solid #dce9df',
      borderRadius: 30,
      padding: '10px 18px',
      cursor: 'pointer',
      fontWeight: 600,
      background: 'white',
      color: '#456151'
    },
    activeCategory: {
      background: '#16834f',
      color: 'white',
      borderColor: '#16834f'
    },
    grid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill,minmax(190px,1fr))',
      gap: 18
    },
    card: {
      background: 'white',
      border: '1px solid #e7eee9',
      borderRadius: 17,
      padding: 17,
      boxShadow: '0 4px 15px rgba(30,70,45,.04)'
    },
    productIcon: {
      height: 125,
      background: '#eff8f1',
      borderRadius: 13,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 48,
      marginBottom: 14
    },
    addButton: {
      width: '100%',
      border: 0,
      borderRadius: 10,
      padding: 12,
      background: '#16834f',
      color: 'white',
      fontWeight: 700,
      cursor: 'pointer'
    },
    disabledButton: {
      width: '100%',
      border: 0,
      borderRadius: 10,
      padding: 12,
      background: '#dce3de',
      color: '#758078',
      fontWeight: 700,
      cursor: 'not-allowed'
    }
  };

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={styles.logo}>
          <span style={{ fontSize: 30 }}>✚</span>
          <span>APOTEK SEHAT</span>
        </div>

        <input
          style={styles.search}
          placeholder="Cari obat, vitamin, atau perlengkapan..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />

        <button
          style={styles.cartButton}
          onClick={() => setShowCart(true)}
        >
          🛒 Keranjang ({cartCount})
        </button>
      </header>

      <section style={styles.hero}>
        <div style={{ maxWidth: 560 }}>
          <div style={{
            color: '#16834f',
            fontWeight: 800,
            marginBottom: 12
          }}>
            SELAMAT DATANG DI APOTEK SEHAT
          </div>

          <h1 style={{
            fontSize: 'clamp(28px,4vw,43px)',
            lineHeight: 1.15,
            margin: '0 0 15px'
          }}>
            Kesehatan Anda,<br />
            Prioritas Kami.
          </h1>

          <p style={{
            color: '#65766b',
            lineHeight: 1.7,
            margin: 0
          }}>
            Temukan kebutuhan kesehatan, vitamin, dan
            perlengkapan medis dengan mudah.
          </p>
        </div>

        <div style={{
          fontSize: 105,
          padding: 15
        }}>
          🏥
        </div>
      </section>

      <main style={styles.section}>
        <h2 style={{ marginBottom: 8 }}>Kategori Produk</h2>
        <p style={{ color: '#78867d', marginTop: 0 }}>
          Pilih kategori untuk menemukan produk.
        </p>

        <div style={{
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          margin: '20px 0 35px'
        }}>
          {categories.map(item => (
            <button
              key={item}
              onClick={() => setCategory(item)}
              style={{
                ...styles.category,
                ...(category === item ? styles.activeCategory : {})
              }}
            >
              {item}
            </button>
          ))}
        </div>

        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 20
        }}>
          <h2 style={{ margin: 0 }}>Produk Pilihan</h2>
          <span style={{ color: '#78867d', fontSize: 14 }}>
            {filteredProducts.length} produk ditemukan
          </span>
        </div>

        {loading && (
          <p style={{ textAlign: 'center', padding: 40 }}>
            Memuat produk...
          </p>
        )}

        {error && (
          <div style={{
            background: '#fff0f0',
            color: '#b42318',
            padding: 18,
            borderRadius: 12
          }}>
            {error}
            <button onClick={loadProducts} style={{ marginLeft: 12 }}>
              Coba lagi
            </button>
          </div>
        )}

        {!loading && !error && filteredProducts.length === 0 && (
          <p style={{ textAlign: 'center', padding: 40 }}>
            Produk tidak ditemukan.
          </p>
        )}

        <div style={styles.grid}>
          {filteredProducts.map(product => {
            const stock = Number(product.stock || 0);
            const available = stock > 0;

            return (
              <article key={product.id} style={styles.card}>
                
<div style={{
  ...styles.productIcon,
  background: getProductVisual(product).bg,
  position: 'relative',
  overflow: 'hidden'
}}>
  <span style={{
    fontSize: 65,
    filter: 'drop-shadow(0 5px 5px rgba(0,0,0,.10))'
  }}>
    {getProductVisual(product).icon}
  </span>

  <span style={{
    position: 'absolute',
    bottom: 9,
    right: 12,
    fontSize: 11,
    fontWeight: 700,
    color: getProductVisual(product).accent
  }}>
    {product.category || 'Produk'}
  </span>
</div>


                <div style={{
                  fontSize: 11,
                  color: '#16834f',
                  fontWeight: 700,
                  marginBottom: 8
                }}>
                  {product.category || 'Produk'}
                </div>

                <h3 style={{
                  fontSize: 16,
                  minHeight: 40,
                  margin: '0 0 8px'
                }}>
                  {product.name}
                </h3>

                <div style={{
                  color: '#16834f',
                  fontSize: 18,
                  fontWeight: 800,
                  marginBottom: 8
                }}>
                  {formatRupiah(product.selling_price)}
                </div>

                <div style={{
                  fontSize: 12,
                  color: '#7b887f',
                  marginBottom: 14
                }}>
                  Satuan: {product.unit || '-'}
                  <br />
                  Stok: {stock} {available ? '' : '(Habis)'}
                </div>

                <button
                  style={available ? styles.addButton : styles.disabledButton}
                  disabled={!available}
                  onClick={() => addToCart(product)}
                >
                  {available ? '+ Keranjang' : 'Stok Habis'}
                </button>
              </article>
            );
          })}
        </div>
      </main>

      <footer style={{
        padding: 30,
        background: '#e9f4ec',
        textAlign: 'center',
        color: '#64776a',
        marginTop: 60
      }}>
        <strong>APOTEK SEHAT</strong>
        <p>Belanja kebutuhan kesehatan dengan mudah.</p>
        <small>© 2026 Apotek Sehat</small>
      </footer>

      {showCart && (
        <div
          onClick={() => setShowCart(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,.4)',
            zIndex: 30,
            display: 'flex',
            justifyContent: 'flex-end'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 430,
              height: '100%',
              overflowY: 'auto',
              background: 'white',
              padding: 24,
              boxSizing: 'border-box'
            }}
          >
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h2>Keranjang Belanja</h2>
              <button
                onClick={() => setShowCart(false)}
                style={{
                  border: 0,
                  background: '#edf4ef',
                  borderRadius: 8,
                  padding: 10,
                  cursor: 'pointer'
                }}
              >
                ✕
              </button>
            </div>

            {cart.length === 0 ? (
              <p style={{
                textAlign: 'center',
                padding: 45,
                color: '#78867d'
              }}>
                Keranjang kamu masih kosong.
              </p>
            ) : (
              <>
                {cart.map(item => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      gap: 12,
                      padding: '17px 0',
                      borderBottom: '1px solid #e9eee9'
                    }}
                  >
                    <div style={{
  background: getProductVisual(item).bg,
  borderRadius: 10,
  padding: 13,
  fontSize: 25
}}>
  {getProductVisual(item).icon}
</div>

                    <div style={{ flex: 1 }}>
                      <strong>{item.name}</strong>
                      <div style={{
                        color: '#16834f',
                        fontWeight: 700,
                        margin: '6px 0'
                      }}>
                        {formatRupiah(item.selling_price)}
                      </div>

                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12
                      }}>
                        <button onClick={() => changeQty(item.id, -1)}>
                          −
                        </button>
                        {item.qty}
                        <button
                          onClick={() => changeQty(item.id, 1)}
                          disabled={item.qty >= Number(item.stock)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 25,
                  fontSize: 18,
                  fontWeight: 800
                }}>
                  <span>Total</span>
                  <span style={{ color: '#16834f' }}>
                    {formatRupiah(cartTotal)}
                  </span>
                </div>

                <p style={{
                  fontSize: 12,
                  color: '#78867d',
                  lineHeight: 1.6
                }}>
                  Keranjang ini masih berupa simulasi. Proses checkout
                  akan diaktifkan setelah sistem pesanan dan akun pelanggan
                  selesai dibuat.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
