import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { getProduct, addBomItem, removeBomItem } from "../lib/product.js";
import { getRawMaterials } from "../lib/rawMaterials";
import { createBatch, getBatchHistory } from "../lib/productionBatches";

export default function ProductDetail() {
  const { id } = useParams();
  const productId = Number(id);

  const [product, setProduct] = useState(null);
  const [rawMaterials, setRawMaterials] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // BOM form state
  const [selectedRawMaterial, setSelectedRawMaterial] = useState("");
  const [quantityPerUnit, setQuantityPerUnit] = useState("");
  const [bomError, setBomError] = useState("");

  // Production batch form state
  const [batchQuantity, setBatchQuantity] = useState("");
  const [batchNote, setBatchNote] = useState("");
  const [batchError, setBatchError] = useState("");
  const [batchShortages, setBatchShortages] = useState(null);
  const [batchSubmitting, setBatchSubmitting] = useState(false);

  useEffect(() => {
    loadAll();
  }, [productId]);

  async function loadAll() {
    try {
      setLoading(true);
      const [productData, materialsData, batchesData] = await Promise.all([
        getProduct(productId),
        getRawMaterials(),
        getBatchHistory(productId),
      ]);
      setProduct(productData);
      setRawMaterials(materialsData);
      setBatches(batchesData);
    } catch {
      setError("Failed to load product");
    } finally {
      setLoading(false);
    }
  }

  async function handleAddBomItem(e) {
    e.preventDefault();
    setBomError("");
    try {
      await addBomItem(productId, {
        rawMaterialId: Number(selectedRawMaterial),
        quantityPerUnit: Number(quantityPerUnit),
      });
      setSelectedRawMaterial("");
      setQuantityPerUnit("");
      loadAll();
    } catch (err) {
      setBomError(err.response?.data?.error || "Failed to add ingredient");
    }
  }

  async function handleRemoveBomItem(rawMaterialId) {
    if (!confirm("Remove this ingredient from the recipe?")) return;
    try {
      await removeBomItem(productId, rawMaterialId);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.error || "Failed to remove ingredient");
    }
  }

  async function handleCreateBatch(e) {
    e.preventDefault();
    setBatchError("");
    setBatchShortages(null);
    setBatchSubmitting(true);
    try {
      await createBatch({
        productId,
        quantity: Number(batchQuantity),
        note: batchNote,
      });
      setBatchQuantity("");
      setBatchNote("");
      loadAll();
    } catch (err) {
      setBatchError(err.response?.data?.error || "Failed to create batch");
      setBatchShortages(err.response?.data?.shortages || null);
    } finally {
      setBatchSubmitting(false);
    }
  }

  if (loading) return <div className="p-8">Loading...</div>;
  if (error) return <div className="p-8 text-red-600">{error}</div>;
  if (!product) return null;

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <Link
        to="/products"
        className="text-sm text-blue-600 hover:underline mb-4 inline-block"
      >
        &larr; Back to Products
      </Link>

      <h1 className="text-2xl font-bold text-gray-800 mb-1">{product.name}</h1>
      <p className="text-gray-500 mb-8">
        {product.currentStock} {product.unit} currently in stock
      </p>

      {/* Recipe (BOM) section */}
      <div className="bg-white rounded-lg shadow p-6 mb-8">
        <h2 className="text-lg font-bold text-gray-800 mb-4">Recipe</h2>

        {product.bomItems.length === 0 && (
          <p className="text-gray-400 mb-4">No ingredients defined yet.</p>
        )}

        {product.bomItems.length > 0 && (
          <table className="w-full text-left mb-4">
            <thead>
              <tr className="border-b">
                <th className="py-2 text-sm font-semibold text-gray-600">
                  Raw Material
                </th>
                <th className="py-2 text-sm font-semibold text-gray-600">
                  Qty per unit
                </th>
                <th className="py-2 text-sm font-semibold text-gray-600"></th>
              </tr>
            </thead>
            <tbody>
              {product.bomItems.map((item) => (
                <tr key={item.rawMaterialId} className="border-b last:border-0">
                  <td className="py-2">{item.rawMaterial.name}</td>
                  <td className="py-2">
                    {item.quantityPerUnit} {item.rawMaterial.unit}
                  </td>
                  <td className="py-2 text-right">
                    <button
                      onClick={() => handleRemoveBomItem(item.rawMaterialId)}
                      className="text-sm text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <form
          onSubmit={handleAddBomItem}
          className="flex gap-2 items-end border-t pt-4"
        >
          <div className="flex-1">
            <label className="block mb-1 text-sm font-medium text-gray-700">
              Raw Material
            </label>
            <select
              value={selectedRawMaterial}
              onChange={(e) => setSelectedRawMaterial(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="">Select...</option>
              {rawMaterials.map((rm) => (
                <option key={rm.id} value={rm.id}>
                  {rm.name} ({rm.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="w-40">
            <label className="block mb-1 text-sm font-medium text-gray-700">
              Qty per unit
            </label>
            <input
              type="number"
              min="0.001"
              step="any"
              value={quantityPerUnit}
              onChange={(e) => setQuantityPerUnit(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          <button
            type="submit"
            className="bg-gray-800 text-white px-4 py-2 rounded-md hover:bg-gray-900"
          >
            Add
          </button>
        </form>
        {bomError && <p className="mt-2 text-sm text-red-600">{bomError}</p>}
      </div>

      {/* Production batch section */}
      <div className="bg-white rounded-lg shadow p-6 mb-8">
        <h2 className="text-lg font-bold text-gray-800 mb-4">
          Run a Production Batch
        </h2>

        {product.bomItems.length === 0 ? (
          <p className="text-gray-400">
            Define a recipe above before running a production batch.
          </p>
        ) : (
          <form onSubmit={handleCreateBatch} className="flex gap-2 items-end">
            <div className="w-40">
              <label htmlFor="batch-quantity" className="block mb-1 text-sm font-medium text-gray-700">
                Quantity ({product.unit})
              </label>
              <input
                type="number"
                id="batch-quantity"
                min="0.01"
                step="any"
                value={batchQuantity}
                onChange={(e) => setBatchQuantity(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
            <div className="flex-1">
              <label className="block mb-1 text-sm font-medium text-gray-700">
                Note (optional)
              </label>
              <input
                value={batchNote}
                onChange={(e) => setBatchNote(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={batchSubmitting}
              className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 disabled:opacity-50"
            >
              {batchSubmitting ? "Producing..." : "Produce"}
            </button>
          </form>
        )}

        {batchError && (
          <div className="mt-3 text-sm text-red-600 bg-red-50 p-3 rounded">
            <p className="font-medium">{batchError}</p>
            {batchShortages && (
              <ul className="mt-2 list-disc list-inside">
                {batchShortages.map((s, i) => (
                  <li key={i}>
                    {s.rawMaterial}: need {s.required} {s.unit}, only{" "}
                    {s.available} {s.unit} available
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Batch history */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-bold text-gray-800 mb-4">Batch History</h2>
        {batches.length === 0 ? (
          <p className="text-gray-400">No batches produced yet.</p>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="border-b">
                <th className="py-2 text-sm font-semibold text-gray-600">
                  Date
                </th>
                <th className="py-2 text-sm font-semibold text-gray-600">
                  Quantity
                </th>
                <th className="py-2 text-sm font-semibold text-gray-600">
                  Note
                </th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id} className="border-b last:border-0">
                  <td className="py-2">
                    {new Date(b.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2">
                    {b.quantity} {product.unit}
                  </td>
                  <td className="py-2 text-gray-500">{b.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
