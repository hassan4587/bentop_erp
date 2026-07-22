import { useState, useEffect } from "react";
import { getRawMaterials, deleteRawMaterial } from "../lib/rawMaterials";
import AddRawMaterialModal from "../components/AddRawMaterialModal";
import MovementModal from "../components/MovementModal";

export default function RawMaterials() {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [movementMaterial, setMovementMaterial] = useState(null);

  useEffect(() => {
    loadMaterials();
  }, []);

  async function loadMaterials() {
    try {
      setLoading(true);
      const data = await getRawMaterials();
      setMaterials(data);
    } catch {
      setError("Failed to load raw materials");
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id) {
    if (
      !confirm(
        "Delete this raw material? This only works if it has no stock history.",
      )
    ) {
      return;
    }
    try {
      await deleteRawMaterial(id);
      loadMaterials();
    } catch (err) {
      alert(err.response?.data?.error || "Failed to delete");
    }
  }

  if (loading) return <div className="p-8">Loading...</div>;
  if (error) return <div className="p-8 text-red-600">{error}</div>;

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Raw Materials</h1>
        <button
          onClick={() => setShowAddModal(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700"
        >
          + Add Raw Material
        </button>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="px-4 py-3 text-sm font-semibold text-gray-600">
                Name
              </th>
              <th className="px-4 py-3 text-sm font-semibold text-gray-600">
                Unit
              </th>
              <th className="px-4 py-3 text-sm font-semibold text-gray-600">
                Current Stock
              </th>
              <th className="px-4 py-3 text-sm font-semibold text-gray-600">
                Reorder Level
              </th>
              <th className="px-4 py-3 text-sm font-semibold text-gray-600">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {materials.map((m) => {
              const lowStock = m.currentStock <= m.reorderLevel;
              return (
                <tr key={m.id} className="border-b last:border-0">
                  <td className="px-4 py-3">{m.name}</td>
                  <td className="px-4 py-3">{m.unit}</td>
                  <td
                    className={`px-4 py-3 font-medium ${lowStock ? "text-red-600" : "text-gray-800"}`}
                  >
                    {m.currentStock} {lowStock && "⚠️"}
                  </td>
                  <td className="px-4 py-3 text-gray-500">{m.reorderLevel}</td>
                  <td className="px-4 py-3 space-x-2">
                    <button
                      onClick={() => setMovementMaterial(m)}
                      className="text-sm text-green-600 hover:underline"
                    >
                      Record Movement
                    </button>
                    <button
                      onClick={() => setEditingMaterial(m)}
                      className="text-sm text-blue-600 hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(m.id)}
                      className="text-sm text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              );
            })}
            {materials.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  No raw materials yet. Add your first one above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showAddModal && (
        <AddRawMaterialModal
          onClose={() => setShowAddModal(false)}
          onSaved={() => {
            setShowAddModal(false);
            loadMaterials();
          }}
        />
      )}

      {editingMaterial && (
        <AddRawMaterialModal
          material={editingMaterial}
          onClose={() => setEditingMaterial(null)}
          onSaved={() => {
            setEditingMaterial(null);
            loadMaterials();
          }}
        />
      )}

      {movementMaterial && (
        <MovementModal
          material={movementMaterial}
          onClose={() => setMovementMaterial(null)}
          onSaved={() => {
            setMovementMaterial(null);
            loadMaterials();
          }}
        />
      )}
    </div>
  );
}
