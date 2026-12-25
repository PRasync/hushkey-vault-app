import React, { useEffect, useState } from "react";
import { Check, Loader2, Trash2 } from "lucide-react";
import { useCategoryStore } from "../stores/categoryStore";
import { ask, toastError } from "../stores/feedback";
import { useItemStore } from "../stores/itemStore";
import type { Category } from "../../types";
import { IconButton } from "../components/ui/IconButton";
import { ListSkeleton } from "../components/ui/Skeleton";
import { PageHeader } from "../components/ui/PageHeader";

// The class is what is saved with the category
const COLORS = [
  ["bg-purple-500", "Purple"], ["bg-blue-500", "Blue"], ["bg-green-500", "Green"], ["bg-red-500", "Red"],
  ["bg-yellow-500", "Yellow"], ["bg-pink-500", "Pink"], ["bg-indigo-500", "Indigo"], ["bg-orange-500", "Orange"],
  ["bg-teal-500", "Teal"], ["bg-cyan-500", "Cyan"],
];

const CategoriesSettings: React.FC = () => {
  const { categories, loadCategories, addCategory, deleteCategory } = useCategoryStore();
  const items = useItemStore((state) => state.items);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0][0]);
  const [error, setError] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  useEffect(() => {
    void loadCategories().finally(() => setReady(true));
    void useItemStore.getState().loadItems();
  }, [loadCategories]);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = name.trim();
    const exists = categories.some((category) => category.name.toLowerCase() === text.toLowerCase());
    if (!text || exists) {
      setError(text ? "You have this category already" : "Give the category a name");
      document.getElementById("category-name")?.focus();
      return;
    }
    setIsAdding(true);
    try {
      await addCategory(text, color);
      setName("");
    } catch (problem) {
      console.error("Add category:", problem);
      toastError("The category was not saved. Check your connection and try again.");
    } finally {
      setIsAdding(false);
    }
  };

  const countOf = (category: Category) => items.filter((item) => item.categoryId === category.id).length;

  const remove = async (category: Category) => {
    const count = countOf(category);
    const sure = await ask({
      title: `Delete “${category.name}”?`,
      message: count === 0 ? "No item uses it." : `${count === 1 ? "1 item stays" : `${count} items stay`}, without a category.`,
      confirmText: "Delete",
    });
    if (!sure) return;
    try {
      await deleteCategory(category.id);
    } catch (problem) {
      console.error("Delete category:", problem);
      toastError("The category was not deleted. Check your connection and try again.");
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <PageHeader title="Categories" backTo="/settings" backLabel="Settings" />

      <form onSubmit={add} noValidate className="p-5 bg-gray-900 border border-gray-800 rounded-2xl space-y-5">
        <div>
          <label htmlFor="category-name" className="block mb-1.5 text-sm font-medium text-gray-200">New category</label>
          <input
            id="category-name"
            value={name}
            onChange={(event) => { setName(event.target.value); setError(""); }}
            placeholder="Work, Bills, Travel"
            maxLength={50}
            aria-invalid={!!error}
            aria-describedby={error ? "category-error" : undefined}
            className="w-full bg-gray-950 border border-gray-700 aria-[invalid=true]:border-red-500 rounded-xl px-3 py-2.5 text-white placeholder-gray-400 focus:border-primary-500 outline-none"
          />
          {error && <p id="category-error" role="alert" className="mt-1.5 text-sm text-red-400">{error}</p>}
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-gray-200">Colour</legend>
          <div className="flex flex-wrap gap-3">
            {COLORS.map(([className, label]) => (
              <button
                key={className}
                type="button"
                aria-label={label}
                aria-pressed={color === className}
                onClick={() => setColor(className)}
                className={`tap w-8 h-8 rounded-full flex items-center justify-center ${className} ${color === className ? "ring-2 ring-white ring-offset-2 ring-offset-gray-900" : ""}`}
              >
                {color === className && <Check size={18} className="text-gray-950" />}
              </button>
            ))}
          </div>
        </fieldset>
        <button type="submit" disabled={isAdding} className="tap h-9 px-4 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-medium inline-flex items-center gap-2 disabled:opacity-70 transition-colors">
          {isAdding && <Loader2 size={18} className="animate-spin" />} Add
        </button>
      </form>

      {!ready && categories.length === 0 ? (
        <ListSkeleton rows={3} />
      ) : categories.length === 0 ? (
        <p className="px-1 text-gray-400">You have no categories yet.</p>
      ) : (
        <ul className="bg-gray-900 border border-gray-800 rounded-2xl divide-y divide-gray-800">
          {categories.map((category) => {
            const count = countOf(category);
            return (
              <li key={category.id} className="flex items-center gap-4 pl-5 pr-3 py-3">
                <span className={`w-4 h-4 rounded-full shrink-0 ${category.color}`} aria-hidden="true" />
                <span className="flex-1 min-w-0">
                  <span className="block font-medium text-white break-words">{category.name}</span>
                  <span className="block text-sm text-gray-400">{count === 1 ? "1 item" : `${count} items`}</span>
                </span>
                <IconButton label={`Delete ${category.name}`} onClick={() => void remove(category)}><Trash2 size={18} /></IconButton>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default CategoriesSettings;
