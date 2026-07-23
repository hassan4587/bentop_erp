import { useState, useMemo } from "react";
import { recordMovement } from "../lib/rawMaterials";

export default function MovementModal({ material, onClose, onSaved }) {
  const [type, setType] = useState("PURCHASE");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const exceedsStock = useMemo(() => {
    if (type !== "CONSUMPTION") return false;
    const q = Number(quantity);
    if (!quantity || isNaN(q)) return false;
    return q > material.currentStock;
  }, [type, quantity, material.currentStock]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      await recordMovement(material.id, {
        type,
        quantity: Number(quantity),
        note,
      });
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to record movement");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-lg shadow-lg p-6 w-full max-w-md"
      >
        <h2 className="text-lg font-bold mb-1 text-gray-800">
          Record Stock Movement
        </h2>
        <p className="text-sm text-gray-500 mb-4">
          {material.name} ({material.unit}) — currently {material.currentStock}{" "}
          {material.unit} in stock
        </p>

        {error && (
          <div className="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">
            {error}
          </div>
        )}

        <label className="block mb-1 text-sm font-medium text-gray-700">
          Type
        </label>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="w-full mb-4 px-3 py-2 border border-gray-300 rounded-md"
        >
          <option value="PURCHASE">Purchase (stock in)</option>
          <option value="CONSUMPTION">Consumption (stock out)</option>
        </select>

        <label className="block mb-1 text-sm font-medium text-gray-700">
          Quantity ({material.unit})
        </label>
        <input
          type="number"
          min="0.01"
          step="any"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          required
          className={`w-full px-3 py-2 border rounded-md ${
            exceedsStock
              ? "border-red-400 focus:outline-red-400"
              : "border-gray-300"
          }`}
        />

        {exceedsStock && (
          <p className="mt-2 text-sm text-red-600">
            Only {material.currentStock} {material.unit} available — cannot
            consume {quantity} {material.unit}.
          </p>
        )}

        <label className="block mt-4 mb-1 text-sm font-medium text-gray-700">
          Note (optional)
        </label>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="w-full mb-6 px-3 py-2 border border-gray-300 rounded-md"
        />

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md text-gray-600 hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || exceedsStock}
            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? "Saving..." : "Record"}
          </button>
        </div>
      </form>
    </div>
  );
}
