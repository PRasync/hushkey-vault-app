import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle } from "lucide-react";
import { toastError } from "../stores/feedback";
import { useItemStore } from "../stores/itemStore";
import { supabase } from "../supabaseClient";
import { Button } from "./ui/Button";
import { Dialog, DialogHeader } from "./ui/Dialog";
import { Skeleton } from "./ui/Skeleton";
import { Tabs } from "./ui/Tabs";
import { cardClass } from "./ui/styles";

type Filter = "open" | "resolved" | "all";

const describe = ({ finding_type: type, details }: any) =>
  type === "weak" ? "Weak password"
  : type === "reused" ? `Same password on ${details?.reused_count ?? "more"} items`
  : type === "compromised" ? (details?.breach_count ? `Seen ${details.breach_count.toLocaleString()} times in leaks` : "Seen in a leak")
  : "Needs a look";

/** What the scans found. A finding goes away when it is fixed or hidden. */
export const FindingsManager: React.FC<{ userId: string; onClose: () => void }> = ({ userId, onClose }) => {
  const items = useItemStore((state) => state.items);
  const [findings, setFindings] = useState<any[] | null>(null);
  const [filter, setFilter] = useState<Filter>("open");

  useEffect(() => {
    let active = true;
    const load = async () => {
      let query = supabase.from("guardian_findings").select("*").eq("user_id", userId);
      if (filter === "open") query = query.eq("resolved", false).eq("obsolete", false);
      if (filter === "resolved") query = query.eq("resolved", true);
      const { data, error } = await query.order("created_at", { ascending: false });
      if (error) throw error;
      if (active) setFindings(data ?? []);
    };
    setFindings(null);
    load().catch((error) => {
      console.error("Findings:", error);
      if (active) setFindings([]);
      toastError("The findings cannot be loaded. Check your connection.");
    });
    return () => { active = false; };
  }, [userId, filter]);

  const hide = async (id: string) => {
    const { error } = await supabase
      .from("guardian_findings")
      .update({ resolved: true, resolved_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return toastError("This did not work. Check your connection and try again.");
    setFindings((all) => all!.flatMap((finding) =>
      finding.id !== id ? [finding] : filter === "open" ? [] : [{ ...finding, resolved: true }]));
  };

  return (
    <Dialog side label="Findings" onClose={onClose}>
      <DialogHeader title="Findings" onClose={onClose} />
      <div className="p-5 space-y-4 overflow-y-auto">
        <Tabs
          label="Show"
          full
          value={filter}
          onChange={setFilter}
          tabs={[
            { value: "open", label: "Open" },
            { value: "resolved", label: "Done" },
            { value: "all", label: "All" },
          ]}
        />
        {!findings ? (
          <Skeleton rows={4} />
        ) : findings.length === 0 ? (
          <p className="py-8 flex flex-col items-center gap-3 text-dim">
            <CheckCircle size={24} className="text-ok" /> Nothing here
          </p>
        ) : (
          <ul className={`${cardClass} divide-y divide-divider overflow-hidden`}>
            {findings.map((finding) => {
              const item = items.find(({ id }) => id === finding.item_id);
              return (
                <li key={finding.id} className="flex items-center gap-2 pr-3">
                  <div className="flex-1 min-w-0 px-4 py-3">
                    {item ? (
                      <Link to={`/items/${item.id}`} className="tap text-body-strong text-ink hover:text-acc break-words">
                        {item.name}
                      </Link>
                    ) : (
                      <span className="text-body-strong text-dim">Deleted item</span>
                    )}
                    <p className="text-label text-dim">
                      {describe(finding)}, {new Date(finding.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  {!finding.resolved && !finding.obsolete && (
                    <Button variant="ghost" onClick={() => void hide(finding.id)}>Hide</Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Dialog>
  );
};
