import React, { useState, useEffect } from 'react';
import { X, Folder, Briefcase, CreditCard, User, Shield } from 'lucide-react';
import { Vault } from '../../types';
import { useVaultStore } from '../stores/vaultStore';
import { Dialog } from "./ui/Dialog";
import { toastError } from "../stores/feedback";

interface VaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  vault?: Vault | null; // If null, creating new
}

const ICONS = [
  { name: 'Folder', icon: Folder },
  { name: 'Briefcase', icon: Briefcase },
  { name: 'CreditCard', icon: CreditCard },
  { name: 'User', icon: User },
  { name: 'Shield', icon: Shield },
];

const VaultModal: React.FC<VaultModalProps> = ({ isOpen, onClose, vault }) => {
  const { createVault, updateVault } = useVaultStore();
  
  // Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('Folder');

  // Reset or Load data when modal opens
  useEffect(() => {
    if (isOpen) {
      if (vault) {
        setName(vault.name);
        setDescription(vault.description || '');
        setIcon(vault.icon);
      } else {
        setName('');
        setDescription('');
        setIcon('Folder');
      }
    }
  }, [isOpen, vault]);

  const handleSave = async () => {
    if (!name.trim()) return;

    try {
      if (vault) {
        await updateVault(vault.id, { name, description, icon });
      } else {
        await createVault(name, icon, description);
      }
      onClose();
    } catch (error) {
      console.error('Failed to save vault:', error);
      toastError('Failed to save vault. Please try again.');
    }
  };

  if (!isOpen) return null;

  return (
    <Dialog label={vault ? 'Edit Vault' : 'Create Vault'} onClose={onClose} closeOnBackdrop={false} className="max-w-md">
      
      {/* Header */}
      <div className="p-4 border-b border-gray-800 flex items-center justify-between bg-gray-950/50">
        <h3 className="text-lg font-bold text-white">
          {vault ? 'Edit Vault' : 'Create Vault'}
        </h3>
        <button aria-label="Close" onClick={onClose} className="tap text-gray-400 hover:text-white transition-colors">
          <X size={20} />
        </button>
      </div>

      {/* Content */}
      <div className="p-6 space-y-6 overflow-y-auto custom-scrollbar">
        
          {/* Icon Selector */}
          <div>
          <label className="block text-xs font-bold text-gray-400 mb-3">Icon</label>
          <div className="flex gap-3">
              {ICONS.map((item) => {
              const IconComp = item.icon;
              return (
                  <button
                  key={item.name}
                  onClick={() => setIcon(item.name)}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${
                      icon === item.name 
                      ? 'bg-primary-600 text-white shadow-lg scale-110' 
                      : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                  }`}
                  >
                  <IconComp size={20} />
                  </button>
              );
              })}
          </div>
          </div>

          {/* Name */}
          <div className="space-y-1">
          <label htmlFor="vault-name" className="block text-xs font-bold text-gray-400">Vault Name</label>
          <input id="vault-name" 
              type="text" 
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Personal, Work, Family"
              className="w-full bg-gray-950 border border-gray-800 rounded-xl p-3 text-white focus:border-primary-500 outline-none transition"
              autoFocus
          />
          </div>

          {/* Description */}
          <div className="space-y-1">
          <label htmlFor="description" className="block text-xs font-bold text-gray-400">Description</label>
          <textarea id="description" 
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What's in this vault?"
              className="w-full bg-gray-950 border border-gray-800 rounded-xl p-3 text-white focus:border-primary-500 outline-none transition h-24 resize-none"
          />
          </div>
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-gray-800 bg-gray-950/50 flex justify-end gap-3">
        <button 
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-gray-400 hover:text-white transition-colors"
        >
          Cancel
        </button>
        <button 
          onClick={handleSave}
          className="px-6 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium shadow-lg transition active:scale-95"
        >
          {vault ? 'Save Changes' : 'Create Vault'}
        </button>
      </div>
    </Dialog>
  );
};

export default VaultModal;