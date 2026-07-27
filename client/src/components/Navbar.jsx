import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Navbar() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <nav className="bg-gray-800 text-white px-6 py-3 flex justify-between items-center">
      <div className="flex gap-6">
        <span className="font-bold">Bentop ERP</span>
        <Link to="/raw-materials" className="hover:text-gray-300">
          Raw Materials
        </Link>
        <Link to="/products" className="hover:text-gray-300">
          Products
        </Link>
      </div>
      <button onClick={handleLogout} className="text-sm hover:text-gray-300">
        Log out
      </button>
    </nav>
  );
}
