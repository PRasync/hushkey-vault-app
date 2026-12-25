import React, { useEffect, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toastError } from "../stores/feedback";
import { supabase } from "../supabaseClient";
import { Dialog, DialogHeader } from "./ui/Dialog";
import { Skeleton } from "./ui/Skeleton";

const COUNTS = [
  { key: "weak_passwords_count", name: "Weak", stroke: "#F87171" },
  { key: "reused_passwords_count", name: "Reused", stroke: "#FBBF24" },
  { key: "compromised_passwords_count", name: "Leaked", stroke: "#A78BFA" },
] as const;

const small = { fontSize: "12px" };

/** The last ten scans, as a line and as a list */
export const ScanHistory: React.FC<{ userId: string; onClose: () => void }> = ({ userId, onClose }) => {
  const [scans, setScans] = useState<any[] | null>(null);

  useEffect(() => {
    supabase
      .from("guardian_scans").select("*").eq("user_id", userId)
      .order("scan_date", { ascending: false }).limit(10)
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
          <p className="py-8 text-center text-gray-300">No scans yet</p>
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
                  <CartesianGrid vertical={false} stroke="#1F2937" />
                  <XAxis dataKey="date" stroke="#9CA3AF" style={small} />
                  <YAxis allowDecimals={false} stroke="#9CA3AF" style={small} />
                  <Tooltip contentStyle={{ ...small, backgroundColor: "#1F2937", border: "1px solid #374151", borderRadius: "8px" }} />
                  <Legend wrapperStyle={small} />
                  {COUNTS.map(({ key, name, stroke }) => (
                    <Line key={key} dataKey={key} name={name} stroke={stroke} strokeWidth={2} dot={false} isAnimationActive={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
            <ul className="border border-gray-800 rounded-2xl divide-y divide-gray-800">
              {scans.map((scan) => (
                <li key={scan.id} className="px-4 py-3">
                  <p className="font-medium text-white">
                    {new Date(scan.scan_date).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                  <p className="text-xs text-gray-400">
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
