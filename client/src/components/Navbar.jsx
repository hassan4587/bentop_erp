import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/auth";

export default function Navbar() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <nav className="bg-gray-800 text-white px-6 py-3 flex flex-wrap gap-4 justify-between items-center">
      <div className="flex flex-wrap gap-4 items-center">
        <span className="font-bold">Bentop ERP</span>
        <Link to="/raw-materials" className="hover:text-gray-300">
          Raw Materials
        </Link>
        <Link to="/products" className="hover:text-gray-300">
          Products
        </Link>
        <Link to="/customers" className="hover:text-gray-300">Customers</Link>
        <Link to="/sales" className="hover:text-gray-300">Sales</Link>
        <Link to="/invoices" className="hover:text-gray-300">Invoices</Link>
      </div>
      <button onClick={handleLogout} className="text-sm hover:text-gray-300">
        Log out
      </button>
    </nav>
  );
}
