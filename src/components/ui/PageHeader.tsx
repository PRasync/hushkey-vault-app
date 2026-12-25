import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

/** The title of a page that belongs to another page */
export const PageHeader: React.FC<{ title: string; backTo: string; backLabel: string }> = ({ title, backTo, backLabel }) => (
  <div>
    <Link to={backTo} className="tap min-h-[36px] inline-flex items-center gap-2 text-gray-300 hover:text-white">
      <ArrowLeft size={18} /> {backLabel}
    </Link>
    <h1 className="mt-1 text-2xl md:text-3xl font-bold text-white">{title}</h1>
  </div>
);
