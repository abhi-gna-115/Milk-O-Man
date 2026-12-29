import { useMemo, useState } from 'react';
import './App.css';

const KEY = 'milk_sales_records';

function loadSales() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return { records: [], corrupt: false };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { records: [], corrupt: true };
    const valid = parsed.filter(s =>
      s && typeof s.id === 'string' &&
      typeof s.createdAt === 'string' &&
      Number.isFinite(s.halfQuantity) &&
      Number.isFinite(s.fullQuantity) &&
      Number.isFinite(s.totalLitres) &&
      Number.isFinite(s.totalAmount) &&
      ['CASH', 'PHONEPE'].includes(s.paymentMethod)
    );
    return { records: valid, corrupt: valid.length !== parsed.length };
  } catch {
    return { records: [], corrupt: true };
  }
}

function billFor(half, full) {
  const units = half + full * 2;
  return {
    litres: units / 2,
    amount: Math.floor(units / 2) * 85 + (units % 2) * 45
  };
}

function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function App() {
  const initial = useMemo(loadSales, []);
  const [sales, setSales] = useState(initial.records);
  const [corrupt, setCorrupt] = useState(initial.corrupt);
  const [half, setHalf] = useState(0);
  const [full, setFull] = useState(0);
  const [page, setPage] = useState('sale');
  const [filter, setFilter] = useState('today');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('success');
  const [editingId, setEditingId] = useState(null);
  const [editHalf, setEditHalf] = useState(0);
  const [editFull, setEditFull] = useState(0);
  const [editPayment, setEditPayment] = useState('CASH');

  const bill = billFor(half, full);
  const editBill = billFor(editHalf, editFull);
  const todaySales = sales.filter(s => todayKey(new Date(s.createdAt)) === todayKey());
  const visibleSales = filter === 'today' ? todaySales : sales;
  const totals = todaySales.reduce((a, s) => {
    a.amount += s.totalAmount;
    a.litres += s.totalLitres;
    a.half += s.halfQuantity;
    a.full += s.fullQuantity;
    a[s.paymentMethod.toLowerCase()] += s.totalAmount;
    return a;
  }, { amount: 0, litres: 0, half: 0, full: 0, cash: 0, phonepe: 0 });

  function notify(text, type = 'success') {
    setMessage(text);
    setMessageType(type);
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => setMessage(''), 3500);
  }

  function writeRecords(next, successMessage) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      setSales(next);
      setCorrupt(false);
      notify(successMessage);
      return true;
    } catch {
      notify('Could not save. Browser storage may be full or blocked.', 'error');
      return false;
    }
  }

  function saveSale(method) {
    if (corrupt) return notify('Saved data needs attention. Reset data before recording.', 'error');
    if (bill.amount <= 0) return notify('Select at least one packet.', 'error');
    const sale = {
      id: globalThis.crypto?.randomUUID?.() ?? `SALE-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(),
      halfQuantity: half,
      fullQuantity: full,
      totalLitres: bill.litres,
      totalAmount: bill.amount,
      paymentMethod: method
    };
    if (writeRecords([sale, ...sales], `Sale saved · ₹${sale.totalAmount} · ${method}`)) {
      setHalf(0);
      setFull(0);
    }
  }

  function startEdit(sale) {
    setEditingId(sale.id);
    setEditHalf(sale.halfQuantity);
    setEditFull(sale.fullQuantity);
    setEditPayment(sale.paymentMethod);
    setMessage('');
  }

  function cancelEdit() {
    setEditingId(null);
  }

  function saveEdit(id) {
    if (editBill.amount <= 0) return notify('A sale must contain at least one packet.', 'error');
    const next = sales.map(s => s.id === id ? {
      ...s,
      halfQuantity: editHalf,
      fullQuantity: editFull,
      totalLitres: editBill.litres,
      totalAmount: editBill.amount,
      paymentMethod: editPayment,
      updatedAt: new Date().toISOString()
    } : s);
    if (writeRecords(next, 'Sale updated successfully.')) setEditingId(null);
  }

  function deleteSale(id) {
    if (!window.confirm('Delete this sale record? This action cannot be undone.')) return;
    const next = sales.filter(s => s.id !== id);
    if (writeRecords(next, 'Sale deleted successfully.')) {
      if (editingId === id) setEditingId(null);
    }
  }

  function resetAll() {
    if (!window.confirm('Are you sure you want to delete ALL sales records? This action cannot be undone.')) return;
    try {
      localStorage.removeItem(KEY);
      setSales([]);
      setCorrupt(false);
      setHalf(0);
      setFull(0);
      setEditingId(null);
      setFilter('today');
      notify('All sales records deleted.');
    } catch {
      notify('Could not clear browser storage.', 'error');
    }
  }

  const money = n => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const time = value => new Date(value).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  const date = value => new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

  function editStepper(label, value, setValue) {
    return <div className="edit-stepper">
      <span>{label}</span>
      <div>
        <button disabled={value === 0} onClick={() => setValue(v => Math.max(0, v - 1))}>−</button>
        <b>{value}</b>
        <button onClick={() => setValue(v => v + 1)}>+</button>
      </div>
    </div>;
  }

  return <div className="app">
    <header className="header">
      <div className="brand-mark">₹</div>
      <div><h1>Milk Sales</h1><p>Daily sales tracker</p></div>
    </header>

    <nav className="nav" aria-label="Main navigation">
      <button className={page === 'sale' ? 'selected' : ''} onClick={() => { setPage('sale'); setMessage(''); }}>New Sale</button>
      <button className={page === 'history' ? 'selected' : ''} onClick={() => { setPage('history'); setMessage(''); }}>Sales History</button>
      <button className="reset" onClick={resetAll}>Reset Data</button>
    </nav>

    {corrupt && <div className="alert">Some saved records could not be read. Reset data to start fresh. No new sales can be saved until then.</div>}

    {page === 'sale' ? <main>
      <section className="quantity-card">
        <div className="quantity-heading"><div><h2>Half litre</h2><p>₹45 each · 2 for ₹85</p></div><span className="unit">500 ml</span></div>
        <div className="stepper">
          <button aria-label="Remove half litre" disabled={half === 0} onClick={() => { setHalf(v => Math.max(0, v - 1)); setMessage(''); }}>−</button>
          <strong>{half}</strong>
          <button aria-label="Add half litre" onClick={() => { setHalf(v => v + 1); setMessage(''); }}>+</button>
        </div>
      </section>

      <section className="quantity-card">
        <div className="quantity-heading"><div><h2>Full litre</h2><p>₹85 each</p></div><span className="unit">1 litre</span></div>
        <div className="stepper">
          <button aria-label="Remove full litre" disabled={full === 0} onClick={() => { setFull(v => Math.max(0, v - 1)); setMessage(''); }}>−</button>
          <strong>{full}</strong>
          <button aria-label="Add full litre" onClick={() => { setFull(v => v + 1); setMessage(''); }}>+</button>
        </div>
      </section>

      <section className="bill">
        <div className="bill-row"><span>Half-litre packets</span><b>{half}</b></div>
        <div className="bill-row"><span>Full-litre packets</span><b>{full}</b></div>
        <div className="bill-row"><span>Total quantity</span><b>{bill.litres} L</b></div>
        <div className="grand-total"><span>Total amount</span><strong>{money(bill.amount)}</strong></div>
      </section>

      <div className="pay-label">Select payment method</div>
      <div className="payments">
        <button className="cash" disabled={!bill.amount || corrupt} onClick={() => saveSale('CASH')}>CASH</button>
        <button className="phonepe" disabled={!bill.amount || corrupt} onClick={() => saveSale('PHONEPE')}>PHONEPE</button>
      </div>
      <p className="hint">Tap a payment button to save the sale and start the next customer.</p>
    </main> : <main>
      <div className="history-title"><h2>Today's totals</h2><span>{todayKey()}</span></div>
      <section className="totals">
        <div className="total-tile emphasis"><span>Total collection</span><b>{money(totals.amount)}</b></div>
        <div className="total-tile"><span>Total litres</span><b>{totals.litres} L</b></div>
        <div className="total-tile"><span>Half packets</span><b>{totals.half}</b></div>
        <div className="total-tile"><span>Full packets</span><b>{totals.full}</b></div>
        <div className="total-tile"><span>Cash</span><b>{money(totals.cash)}</b></div>
        <div className="total-tile"><span>PhonePe</span><b>{money(totals.phonepe)}</b></div>
        <div className="total-tile"><span>Number of sales</span><b>{todaySales.length}</b></div>
      </section>

      <div className="history-title records-heading"><h2>Sales records</h2></div>
      <div className="filters">
        <button className={filter === 'today' ? 'selected' : ''} onClick={() => { setFilter('today'); setEditingId(null); }}>Today</button>
        <button className={filter === 'all' ? 'selected' : ''} onClick={() => { setFilter('all'); setEditingId(null); }}>All sales</button>
      </div>
      {visibleSales.length ? <div className="records">
        {visibleSales.map(s => <article className="record" key={s.id}>
          <div className="record-top"><strong>{money(s.totalAmount)}</strong><span className={s.paymentMethod === 'CASH' ? 'tag cash-tag' : 'tag phone-tag'}>{s.paymentMethod}</span></div>
          <div className="record-details"><span>{date(s.createdAt)} · {time(s.createdAt)}</span><span>Half: {s.halfQuantity} · Full: {s.fullQuantity}</span><span>{s.totalLitres} L</span></div>
          {editingId === s.id ? <div className="edit-panel">
            <h3>Edit sale</h3>
            {editStepper('Half litre', editHalf, setEditHalf)}
            {editStepper('Full litre', editFull, setEditFull)}
            <div className="edit-total"><span>Updated total</span><strong>{money(editBill.amount)} · {editBill.litres} L</strong></div>
            <div className="payment-choice">
              <button className={editPayment === 'CASH' ? 'chosen' : ''} onClick={() => setEditPayment('CASH')}>CASH</button>
              <button className={editPayment === 'PHONEPE' ? 'chosen' : ''} onClick={() => setEditPayment('PHONEPE')}>PHONEPE</button>
            </div>
            <div className="edit-actions">
              <button className="save-edit" onClick={() => saveEdit(s.id)}>SAVE CHANGES</button>
              <button className="cancel-edit" onClick={cancelEdit}>CANCEL</button>
            </div>
          </div> : <div className="record-actions">
            <button className="edit-button" onClick={() => startEdit(s)}>EDIT</button>
            <button className="delete-button" onClick={() => deleteSale(s.id)}>DELETE</button>
          </div>}
        </article>)}
      </div> : <div className="empty">No {filter === 'today' ? "today's" : ''} sales recorded yet.</div>}
    </main>}

    {message && <div className={`toast ${messageType}`} role="status">{message}</div>}
    <footer>Saved on this device · Local Storage</footer>
  </div>;
}

export default App;
