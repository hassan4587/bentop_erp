import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import useApi from "../hooks/useApi";
import { saveSale } from "../lib/sales";
import { Page, ErrorMessage, LoadState } from "../components/sales/Common";

function Editor({ sale, customers, products }) {
  const navigate = useNavigate();
  const [customerId, setCustomerId] = useState(sale?.customerId || "");
  const [note, setNote] = useState(sale?.note || "");
  const [items, setItems] = useState(sale?.items.map((i) => ({ productId: i.productId, quantity: String(i.quantity), unitPrice: i.unitPrice })) || [{ productId: "", quantity: "1", unitPrice: "" }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  function update(index, field, value) { setItems((old) => old.map((item, i) => i === index ? { ...item, [field]: value } : item)); }
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      const saved = await saveSale(sale?.id, { customerId: Number(customerId), note, items: items.map((i) => ({ productId: Number(i.productId), quantity: Number(i.quantity), unitPrice: i.unitPrice })) });
      navigate(`/sales/${saved.id}`, { replace: true });
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  return <form className="sales-card space-y-5" onSubmit={submit}>
    <ErrorMessage error={error} />
    <fieldset disabled={busy} className="space-y-5">
      <label className="block max-w-lg">Customer<select aria-label="Customer" required className="sales-input" value={customerId} onChange={(e) => setCustomerId(e.target.value)}><option value="">Select customer</option>{customers.map((c) => <option key={c.id} value={c.id} disabled={!c.active}>{c.name}{!c.active ? " (archived)" : ""}</option>)}</select></label>
      {!customers.some((c) => c.active) && <p>No active customers. <Link className="sales-link" to="/customers/new">Add a customer first.</Link></p>}
      {!products.length && <p>No products yet. <Link className="sales-link" to="/products">Add products and produce stock first.</Link></p>}
      <div className="space-y-3">{items.map((item, index) => {
        const product = products.find((p) => p.id === Number(item.productId));
        return <div key={index} className="rounded border border-gray-200 p-3 grid sm:grid-cols-12 gap-3 items-end">
          <label className="sm:col-span-5">Product {index + 1}<select aria-label={`Product ${index + 1}`} className="sales-input" required value={item.productId} onChange={(e) => update(index, "productId", e.target.value)}><option value="">Select product</option>{products.map((p) => <option key={p.id} value={p.id} disabled={items.some((i, n) => n !== index && Number(i.productId) === p.id)}>{p.name} ({p.unit})</option>)}</select></label>
          <label className="sm:col-span-3">Quantity<input className="sales-input" type="number" required min="0.000000001" max="1000000000" step="any" value={item.quantity} onChange={(e) => update(index, "quantity", e.target.value)} /></label>
          <label className="sm:col-span-3">Unit price<input className="sales-input" type="number" required min="0" max="999999999999.99" step="0.01" value={item.unitPrice} onChange={(e) => update(index, "unitPrice", e.target.value)} /></label>
          <button className="text-red-600 text-sm py-2 disabled:opacity-40" type="button" disabled={items.length === 1} aria-label={`Remove product ${index + 1}`} onClick={() => setItems((old) => old.filter((_, i) => i !== index))}>Remove</button>
          {product && <p className={`sm:col-span-12 text-sm ${Number(item.quantity) > product.currentStock ? "text-amber-800" : "text-gray-500"}`}>Available: {product.currentStock} {product.unit}.{Number(item.quantity) > product.currentStock && " This draft needs more stock before confirmation."}</p>}
        </div>;
      })}</div>
      <button type="button" className="sales-secondary" disabled={items.length >= 100 || items.length >= products.length} onClick={() => setItems((old) => [...old, { productId: "", quantity: "1", unitPrice: "" }])}>Add product</button>
      <label className="block">Note<textarea className="sales-input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <p className="text-sm text-gray-600">Saving a draft does not change stock. The saved draft shows the calculated total and currency before you confirm.</p>
      <button className="sales-primary" type="submit" disabled={!products.length || !customers.some((c) => c.active)}>{busy ? "Saving…" : "Save draft"}</button>
    </fieldset>
  </form>;
}
export default function SaleEditor() {
  const { id } = useParams();
  const sale = useApi(id ? `/sales/${id}` : null);
  const customers = useApi("/customers", true);
  const products = useApi("/products");
  const ready = customers.data && products.data && (!id || sale.data);
  return <Page title={id ? "Edit draft sale" : "New sale"} actions={<Link className="sales-secondary" to={id ? `/sales/${id}` : "/sales"}>Back</Link>}>
    {[sale, customers, products].map((resource, i) => <LoadState key={i} resource={resource} />)}
    {ready && (sale.data && sale.data.status !== "DRAFT" ? <p>This sale is no longer a draft and cannot be edited.</p> : <Editor key={id || "new"} sale={sale.data} customers={customers.data} products={products.data} />)}
  </Page>;
}
