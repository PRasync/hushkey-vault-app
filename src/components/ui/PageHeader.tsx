import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const className = "tap h-9 inline-flex items-center gap-2 text-gray-300 hover:text-white";

/** The way back, at the top of a page: `to` a page, or with `onClick` */
export const BackLink: React.FC<{ to?: string; onClick?: () => void; children: React.ReactNode }> = ({ to, onClick, children }) => {
  const content = <><ArrowLeft size={18} /> {children}</>;
  return to
    ? <Link to={to} className={className}>{content}</Link>
    : <button type="button" onClick={onClick} className={className}>{content}</button>;
};

/** The title of a page that belongs to another page */
export const PageHeader: React.FC<{ title: string; backTo: string; backLabel: string }> = ({ title, backTo, backLabel }) => (
  <div>
    <BackLink to={backTo}>{backLabel}</BackLink>
    <h1 className="mt-1 text-xl md:text-2xl font-bold text-white">{title}</h1>
  </div>
);
