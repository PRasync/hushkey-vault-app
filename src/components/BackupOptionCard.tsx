import React from "react";
import { OptionCard } from "./ui/OptionCard";
import { Tag } from "./ui/Tag";

interface BackupOptionProps {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  selected: boolean;
  onSelect: (id: string) => void;
  recommended?: boolean;
  warning?: boolean;
}

const BackupOptionCard: React.FC<BackupOptionProps> = ({
  id, title, description, icon, selected, onSelect, recommended, warning,
}) => (
  <OptionCard
    icon={icon}
    title={title}
    note={description}
    checked={selected}
    onClick={() => onSelect(id)}
    badge={
      recommended ? (
        <Tag tone="ok">Best choice</Tag>
      ) : warning ? (
        <Tag tone="fix">Not protected</Tag>
      ) : undefined
    }
  />
);

export default BackupOptionCard;
