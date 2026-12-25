import React, { useState, useEffect } from 'react';
import { Copy, Check, Scan, Lock, AlertCircle } from 'lucide-react';
import { Item, Vault } from '../../types';
import { useShareStore } from '../stores/shareStore';
import { useAuthStore } from '../stores/auth';
import { buildVaultShare, EMPTY_VAULT } from '../services/vaultShare';
import { QRCodeSVG } from 'qrcode.react';
import { Dialog, DialogHeader } from "./ui/Dialog";
import { Button } from "./ui/Button";
import { inputClass, labelClass } from "./ui/styles";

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
      
      <DialogHeader title={type === 'vault' ? 'Share vault' : 'Share item'} text={item.name} onClose={onClose} />

      <div className="p-6 space-y-4 overflow-y-auto">
        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex items-center gap-2 text-red-400">
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        {!shareUrl ? (
          <>
            <p className="text-gray-200">
              {type === 'vault' ? 'Anyone with the link can see every password in this vault.' : 'Anyone with the link can see this item.'}
            </p>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="expires-in" className={labelClass}>Ends after</label>
                  <select id="expires-in" value={expiry} onChange={(e) => setExpiry(e.target.value)} className={inputClass}>
                      <option value="1h">1 hour</option>
                      <option value="24h">24 hours</option>
                      <option value="7d">7 days</option>
                      <option value="30d">30 days</option>
                    </select>
                </div>

                <div>
                  <label htmlFor="max-views" className={labelClass}>Can be opened</label>
                  <select id="max-views" value={maxViews || ''} onChange={(e) => setMaxViews(e.target.value ? Number(e.target.value) : undefined)} className={inputClass}>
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
                    <span className="font-medium text-gray-200">Works only once</span>
                  </div>
                </label>

                <label className="flex items-center gap-3 cursor-pointer p-3 bg-gray-950 border border-gray-800 rounded-lg hover:border-gray-700 transition-colors">
                  <input type="checkbox" checked={passwordProtected} onChange={(e) => setPasswordProtected(e.target.checked)} className="w-4 h-4 accent-primary-500" />
                  <div className="flex-1">
                    <span className="font-medium text-gray-200">Ask for a password</span>
                  </div>
                </label>
              </div>

              {passwordProtected && (
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input type="password" aria-label="Password for the link" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password for the link" className={`${inputClass} pl-10`} />
                </div>
              )}
            </div>

            <Button variant="primary" className="w-full" onClick={generateLink} busy={isGenerating}>
              Make link
            </Button>
          </>
        ) : (
          <>
            <div className="flex flex-col items-center justify-center p-6 bg-white rounded-2xl">
              <QRCodeSVG value={shareUrl} size={200} />
              <div className="text-black text-xs font-bold mt-4 flex items-center gap-1.5 bg-gray-100 px-3 py-1 rounded-full">
                <Scan size={14} /> Scan to open
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex gap-2">
                <div className="flex-1 bg-gray-950 border border-gray-800 rounded-xl px-3 py-2.5 text-gray-300 truncate font-mono select-all">
                  {shareUrl}
                </div>
                <Button aria-label="Copy link" onClick={handleCopy}>
                  {copied ? <Check size={18} /> : <Copy size={18} />}
                </Button>
              </div>
            </div>

            <p className="text-gray-300">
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