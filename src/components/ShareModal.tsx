import React, { useState, useEffect } from 'react';
import { X, Copy, Clock, Check, Scan, Lock, AlertCircle } from 'lucide-react';
import { Item, Vault } from '../../types';
import { useShareStore } from '../stores/shareStore';
import { useAuthStore } from '../stores/auth';
import { buildVaultShare, EMPTY_VAULT } from '../services/vaultShare';
import { QRCodeSVG } from 'qrcode.react';
import { Dialog } from "./ui/Dialog";
import { IconButton } from "./ui/IconButton";

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: Item | Vault | null; // Can share an Item or a Vault
  type: 'item' | 'vault';
}

const ShareModal: React.FC<ShareModalProps> = ({ isOpen, onClose, item, type }) => {
  const { createShare } = useShareStore()
  const { user, masterKey } = useAuthStore()
  
  const [shareUrl, setShareUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [expiry, setExpiry] = useState('24h')
  const [maxViews, setMaxViews] = useState<number | undefined>(undefined)
  const [oneTimeAccess, setOneTimeAccess] = useState(false)
  const [passwordProtected, setPasswordProtected] = useState(false)
  const [password, setPassword] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (isOpen) {
      setShareUrl('')
      setError('')
      setPasswordProtected(false)
      setPassword('')
      setOneTimeAccess(false)
    }
  }, [isOpen])

  const getExpiryDate = () => {
    const now = new Date()
    switch (expiry) {
      case '1h': return new Date(now.getTime() + 60 * 60 * 1000).toISOString()
      case '24h': return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString()
      case '7d': return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
      case '30d': return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
      default: return undefined
    }
  }

  const generateLink = async () => {
    if (!user || !item || !masterKey) return
    
    if (passwordProtected && !password) {
      setError('Enter a password for the link')
      return
    }

    setIsGenerating(true)
    setError('')

    try {
      const content = type === 'vault' ? await buildVaultShare(item as Vault, masterKey) : item
      const { token, key } = await createShare(
        user.id,
        type,
        content,
        masterKey,
        {
          itemId: type === 'item' ? item.id : undefined,
          vaultId: type === 'vault' ? item.id : undefined,
          shareMethod: 'url',
          expiresAt: getExpiryDate(),
          maxViews,
          oneTimeAccess,
          passwordProtected,
          password: passwordProtected ? password : undefined
        }
      )

      const url = `${window.location.origin}/#/share/${token}#${key}`
      setShareUrl(url)
    } catch (err) {
      const isEmptyVault = err instanceof Error && err.message === EMPTY_VAULT
      setError(isEmptyVault ? EMPTY_VAULT : 'The link was not made. Check your connection and try again.')
      console.error(err)
    } finally {
      setIsGenerating(false)
    }
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      console.error('Failed to copy:', error)
    }
  }

  if (!isOpen || !item) return null

  return (
    <Dialog label={`Share ${item.name}`} onClose={onClose} className="max-w-md">
      
      <div className="pl-5 pr-3 py-3 border-b border-gray-800 flex justify-between items-center gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-white">Share {type === 'vault' ? 'vault' : 'item'}</h2>
          <p className="text-sm text-gray-400 truncate">{item.name}</p>
        </div>
        <IconButton label="Close" onClick={onClose}><X size={20} /></IconButton>
      </div>

      <div className="p-6 space-y-4 overflow-y-auto">
        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex items-center gap-2 text-red-400 text-sm">
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        {!shareUrl ? (
          <>
            <p className="text-sm text-gray-300">
              Makes a link that opens this {type} without an account. Anyone who has the link can use it.
            </p>
            {type === 'vault' && (
              <p className="text-sm text-amber-300">It shows every item in this vault, with passwords. Later changes are not added.</p>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="expires-in" className="text-sm text-gray-300">Ends after</label>
                  <div className="relative mt-1">
                    <select id="expires-in" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="w-full bg-gray-950 border border-gray-800 rounded-lg px-3 py-2 text-white appearance-none focus:border-primary-500 outline-none">
                      <option value="1h">1 hour</option>
                      <option value="24h">24 hours</option>
                      <option value="7d">7 days</option>
                      <option value="30d">30 days</option>
                    </select>
                    <Clock size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label htmlFor="max-views" className="text-sm text-gray-300">Can be opened</label>
                  <select id="max-views" value={maxViews || ''} onChange={(e) => setMaxViews(e.target.value ? Number(e.target.value) : undefined)} className="w-full mt-1 bg-gray-950 border border-gray-800 rounded-lg px-3 py-2 text-white focus:border-primary-500 outline-none">
                    <option value="">No limit</option>
                    <option value="1">1 time</option>
                    <option value="5">5 times</option>
                    <option value="10">10 times</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-3 cursor-pointer p-3 bg-gray-950 border border-gray-800 rounded-lg hover:border-gray-700 transition-colors">
                  <input type="checkbox" checked={oneTimeAccess} onChange={(e) => setOneTimeAccess(e.target.checked)} className="w-4 h-4 accent-primary-500" />
                  <div className="flex-1">
                    <span className="text-sm font-medium text-gray-200">Only once</span>
                    <p className="text-xs text-gray-400">The link stops after it is opened</p>
                  </div>
                </label>

                <label className="flex items-center gap-3 cursor-pointer p-3 bg-gray-950 border border-gray-800 rounded-lg hover:border-gray-700 transition-colors">
                  <input type="checkbox" checked={passwordProtected} onChange={(e) => setPasswordProtected(e.target.checked)} className="w-4 h-4 accent-primary-500" />
                  <div className="flex-1">
                    <span className="text-sm font-medium text-gray-200">Ask for a password</span>
                    <p className="text-xs text-gray-400">Send it in another way than the link</p>
                  </div>
                </label>
              </div>

              {passwordProtected && (
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input type="password" aria-label="Password for the link" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password for the link" className="w-full bg-gray-950 border border-gray-800 rounded-lg pl-10 pr-3 py-2.5 text-white focus:border-primary-500 outline-none" />
                </div>
              )}
            </div>

            <button onClick={generateLink} disabled={isGenerating} className="w-full py-3 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg font-medium shadow-lg transition active:scale-95">
              {isGenerating ? 'Making the link…' : 'Make link'}
            </button>
          </>
        ) : (
          <>
            <div className="flex flex-col items-center justify-center p-6 bg-white rounded-2xl shadow-xl border-4 border-white">
              <QRCodeSVG value={shareUrl} size={200} />
              <div className="text-black text-xs font-bold mt-4 flex items-center gap-1.5 bg-gray-100 px-3 py-1 rounded-full">
                <Scan size={14} /> Scan to open
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex gap-2">
                <div className="flex-1 bg-gray-950 border border-gray-800 rounded-xl px-3 py-2.5 text-sm text-gray-300 truncate font-mono select-all">
                  {shareUrl}
                </div>
                <button aria-label="Copy link" onClick={handleCopy} className={`tap p-2.5 rounded-xl border transition ${copied ? 'bg-green-500/10 border-green-500/30 text-green-500' : 'bg-gray-800 border-gray-700 text-white hover:bg-gray-700'}`}>
                  {copied ? <Check size={18} /> : <Copy size={18} />}
                </button>
              </div>
            </div>

            <p className="text-sm text-gray-300">
              Ends {new Date(getExpiryDate()!).toLocaleString()}
              {oneTimeAccess ? ', or after it is opened once' : maxViews ? `, or after it is opened ${maxViews} times` : ''}.
              {passwordProtected && ' It asks for your password.'}
            </p>
          </>
        )}
      </div>
    </Dialog>
  );
};

export default ShareModal;