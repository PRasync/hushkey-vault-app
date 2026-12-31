import React, { useEffect, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { useCategoryStore } from "../stores/categoryStore";
import { ask, toastError } from "../stores/feedback";
import { useItemStore } from "../stores/itemStore";
import type { Category } from "../../types";
import { EmptyState } from "../components/ui/EmptyState";
import { IconButton } from "../components/ui/IconButton";
import { Skeleton } from "../components/ui/Skeleton";
import { PageHeader } from "../components/ui/PageHeader";
import { Button } from "../components/ui/Button";
import { cardClass, inputClass, labelClass } from "../components/ui/styles";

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
    <div className="max-w-[var(--size-page)] mx-auto space-y-6">
      <PageHeader title="Categories" backTo="/settings" backLabel="Settings" />

      <form onSubmit={add} noValidate className={`${cardClass} p-5 space-y-5`}>
        <div>
          <label htmlFor="category-name" className={labelClass}>New category</label>
          <input
            id="category-name"
            value={name}
            onChange={(event) => { setName(event.target.value); setError(""); }}
            placeholder="Work, Bills, Travel"
            maxLength={50}
            aria-invalid={!!error}
            aria-describedby={error ? "category-error" : undefined}
            className={inputClass}
          />
          {error && <p id="category-error" role="alert" className="mt-1.5 text-label text-fix">{error}</p>}
        </div>
        <fieldset>
          <legend className={labelClass}>Colour</legend>
          <div className="flex flex-wrap gap-3">
            {COLORS.map(([className, label]) => (
              <button
                key={className}
                type="button"
                aria-label={label}
                aria-pressed={color === className}
                onClick={() => setColor(className)}
                className={`tap w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${className} ${
                  color === className ? "ring-2 ring-ink ring-offset-2 ring-offset-panel" : ""
                }`}
              >
                {color === className && <Check size={16} strokeWidth={2.6} className="text-white" />}
              </button>
            ))}
          </div>
        </fieldset>
        <Button variant="primary" busy={isAdding} type="submit">
          Add
        </Button>
      </form>

      {!ready && categories.length === 0 ? (
        <Skeleton rows={3} />
      ) : categories.length === 0 ? (
        <EmptyState title="No categories yet">
          Categories help group your items.
        </EmptyState>
      ) : (
        <ul className={`${cardClass} divide-y divide-divider overflow-hidden`}>
          {categories.map((category) => {
            const count = countOf(category);
            return (
              <li key={category.id} className="flex items-center gap-4 pl-5 pr-3 py-3">
                <span className={`w-4 h-4 rounded-full shrink-0 ${category.color}`} aria-hidden="true" />
                <span className="flex-1 min-w-0">
                  <span className="block text-body-strong text-ink break-words">{category.name}</span>
                  <span className="block text-label text-dim">{count === 1 ? "1 item" : `${count} items`}</span>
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
