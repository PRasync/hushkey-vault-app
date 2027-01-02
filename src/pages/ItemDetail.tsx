import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, Edit2, File, Files, FolderInput, Paperclip, Plus, Share2, Trash2 } from "lucide-react";
import AttachmentsService from "../services/attachmentsService";
import SyncService from "../services/syncService";
import { useAttachments } from "../hooks/useAttachments";
import { useUnsavedChanges } from "../hooks/useUnsavedChanges";
import { useAuthStore } from "../stores/auth";
import { ask, toast, toastError } from "../stores/feedback";
import { useItemStore } from "../stores/itemStore";
import { useVaultStore } from "../stores/vaultStore";
import { moveToArchive, putBack } from "../utils/archive";
import { formatDate } from "../utils/dateUtils";
import { Item, ItemType } from "../../types";
import { FileAttachments } from "../components/FileAttachments";
import { FieldError, errorProps, ItemForm } from "../components/item/ItemForm";
import { ItemView } from "../components/item/ItemView";
import { cleanOwnFields } from "../utils/ownFields";
import { fieldId, findErrors } from "../components/item/fields";
import { ItemTypeIcon, typeColor, typeInText, typeLabel } from "../components/itemTypes";
import MoveToVaultModal from "../components/MoveToVaultModal";
import ShareModal from "../components/ShareModal";
import { SiteIcon } from "../components/SiteIcon";
import { Button } from "../components/ui/Button";
import { FieldGroup, NameField } from "../components/ui/FieldGroup";
import { IconButton } from "../components/ui/IconButton";
import { Menu } from "../components/ui/Menu";
import { Notice } from "../components/ui/Notice";
import { BackLink } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { Tile } from "../components/ui/Tile";
import { cardClass } from "../components/ui/styles";

const DAY = 24 * 60 * 60 * 1000;
const panelClass = `${cardClass} p-5 md:p-6`;

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

/** What a duplicate starts with */
const copyOf = ({ id: _id, lastUpdated: _changed, archivedAt: _archived, deletedAt: _deleted, ...rest }: Item): Partial<Item> =>
  clone({ ...rest, name: `${rest.name} (copy)` });

/** "Change this password in 3 days." when the chosen time is over, or almost */
function passwordReminder({ data, lastUpdated }: Partial<Item>): string | null {
  const interval = data?.passwordExpiryInterval;
  const since = data?.passwordLastModified || lastUpdated;
  if (!interval || !since) return null;
  const left = Math.ceil((new Date(since).getTime() + interval * DAY - Date.now()) / DAY);
  if (left > 7) return null;
  return left > 0 ? `Change this password in ${left} ${left === 1 ? "day" : "days"}.` : "It is time to change this password.";
}

/** Files of an item that is not saved yet. They are uploaded with it. */
const NewFiles: React.FC<{ files: File[]; onChange: (files: File[]) => void }> = ({ files, onChange }) => {
  const input = useRef<HTMLInputElement>(null);

  const add = (list: FileList | null) => {
    const chosen = [...(list ?? [])];
    const valid = chosen.filter(
      (file) => AttachmentsService.isFileTypeAllowed(file.type) && AttachmentsService.isFileSizeValid(file.size)
    );
    if (valid.length < chosen.length) {
      toastError(`Some files were not added. Use common file types up to ${AttachmentsService.getMaxFileSize() / 1024 / 1024} MB.`);
    }
    onChange([...files, ...valid]);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-body-strong text-ink">Attachments</h2>
        <IconButton label="Add files" onClick={() => input.current?.click()}><Plus size={20} /></IconButton>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => {
          add(event.target.files);
          event.target.value = "";
        }}
      />
      <button type="button" onClick={() => input.current?.click()} className="hk-drop">
        <File size={26} className="text-acc" />
        <b>Choose files</b>
        <span className="text-label">Encrypted before upload</span>
      </button>
      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((file, index) => (
            <li key={index} className="flex items-center gap-3 pl-3 pr-1 py-1.5 bg-soft rounded-control">
              <Paperclip size={16} className="text-dim shrink-0" />
              <span className="flex-1 min-w-0 truncate text-body text-ink">{file.name}</span>
              <IconButton label={`Remove ${file.name}`} onClick={() => onChange(files.filter((_, i) => i !== index))}>
                <Trash2 size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const ItemDetail: React.FC<{ isNew?: boolean }> = ({ isNew = false }) => {
  const { itemId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { items, categories, getItem, createItem, updateItem, deleteItem, loadCategories } = useItemStore();
  const { vaults, loadVaults } = useVaultStore();
  const { user, masterKey } = useAuthStore();
  const { attachments, refresh: refreshAttachments } = useAttachments(itemId || "");

  const [item, setItem] = useState<Partial<Item> | null>(null);
  /** The item as it was saved last. Something else on the screen means: not saved. */
  const [saved, setSaved] = useState("");
  const [isEditing, setIsEditing] = useState(isNew);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [filesToDelete, setFilesToDelete] = useState<string[]>([]);
  const [isSharing, setIsSharing] = useState(false);
  const [isMoving, setIsMoving] = useState(false);

  const isDirty =
    isEditing && !!item && (JSON.stringify(item) !== saved || newFiles.length > 0 || filesToDelete.length > 0);
  const { release, confirmDiscard } = useUnsavedChanges(isDirty);

  const start = (next: Partial<Item>) => {
    setItem(next);
    setSaved(JSON.stringify(next));
    setErrors({});
    setNewFiles([]);
    setFilesToDelete([]);
  };

  useEffect(() => {
    void loadVaults();
    void loadCategories();
  }, [loadVaults, loadCategories]);

  useEffect(() => {
    const copyId = isNew ? searchParams.get("copy") : null;
    if (isNew && !copyId) {
      start({
        type: (searchParams.get("type") as ItemType) || ItemType.LOGIN,
        vaultId: searchParams.get("vault") || "",
        categoryId: "",
        name: "",
        data: {} as Item["data"],
      });
      setIsEditing(true);
      return;
    }
    let active = true;
    getItem(copyId ?? itemId!).then((found) => {
      if (!active) return;
      if (!found) {
        toastError("This item is not here any more.");
        navigate("/items", { replace: true });
        return;
      }
      start(copyId ? copyOf(found) : clone(found));
      setIsEditing(isNew || !!(location.state as { isEditing?: boolean } | null)?.isEditing);
    });
    return () => { active = false; };
    // Not again while the user types, for example when the vaults arrive
  }, [itemId, isNew]);

  // Changed somewhere else, for example by a sync
  const stored = items.find(({ id }) => id === itemId);
  useEffect(() => {
    if (stored && !isEditing && item) start(clone(stored));
  }, [stored]);

  // A new item goes into the first vault, until another one is chosen
  const firstVault = vaults.find(({ deletedAt }) => !deletedAt)?.id;
  useEffect(() => {
    if (!isNew || !item || item.vaultId || !firstVault) return;
    const add = (json: Partial<Item>) => ({ ...json, vaultId: firstVault });
    setSaved(JSON.stringify(add(JSON.parse(saved))));
    setItem(add(item));
  }, [isNew, item, firstVault]);

  if (!item) return <Skeleton title rows={4} />;

  const change = (next: Partial<Item>, key: string) => {
    setItem((before) => ({ ...before, ...next }));
    setErrors(({ [key]: _, ...others }) => others);
  };
  const changeData = (key: string, value: unknown) => {
    setItem((before) => ({ ...before, data: { ...before!.data, [key]: value } as Item["data"] }));
    setErrors(({ [key]: _, ...others }) => others);
  };

  const goBack = async () => {
    if (!(await confirmDiscard())) return;
    await release();
    // Opened from a link or after a refresh: there is nothing to go back to
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate("/items", { replace: true });
  };

  const cancel = async () => {
    if (isNew) return goBack();
    if (!(await confirmDiscard())) return;
    start(JSON.parse(saved));
    setIsEditing(false);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const found = findErrors(item);
    setErrors(found);
    const [first] = Object.keys(found);
    if (first) {
      document.getElementById(fieldId(first))?.focus();
      return;
    }

    const before = JSON.parse(saved) as Partial<Item>;
    const data = { ...item.data, ownFields: cleanOwnFields(item.data) } as Item["data"];
    if (data.password && (isNew || data.password !== before.data?.password)) {
      data.passwordLastModified = new Date().toISOString();
    }
    const next = { ...item, name: item.name!.trim(), data, faviconData: undefined }; // older versions kept a link there

    setIsSaving(true);
    try {
      if (isNew) {
        const created = await createItem(item.vaultId!, { ...next, isFavorite: false });
        if (newFiles.length > 0 && user && masterKey) {
          // The server refuses files for an item it does not have yet
          await SyncService.processSyncQueue();
          const failed: string[] = [];
          for (const file of newFiles) {
            await AttachmentsService.uploadFile(file, created.id, user.id, masterKey).catch(() => failed.push(file.name));
          }
          if (failed.length > 0) toastError(`The item is saved, but not these files: ${failed.join(", ")}`);
        }
        await release();
        navigate(`/items/${created.id}`, { replace: true });
      } else {
        await updateItem(itemId!, next);
        const failed: string[] = [];
        for (const id of filesToDelete) {
          await AttachmentsService.deleteFile(id).catch(() => failed.push(id));
        }
        if (filesToDelete.length > 0) void refreshAttachments();
        if (failed.length > 0) toastError(`The item is saved, but ${failed.length} files were not deleted.`);
        start(next);
        setIsEditing(false);
      }
      toast("Saved");
    } catch (error) {
      console.error("Failed to save item:", error);
      toastError("The item was not saved. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const remove = async () => {
    const sure = await ask({
      title: `Delete “${item.name}”?`,
      message: "The item moves to Trash. You can restore it from there.",
      confirmText: "Move to Trash",
      type: "warning",
    });
    if (!sure) return;
    try {
      await deleteItem(itemId!);
      toast("Moved to Trash");
      navigate("/items", { replace: true });
    } catch (error) {
      console.error("Failed to delete item:", error);
      toastError("The item was not deleted. Please try again.");
    }
  };

  const move = async (vaultId: string) => {
    try {
      await updateItem(itemId!, { vaultId });
      setIsMoving(false);
      toast(`Moved to ${vaults.find(({ id }) => id === vaultId)?.name}`);
    } catch (error) {
      console.error("Failed to move item:", error);
      toastError("The item was not moved. Please try again.");
    }
  };

  const duplicate = () =>
    // Only the id: the browser keeps its history, also when the vault is locked
    navigate(`/items/new?type=${item.type}&copy=${itemId}`);

  const site = item.type === ItemType.LOGIN ? item.data?.url : item.type === ItemType.BANK ? item.data?.website : undefined;
  const tile = (
    <Tile
      size="large"
      color={typeColor(item.type)}
      icon={<SiteIcon url={site} fallback={<ItemTypeIcon type={item.type} size={29} />} />}
    />
  );
  const vault = vaults.find(({ id }) => id === item.vaultId);
  const category = categories.find(({ id }) => id === item.categoryId);
  const openVaults = vaults.filter(({ deletedAt }) => !deletedAt);

  const files = itemId && (
    <FileAttachments
      itemId={itemId}
      itemType={item.type!}
      attachments={attachments}
      onAttachmentsChange={refreshAttachments}
      isEditing={isEditing}
      pendingDeleteIds={filesToDelete}
      onPendingDeletesChange={setFilesToDelete}
    />
  );

  // --- New, or edit ---

  if (isEditing) {
    return (
      <form onSubmit={save} noValidate autoComplete="off" className="max-w-5xl mx-auto">
        {/* Stays in view, so that Save is always one tap away */}
        <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] md:top-0 z-10 -mx-[18px] px-[18px] md:-mx-1 md:px-1 -mt-4 md:-mt-6 py-3 mb-4 flex items-center gap-2 bg-panel">
          <h1 className="mr-auto text-window-title text-ink truncate">
            {isNew ? `New ${typeInText(item.type)}` : "Edit"}
          </h1>
          <Button variant="ghost" onClick={cancel} disabled={isSaving}>
            Cancel
          </Button>
          <Button variant="primary" busy={isSaving} type="submit">
            Save
          </Button>
        </div>

        <p role="alert" className="sr-only">
          {Object.keys(errors).length > 0 && `Not saved. ${Object.values(errors).join(". ")}`}
        </p>

        <div className="grid lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 space-y-5">
            <div className="flex items-center gap-4">
              {tile}
              <div className="flex-1 min-w-0">
                <NameField
                  {...errorProps(fieldId("name"), errors.name)}
                  value={item.name ?? ""}
                  onChange={(event) => change({ name: event.target.value }, "name")}
                  placeholder={item.type === ItemType.LOGIN ? "For example Netflix" : "Name it"}
                  autoFocus={isNew && window.matchMedia("(min-width: 768px)").matches}
                />
                <FieldError id={fieldId("name")} text={errors.name} />
              </div>
            </div>

            <ItemForm item={item} errors={errors} onChange={changeData} />

            {item.type !== ItemType.NOTE && (
              <FieldGroup>
                <label htmlFor={fieldId("notes")} className="hk-field">
                  <span>Notes</span>
                  <textarea
                    id={fieldId("notes")}
                    rows={3}
                    value={item.notes ?? ""}
                    onChange={(event) => change({ notes: event.target.value }, "notes")}
                    className="focus-visible:!shadow-none"
                  />
                </label>
              </FieldGroup>
            )}
          </div>

          <div className="space-y-4">
            <FieldGroup>
              <label htmlFor={fieldId("vaultId")} className={`hk-field ${errors.vaultId ? "hk-field-bad" : ""}`}>
                <span>Vault</span>
                <select
                  {...errorProps(fieldId("vaultId"), errors.vaultId)}
                  value={item.vaultId ?? ""}
                  onChange={(event) => change({ vaultId: event.target.value }, "vaultId")}
                  className="focus-visible:!shadow-none"
                >
                  {openVaults.length === 0 && <option value="">No vault yet</option>}
                  {openVaults.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
                {openVaults.length === 0
                  ? <p className="mt-1.5 text-label text-lamp"><Link to="/vaults" className="underline">Make a vault</Link> first.</p>
                  : <FieldError id={fieldId("vaultId")} text={errors.vaultId} />}
              </label>

              {categories.length > 0 && (
                <label htmlFor={fieldId("categoryId")} className="hk-field">
                  <span>Category</span>
                  <select
                    id={fieldId("categoryId")}
                    value={item.categoryId ?? ""}
                    onChange={(event) => change({ categoryId: event.target.value }, "categoryId")}
                    className="focus-visible:!shadow-none"
                  >
                    <option value="">None</option>
                    {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </select>
                </label>
              )}
            </FieldGroup>

            <div className={panelClass}>{files || <NewFiles files={newFiles} onChange={setNewFiles} />}</div>
          </div>
        </div>
      </form>
    );
  }

  // --- View ---

  const reminder = passwordReminder(item);
  const facts: [string, React.ReactNode][] = [
    ["Vault", vault && <Link to={`/items?vault=${vault.id}`} className="tap text-acc hover:underline">{vault.name}</Link>],
    ["Category", category && (
      <span className="inline-flex items-center gap-2">
        <span className={`w-2 h-2 rounded-full ${category.color}`} aria-hidden="true" /> {category.name}
      </span>
    )],
    ["Changed", formatDate(item.lastUpdated)],
    ["Password set", item.data?.passwordLastModified && formatDate(item.data.passwordLastModified)],
  ];

  return (
    <div className="max-w-5xl mx-auto">
      <ShareModal isOpen={isSharing} onClose={() => setIsSharing(false)} item={item as Item} type="item" />
      <MoveToVaultModal isOpen={isMoving} onClose={() => setIsMoving(false)} onMove={move} currentVaultId={item.vaultId || ""} vaults={openVaults} />

      <div className="flex items-center gap-2 mb-4">
        <span className="mr-auto"><BackLink onClick={goBack}>Back</BackLink></span>
        <Button onClick={() => setIsEditing(true)}>
          <Edit2 size={16} /> Edit
        </Button>
        <Menu
          label="More options"
          options={[
            { label: "Share", icon: Share2, onSelect: () => setIsSharing(true) },
            { label: "Duplicate", icon: Files, onSelect: duplicate },
            openVaults.length > 1 && { label: "Move to another vault", icon: FolderInput, onSelect: () => setIsMoving(true) },
            item.archivedAt
              ? { label: "Put back", icon: ArchiveRestore, onSelect: () => void putBack(item as Item) }
              : { label: "Archive", icon: Archive, onSelect: () => void moveToArchive(item as Item) },
            { label: "Delete", icon: Trash2, danger: true, onSelect: () => void remove() },
          ]}
        />
      </div>

      {item.archivedAt && (
        <div className={`${cardClass} mb-4 pl-4 pr-3 py-2.5 flex items-center gap-3 text-ink`}>
          <Archive size={18} className="shrink-0 text-dim" />
          <span className="flex-1 text-body">In the archive since {formatDate(item.archivedAt)}</span>
          <Button onClick={() => void putBack(item as Item)}>
            Put back
          </Button>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 space-y-5">
          <div className="flex items-center gap-4">
            {tile}
            <div className="min-w-0">
              <h1 className="text-item-title text-ink break-words">{item.name}</h1>
              <p className="mt-0.5 text-label text-dim">{typeLabel(item.type)}</p>
            </div>
          </div>

          {reminder && (
            <Notice action="Edit password" onAction={() => setIsEditing(true)}>
              {reminder}
            </Notice>
          )}

          <ItemView item={item as Item} />
        </div>

        <div className="space-y-4">
          <dl className={`space-y-3 ${panelClass}`}>
            {facts.map(([name, value]) => value && (
              <div key={name} className="flex items-baseline justify-between gap-4">
                <dt className="text-label text-dim">{name}</dt>
                <dd className="text-right text-body text-ink break-words min-w-0">{value}</dd>
              </div>
            ))}
          </dl>
          {(attachments.length > 0 || item.type === ItemType.FILE) && <div className={panelClass}>{files}</div>}
        </div>
      </div>
    </div>
  );
};

export default ItemDetail;
