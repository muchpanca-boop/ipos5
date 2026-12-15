
import React, { useEffect, useMemo, useState } from 'react';

export default function Accounting({ api, money, tell }) {
  const [tab, setTab] = useState('Jurnal Umum');
  const [accounts, setAccounts] = useState([]);
  const [journals, setJournals] = useState([]);
  const [trial, setTrial] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState('');
  const [journalDetail, setJournalDetail] = useState([]);
  const [selectedJournal, setSelectedJournal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState(today);

  const [journalDate, setJournalDate] = useState(today);
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState([
    { account_id: '', description: '', debit: '', credit: '' },
    { account_id: '', description: '', debit: '', credit: '' }
  ]);

  const totalDebit = lines.reduce((sum, line) => sum + Number(line.debit || 0), 0);
  const totalCredit = lines.reduce((sum, line) => sum + Number(line.credit || 0), 0);
  const balanced =
    Math.round(totalDebit * 100) === Math.round(totalCredit * 100) &&
    totalDebit > 0;

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    return params.toString() ? '?' + params.toString() : '';
  }, [from, to]);

  const loadAll = async () => {
    try {
      setLoading(true);
      const [a, j, t] = await Promise.all([
        api('/accounting/accounts'),
        api('/accounting/journals' + query),
        api('/accounting/trial-balance' + query)
      ]);
      setAccounts(a);
      setJournals(j);
      setTrial(t);
      if (!selectedAccount && a.length) setSelectedAccount(String(a[0].id));
    } catch (error) {
      tell(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [query]);

  useEffect(() => {
    if (tab === 'Buku Besar' && selectedAccount) loadLedger();
  }, [tab, selectedAccount, query]);

  const loadLedger = async () => {
    try {
      const result = await api(
        '/accounting/ledger/' + selectedAccount + query
      );
      setLedger(result);
    } catch (error) {
      tell(error.message);
    }
  };

  const addLine = () => {
    setLines([
      ...lines,
      { account_id: '', description: '', debit: '', credit: '' }
    ]);
  };

  const updateLine = (index, field, value) => {
    setLines(lines.map((line, i) =>
      i === index ? { ...line, [field]: value } : line
    ));
  };

  const removeLine = index => {
    if (lines.length <= 2) {
      tell('Jurnal minimal memiliki dua baris');
      return;
    }
    setLines(lines.filter((_, i) => i !== index));
  };

  const saveJournal = async () => {
    if (!description.trim()) return tell('Keterangan jurnal wajib diisi');
    if (!balanced) return tell('Total debit dan kredit harus seimbang');

    try {
      setSaving(true);
      await api('/accounting/journals', {
        method: 'POST',
        body: JSON.stringify({
          journal_date: journalDate,
          description,
          details: lines.map(line => ({
            account_id: Number(line.account_id),
            description: line.description || description,
            debit: Number(line.debit || 0),
            credit: Number(line.credit || 0)
          }))
        })
      });

      setDescription('');
      setLines([
        { account_id: '', description: '', debit: '', credit: '' },
        { account_id: '', description: '', debit: '', credit: '' }
      ]);
      setTab('Jurnal Umum');
      await loadAll();
      tell('Jurnal berhasil disimpan');
    } catch (error) {
      tell(error.message);
    } finally {
      setSaving(false);
    }
  };

  const openJournal = async journal => {
    try {
      const result = await api('/accounting/journals/' + journal.id);
      setJournalDetail(result);
      setSelectedJournal(journal);
    } catch (error) {
      tell(error.message);
    }
  };

  const tabs = [
    'Daftar Akun',
    'Jurnal Umum',
    'Buku Besar',
    'Neraca Saldo'
  ];

  const totalTrialDebit = trial.reduce(
    (sum, row) => sum + Number(row.saldo_debit || 0), 0
  );
  const totalTrialCredit = trial.reduce(
    (sum, row) => sum + Number(row.saldo_kredit || 0), 0
  );

  const cellStyle = {
    padding: '11px 12px',
    borderBottom: '1px solid #e8e5ee',
    textAlign: 'left',
    fontSize: 13
  };

  const inputStyle = {
    width: '100%',
    padding: '10px',
    border: '1px solid #dcd6e8',
    borderRadius: 7,
    background: '#fff',
    color: '#403653',
    boxSizing: 'border-box'
  };

  const panelStyle = {
    background: '#fff',
    border: '1px solid #e8e3f0',
    borderRadius: 12,
    padding: 18,
    marginBottom: 16
  };

  return (
    <div className="page">
      <div className="pagehead">
        <div>
          <h2>Akuntansi</h2>
          <p>Pengelolaan akun dan pencatatan keuangan usaha</p>
        </div>
        <button className="secondary" onClick={loadAll} disabled={loading}>
          {loading ? 'Memuat...' : 'Refresh Data'}
        </button>
      </div>

      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 8,
        margin: '18px 0'
      }}>
        {tabs.map(name => (
          <button
            key={name}
            className={tab === name ? 'primary' : 'secondary'}
            onClick={() => {
              setTab(name);
              setSelectedJournal(null);
            }}
          >
            {name}
          </button>
        ))}
        <button
          className={tab === 'Buat Jurnal' ? 'primary' : 'secondary'}
          onClick={() => {
            setTab('Buat Jurnal');
            setSelectedJournal(null);
          }}
        >
          + Buat Jurnal
        </button>
      </div>

      <div style={panelStyle}>
        <b>Periode laporan</b>
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          marginTop: 12,
          alignItems: 'end'
        }}>
          <label style={{ flex: 1, minWidth: 150 }}>
            <small>Dari tanggal</small>
            <input
              style={inputStyle}
              type="date"
              value={from}
              onChange={e => setFrom(e.target.value)}
            />
          </label>
          <label style={{ flex: 1, minWidth: 150 }}>
            <small>Sampai tanggal</small>
            <input
              style={inputStyle}
              type="date"
              value={to}
              onChange={e => setTo(e.target.value)}
            />
          </label>
          <button className="secondary" onClick={() => {
            setFrom('');
            setTo(today);
          }}>
            Reset Periode
          </button>
        </div>
      </div>

      {tab === 'Daftar Akun' && (
        <div style={panelStyle}>
          <h3>Daftar Akun / Chart of Accounts</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['Kode', 'Nama Akun', 'Kelompok', 'Saldo Normal', 'Status'].map(x => (
                    <th key={x} style={cellStyle}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {accounts.map(account => (
                  <tr key={account.id}>
                    <td style={cellStyle}>{account.code}</td>
                    <td style={cellStyle}>{account.name}</td>
                    <td style={cellStyle}>{account.account_type}</td>
                    <td style={cellStyle}>{account.normal_balance}</td>
                    <td style={cellStyle}>{account.is_active ? 'Aktif' : 'Nonaktif'}</td>
                  </tr>
                ))}
                {!accounts.length && (
                  <tr><td style={cellStyle} colSpan="5">Belum ada akun.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'Buat Jurnal' && (
        <div style={panelStyle}>
          <h3>Form Jurnal Umum</h3>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))',
            gap: 12,
            margin: '15px 0'
          }}>
            <label>
              <small>Tanggal Jurnal</small>
              <input
                style={inputStyle}
                type="date"
                value={journalDate}
                onChange={e => setJournalDate(e.target.value)}
              />
            </label>
            <label>
              <small>Keterangan</small>
              <input
                style={inputStyle}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Contoh: Setoran modal pemilik"
              />
            </label>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 650 }}>
              <thead>
                <tr>
                  {['Akun', 'Keterangan', 'Debit', 'Kredit', 'Aksi'].map(x => (
                    <th key={x} style={cellStyle}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => (
                  <tr key={index}>
                    <td style={cellStyle}>
                      <select
                        style={{ ...inputStyle, minWidth: 190 }}
                        value={line.account_id}
                        onChange={e => updateLine(index, 'account_id', e.target.value)}
                      >
                        <option value="">Pilih akun</option>
                        {accounts.filter(a => a.is_active).map(a => (
                          <option key={a.id} value={a.id}>
                            {a.code} - {a.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={cellStyle}>
                      <input
                        style={inputStyle}
                        value={line.description}
                        onChange={e => updateLine(index, 'description', e.target.value)}
                        placeholder="Keterangan"
                      />
                    </td>
                    <td style={cellStyle}>
                      <input
                        style={{ ...inputStyle, minWidth: 100 }}
                        type="number"
                        min="0"
                        value={line.debit}
                        onChange={e => updateLine(index, 'debit', e.target.value)}
                      />
                    </td>
                    <td style={cellStyle}>
                      <input
                        style={{ ...inputStyle, minWidth: 100 }}
                        type="number"
                        min="0"
                        value={line.credit}
                        onChange={e => updateLine(index, 'credit', e.target.value)}
                      />
                    </td>
                    <td style={cellStyle}>
                      <button className="secondary" onClick={() => removeLine(index)}>
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th style={cellStyle} colSpan="2">Total</th>
                  <th style={cellStyle}>{money(totalDebit)}</th>
                  <th style={cellStyle}>{money(totalCredit)}</th>
                  <th style={cellStyle}></th>
                </tr>
              </tfoot>
            </table>
          </div>

          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            marginTop: 15
          }}>
            <button className="secondary" onClick={addLine}>+ Tambah Baris</button>
            <span style={{
              alignSelf: 'center',
              fontWeight: 600,
              color: balanced ? '#16834b' : '#b45309'
            }}>
              {balanced ? 'Debit dan kredit seimbang' : 'Debit dan kredit belum seimbang'}
            </span>
            <button
              className="primary"
              disabled={saving || !balanced || !description.trim() ||
                lines.some(line => !line.account_id)}
              onClick={saveJournal}
            >
              {saving ? 'Menyimpan...' : 'Simpan Jurnal'}
            </button>
          </div>
        </div>
      )}

      {tab === 'Jurnal Umum' && !selectedJournal && (
        <div style={panelStyle}>
          <h3>Daftar Jurnal Umum</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 650 }}>
              <thead>
                <tr>
                  {['Nomor Jurnal', 'Tanggal', 'Keterangan', 'Debit', 'Kredit', 'Aksi'].map(x => (
                    <th key={x} style={cellStyle}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {journals.map(journal => (
                  <tr key={journal.id}>
                    <td style={cellStyle}>{journal.journal_no}</td>
                    <td style={cellStyle}>{String(journal.journal_date).slice(0, 10)}</td>
                    <td style={cellStyle}>{journal.description}</td>
                    <td style={cellStyle}>{money(journal.total_debit)}</td>
                    <td style={cellStyle}>{money(journal.total_credit)}</td>
                    <td style={cellStyle}>
                      <button className="secondary" onClick={() => openJournal(journal)}>
                        Detail
                      </button>
                    </td>
                  </tr>
                ))}
                {!journals.length && (
                  <tr><td style={cellStyle} colSpan="6">Belum ada jurnal pada periode ini.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'Jurnal Umum' && selectedJournal && (
        <div style={panelStyle}>
          <button className="secondary" onClick={() => setSelectedJournal(null)}>
            Kembali ke Jurnal
          </button>
          <h3>Detail {selectedJournal.journal_no}</h3>
          <p>{selectedJournal.description}</p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['Kode Akun', 'Nama Akun', 'Keterangan', 'Debit', 'Kredit'].map(x => (
                    <th key={x} style={cellStyle}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {journalDetail.map((line, index) => (
                  <tr key={index}>
                    <td style={cellStyle}>{line.account_code}</td>
                    <td style={cellStyle}>{line.account_name}</td>
                    <td style={cellStyle}>{line.detail_description}</td>
                    <td style={cellStyle}>{money(line.debit)}</td>
                    <td style={cellStyle}>{money(line.credit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'Buku Besar' && (
        <div style={panelStyle}>
          <h3>Buku Besar</h3>
          <label style={{ display: 'block', maxWidth: 450, margin: '12px 0' }}>
            <small>Pilih Akun</small>
            <select
              style={inputStyle}
              value={selectedAccount}
              onChange={e => setSelectedAccount(e.target.value)}
            >
              {accounts.map(a => (
                <option key={a.id} value={a.id}>
                  {a.code} - {a.name}
                </option>
              ))}
            </select>
          </label>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 600 }}>
              <thead>
                <tr>
                  {['Tanggal', 'Nomor Jurnal', 'Keterangan', 'Debit', 'Kredit'].map(x => (
                    <th key={x} style={cellStyle}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ledger.map((line, index) => (
                  <tr key={index}>
                    <td style={cellStyle}>{String(line.journal_date).slice(0, 10)}</td>
                    <td style={cellStyle}>{line.journal_no}</td>
                    <td style={cellStyle}>{line.description || line.journal_description}</td>
                    <td style={cellStyle}>{money(line.debit)}</td>
                    <td style={cellStyle}>{money(line.credit)}</td>
                  </tr>
                ))}
                {!ledger.length && (
                  <tr><td style={cellStyle} colSpan="5">Belum ada mutasi untuk akun ini.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'Neraca Saldo' && (
        <div style={panelStyle}>
          <h3>Neraca Saldo</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 650 }}>
              <thead>
                <tr>
                  {['Kode', 'Nama Akun', 'Kelompok', 'Debit', 'Kredit'].map(x => (
                    <th key={x} style={cellStyle}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {trial.map(row => (
                  <tr key={row.id}>
                    <td style={cellStyle}>{row.code}</td>
                    <td style={cellStyle}>{row.name}</td>
                    <td style={cellStyle}>{row.account_type}</td>
                    <td style={cellStyle}>{money(row.saldo_debit)}</td>
                    <td style={cellStyle}>{money(row.saldo_kredit)}</td>
                  </tr>
                ))}
                {!trial.length && (
                  <tr><td style={cellStyle} colSpan="5">Belum ada data neraca saldo.</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <th style={cellStyle} colSpan="3">Total</th>
                  <th style={cellStyle}>{money(totalTrialDebit)}</th>
                  <th style={cellStyle}>{money(totalTrialCredit)}</th>
                </tr>
              </tfoot>
            </table>
          </div>
          <p style={{
            marginTop: 15,
            fontWeight: 600,
            color: Math.round(totalTrialDebit * 100) === Math.round(totalTrialCredit * 100)
              ? '#16834b' : '#b45309'
          }}>
            {Math.round(totalTrialDebit * 100) === Math.round(totalTrialCredit * 100)
              ? 'Total debit dan kredit seimbang'
              : 'Total debit dan kredit belum seimbang'}
          </p>
        </div>
      )}
    </div>
  );
}
