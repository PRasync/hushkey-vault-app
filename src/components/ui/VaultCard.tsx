import React from "react";
import { Plus } from "lucide-react";

interface VaultCardProps {
  name: string;
  detail: string;
  color: string;
  tiles?: React.ReactNode;
  spot?: [number, number];
  onOpen: () => void;
  action?: React.ReactNode;
}

/** A vault, painted in its own colour from its own part of the sea. */
export const VaultCard: React.FC<VaultCardProps> = ({
  name, detail, color, tiles, spot = [30, 64], onOpen, action,
}) => (
  <div className="relative">
    <button
      type="button"
      onClick={onOpen}
      className="hk-vault"
      style={{
        "--c": color,
        "--px": `${spot[0]}%`,
        "--py": `${spot[1]}%`,
      } as React.CSSProperties}
    >
      {tiles && <span className="hk-vault-tiles">{tiles}</span>}
      <h3 className="break-words">{name}</h3>
      <span className="text-body opacity-90">{detail}</span>
    </button>
    {action && (
      <div className="absolute top-3.5 right-3.5 text-white [&_button]:text-white [&_button:hover]:bg-white/15">
        {action}
      </div>
    )}
  </div>
);

/** Empty dashed card to make a new vault. */
export const NewVaultCard: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button type="button" onClick={onClick} className="hk-new">
    <Plus size={22} />
    New vault
  </button>
);
