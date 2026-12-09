import { useState } from "react";
import { Link } from "react-router-dom";
import useApi from "../hooks/useApi";
import { queryString } from "../lib/sales";
import { Page, Pagination, Status, LoadState } from "../components/sales/Common";

export default function Customers() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const resource = useApi(`/customers?${queryString({ page, search })}`);
  return <Page title="Customers" actions={<Link className="sales-primary" to="/customers/new">Add customer</Link>}>
    <p className="text-gray-600">Create customers before making a sale. For cash counter sales, you can create a customer named “Walk-in customer”.</p>
    <label className="block max-w-md text-sm">Search by name<input className="sales-input" value={search} maxLength={100} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></label>
    <LoadState resource={resource} />
    {resource.data && <><div className="sales-card overflow-x-auto"><table className="sales-table"><thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Status</th></tr></thead>
      <tbody>{resource.data.data.map((c) => <tr key={c.id}><td><Link className="sales-link" to={`/customers/${c.id}`}>{c.name}</Link></td><td>{c.phone || "—"}</td><td>{c.email || "—"}</td><td><Status value={c.active ? "ACTIVE" : "ARCHIVED"} /></td></tr>)}</tbody></table>
      {!resource.data.data.length && <p className="p-5 text-gray-500">No customers found.</p>}</div>
      <Pagination page={page} count={resource.data.data.length} onChange={setPage} /></>}
  </Page>;
}
