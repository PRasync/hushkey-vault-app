import { toast, toastError } from "../stores/feedback";
import { useItemStore } from "../stores/itemStore";
import type { Item } from "../../types";

/** In the lists of the app. Archived items show only in Archive and Guardian. */
export const isListed = (item: Item) => !item.deletedAt && !item.archivedAt;

async function change(item: Pick<Item, "id">, archivedAt: string | null, done: string) {
  try {
    await useItemStore.getState().updateItem(item.id, { archivedAt });
    toast(done);
  } catch (error) {
    console.error("Archive:", error);
    toastError("That did not work. Please try again.");
  }
}

// The date is part of the encrypted item, so the server does not see it
export const moveToArchive = (item: Pick<Item, "id">) =>
  change(item, new Date().toISOString(), "Moved to Archive");
export const putBack = (item: Pick<Item, "id">) => change(item, null, "Back in your items");
