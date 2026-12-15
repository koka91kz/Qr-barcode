import React, { useState } from 'react';
import {
  X,
  Cloud,
  Copy,
  Check,
  LogOut,
  Users,
  UploadCloud,
  RefreshCw,
  ArrowRight
} from 'lucide-react';
import { User } from 'firebase/auth';
import { WarehouseInfo } from '../services/cloudSyncService';

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  warehouse: WarehouseInfo | null;
  isSyncing: boolean;
  syncError: string | null;
  localCount: number;
  cloudCount: number;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onJoinByCode: (code: string) => Promise<void>;
  onSwitchToPersonal: () => Promise<void>;
  onUploadLocalToCloud: () => Promise<number>;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  isOpen,
  onClose,
  user,
  warehouse,
  isSyncing,
  syncError,
  localCount,
  cloudCount,
  onSignIn,
  onSignOut,
  onJoinByCode,
  onSwitchToPersonal,
  onUploadLocalToCloud,
}) => {
  const [inviteInput, setInviteInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopyInvite = () => {
    if (!warehouse?.inviteCode) return;
    navigator.clipboard.writeText(warehouse.inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setActionStatus(null);
    try {
      await onJoinByCode(inviteInput);
      setInviteInput('');
      setActionStatus('Подключено к общему складу! Все посылки синхронизируются в реальном времени.');
    } catch (err: any) {
      setLocalError(err?.message || 'Не удалось подключиться по коду.');
    }
  };

  const handlePushLocal = async () => {
    setLocalError(null);
    setActionStatus(null);
    try {
      const count = await onUploadLocalToCloud();
      setActionStatus(`Загружено в облако: ${count} позиций.`);
    } catch (err: any) {
      setLocalError(err?.message || 'Ошибка выгрузки в облако.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 shadow-2xl overflow-y-auto max-h-[92dvh]">
        <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto -mt-1 sm:hidden" />

        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Облачная база склада</h3>
              <p className="text-[11px] text-slate-400">
                Синхронизация iPhone, Android и ПК в реальном времени
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!user ? (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-slate-300 leading-relaxed">
              <div className="font-bold text-white">Зачем подключать облако?</div>
              <p>
                Сейчас в памяти этого устройства хранится <strong className="text-emerald-400">{localCount}</strong> посылок.
                Войдите через Google на телефоне приёмщика, на выдаче и на компьютере — база и статусы будут обновляться мгновенно у всех.
              </p>
            </div>

            <button
              onClick={() => void onSignIn()}
              disabled={isSyncing}
              className="w-full min-h-[48px] px-4 py-3 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-slate-950 font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              {isSyncing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
              <span>Войти через Google и включить синхронизацию</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {/* Active user & warehouse card */}
            <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-400">Аккаунт оператора</div>
                  <div className="font-bold text-white truncate">{user.email}</div>
                </div>
                <button
                  onClick={() => void onSignOut()}
                  className="px-3 min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Выйти</span>
                </button>
              </div>

              {warehouse && (
                <div className="pt-2.5 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Склад:</span>
                    <span className="font-bold text-emerald-400">
                      {warehouse.name} ({warehouse.role === 'owner' ? 'Владелец' : 'Сотрудник'})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">В облаке посылок:</span>
                    <span className="font-mono font-bold text-white tabular-nums">{cloudCount}</span>
                  </div>

                  {warehouse.inviteCode && (
                    <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] text-slate-400">
                          Код доступа для второго телефона / сотрудника:
                        </div>
                        <div className="font-mono text-sm font-bold text-emerald-300 tracking-widest">
                          {warehouse.inviteCode}
                        </div>
                      </div>
                      <button
                        onClick={handleCopyInvite}
                        className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedCode ? 'Скопировано' : 'Копия'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Push local data to cloud */}
            {localCount > 0 && (
              <button
                onClick={() => void handlePushLocal()}
                className="w-full min-h-[44px] px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Перенести локальные записи ({localCount}) в облако</span>
              </button>
            )}

            {/* Join team warehouse by invite code */}
            <form onSubmit={handleJoin} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Users className="w-4 h-4 text-purple-400" />
                <span>Подключиться к чужому складу по коду</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                  placeholder="Код, например AB12CD34"
                  className="flex-1 min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs font-mono text-white uppercase focus:outline-none focus:border-purple-400"
                />
                <button
                  type="submit"
                  disabled={!inviteInput.trim() || isSyncing}
                  className="px-4 min-h-[42px] bg-purple-500 hover:bg-purple-400 disabled:opacity-50 text-white font-bold rounded-xl flex items-center gap-1 cursor-pointer"
                >
                  <span>Войти</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {warehouse && warehouse.role === 'staff' && (
                <button
                  type="button"
                  onClick={() => void onSwitchToPersonal()}
                  className="text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Вернуться на свой личный склад
                </button>
              )}
            </form>
          </div>
        )}

        {(syncError || localError) && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {localError || syncError}
          </div>
        )}

        {actionStatus && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
            {actionStatus}
          </div>
        )}
      </div>
    </div>
  );
};
