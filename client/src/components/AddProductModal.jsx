import { useState } from "react";
import { createProduct, updateProduct } from "../lib/product.js";

export default function AddProductModal({ product, onClose, onSaved }) {
  const isEditing = Boolean(product);
  const [name, setName] = useState(product?.name || "");
  const [unit, setUnit] = useState(product?.unit || "");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (isEditing) await updateProduct(product.id, { name, unit });
      else await createProduct({ name, unit });
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save");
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
        <h2 className="text-lg font-bold mb-4 text-gray-800">
          {isEditing ? "Edit Product" : "Add Product"}
        </h2>

        {error && (
          <div className="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">
            {error}
          </div>
        )}

        <label className="block mb-1 text-sm font-medium text-gray-700">
          Name
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="w-full mb-4 px-3 py-2 border border-gray-300 rounded-md"
        />

        <label className="block mb-1 text-sm font-medium text-gray-700">
          Unit (e.g. bottle, carton)
        </label>
        <input
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          required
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
            disabled={submitting}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
