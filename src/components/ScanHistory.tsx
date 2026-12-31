import React, { useEffect, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toastError } from "../stores/feedback";
import { supabase } from "../supabaseClient";
import { Dialog, DialogHeader } from "./ui/Dialog";
import { Skeleton } from "./ui/Skeleton";
import { cardClass } from "./ui/styles";

const COUNTS = [
  { key: "weak_passwords_count", name: "Weak", stroke: "var(--fix)" },
  { key: "reused_passwords_count", name: "Reused", stroke: "var(--lamp)" },
  { key: "compromised_passwords_count", name: "Leaked", stroke: "var(--accent-violet)" },
] as const;

const small = { fontSize: "12px" };

/** The last ten scans, as a line and as a list */
export const ScanHistory: React.FC<{ userId: string; onClose: () => void }> = ({ userId, onClose }) => {
  const [scans, setScans] = useState<any[] | null>(null);

  useEffect(() => {
    supabase
      .from("guardian_scans")
      .select("*")
      .eq("user_id", userId)
      .order("scan_date", { ascending: false })
      .limit(10)
      .then(({ data, error }) => {
        if (error) toastError("The scans cannot be loaded. Check your connection.");
        setScans(data ?? []);
      });
  }, [userId]);

  return (
    <Dialog side label="Scan history" onClose={onClose}>
      <DialogHeader title="Scan history" onClose={onClose} />
      <div className="p-5 space-y-5 overflow-y-auto">
        {!scans ? (
          <Skeleton rows={4} />
        ) : scans.length === 0 ? (
          <p className="py-8 text-center text-dim">No scans yet</p>
        ) : (
          <>
            {scans.length > 1 && (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart
                  margin={{ left: -28, right: 8 }}
                  data={[...scans].reverse().map((scan) => ({
                    ...scan,
                    date: new Date(scan.scan_date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
                  }))}
                >
                  <CartesianGrid vertical={false} stroke="var(--divider)" />
                  <XAxis dataKey="date" stroke="var(--dim)" style={small} />
                  <YAxis allowDecimals={false} stroke="var(--dim)" style={small} />
                  <Tooltip
                    contentStyle={{
                      ...small,
                      backgroundColor: "var(--panel)",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-control)",
                      color: "var(--ink)",
                    }}
                  />
                  <Legend wrapperStyle={small} />
                  {COUNTS.map(({ key, name, stroke }) => (
                    <Line key={key} dataKey={key} name={name} stroke={stroke} strokeWidth={2} dot={false} isAnimationActive={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
            <ul className={`${cardClass} divide-y divide-divider overflow-hidden`}>
              {scans.map((scan) => (
                <li key={scan.id} className="px-4 py-3">
                  <p className="text-body-strong text-ink">
                    {new Date(scan.scan_date).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                  <p className="text-label text-dim">
                    {COUNTS.map(({ key, name }) => `${scan[key] ?? 0} ${name.toLowerCase()}`).join(", ")}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Dialog>
  );
};
