/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from './firebase';
import { WarehouseHeader, AppTab } from './components/WarehouseHeader';
import { CargoScanner } from './components/CargoScanner';
import { InventoryTable } from './components/InventoryTable';
import { ClientsView } from './components/ClientsView';
import { QuickIssueView } from './components/QuickIssueView';
import { MovementModal } from './components/MovementModal';
import { AddNewItemModal } from './components/AddNewItemModal';
import { MovementHistoryView } from './components/MovementHistoryView';
import { QrGenerator } from './components/QrGenerator';
import { ExcelExportModal } from './components/ExcelExportModal';
import { TariffSettingsModal } from './components/TariffSettingsModal';
import { CloudSyncModal } from './components/CloudSyncModal';
import { InventoryItem, WarehouseTariffSettings } from './types/inventory';
import {
  loadInventory,
  saveInventory,
  calculateInventoryStats,
  loadTariffSettings,
  saveTariffSettings,
  isLegacyDemoRecord,
} from './utils/inventoryStorage';
import { syncClientMemoryFromItems } from './utils/clientMemoryService';
import {
  WarehouseInfo,
  ensureUserWarehouse,
  signInWithGoogleWarehouse,
  signOutWarehouse,
  joinWarehouseByInviteCode,
  switchBackToPersonalWarehouse,
  subscribeWarehouseParcels,
  createCloudParcel,
  updateCloudParcel,
  deleteCloudParcel,
  uploadLocalItemsBatchToCloud,
  loadCloudTariffSettings,
  saveCloudTariffSettings,
} from './services/cloudSyncService';
import {
  QrCode,
  Package,
  History,
  Sparkles,
  Globe2,
  Download,
  WifiOff,
  CheckCircle2,
  X,
  Users,
  UserCheck,
  MoreHorizontal,
  Calculator,
  Cloud,
  FileSpreadsheet
} from 'lucide-react';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useAppUpdate } from './hooks/useAppUpdate';
import { AppUpdateModal } from './components/AppUpdateModal';
import { formatDateTimeRu } from './utils/appUpdateService';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('scanner');
  const [items, setItems] = useState<InventoryItem[]>(() => loadInventory());
  const [tariffSettings, setTariffSettings] = useState<WarehouseTariffSettings>(() =>
    loadTariffSettings()
  );

  // Modals
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [isMovementModalOpen, setIsMovementModalOpen] = useState(false);
  const [isAddNewModalOpen, setIsAddNewModalOpen] = useState(false);
  const [isTariffModalOpen, setIsTariffModalOpen] = useState(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);

  // Excel & WhatsApp Modal
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportSubset, setExportSubset] = useState<InventoryItem[] | null>(null);

  // Cloud Sync (Firebase Auth + Firestore)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [warehouseInfo, setWarehouseInfo] = useState<WarehouseInfo | null>(null);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudCount, setCloudCount] = useState(0);
  const hasLoadedNonEmptyCloudRef = useRef(false);

  // Persist locally & update barcode/client memory on every change
  useEffect(() => {
    saveInventory(items);
    syncClientMemoryFromItems(items);
  }, [items]);

  useEffect(() => {
    saveTariffSettings(tariffSettings);
  }, [tariffSettings]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setCloudError(null);
      if (!user) {
        setWarehouseInfo(null);
        setCloudCount(0);
        hasLoadedNonEmptyCloudRef.current = false;
        return;
      }
      setIsCloudSyncing(true);
      try {
        const info = await ensureUserWarehouse(user);
        setWarehouseInfo(info);
      } catch (err: any) {
        setCloudError(err?.message || 'Ошибка подключения к облачному складу.');
      } finally {
        setIsCloudSyncing(false);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to warehouse parcels & tariff when authenticated
  useEffect(() => {
    if (!warehouseInfo?.id) return;
    hasLoadedNonEmptyCloudRef.current = false;

    const unsub = subscribeWarehouseParcels(warehouseInfo.id, (cloudItems) => {
      const cleaned = cloudItems.filter((item) => !isLegacyDemoRecord(item));
      setCloudCount(cleaned.length);
      if (cleaned.length > 0) {
        hasLoadedNonEmptyCloudRef.current = true;
        setItems(cleaned);
      } else if (hasLoadedNonEmptyCloudRef.current) {
        setItems([]);
      }
    });

    void loadCloudTariffSettings(warehouseInfo.id)
      .then((cloudTariff) => {
        if (cloudTariff) {
          setTariffSettings(cloudTariff);
        }
      })
      .catch(() => {
        // fallback to local tariff settings
      });

    return () => unsub();
  }, [warehouseInfo?.id]);

  const stats = calculateInventoryStats(items);

  const handleItemRegistered = (newItem: InventoryItem) => {
    setItems((prev) => [newItem, ...prev]);
    if (firebaseUser && warehouseInfo) {
      void createCloudParcel(warehouseInfo.id, firebaseUser.uid, newItem).catch((err) => {
        setCloudError(err?.message || 'Не удалось сохранить посылку в облако.');
      });
    }
  };

  const handleUpdateItem = (updated: InventoryItem) => {
    setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    if (firebaseUser && warehouseInfo) {
      void updateCloudParcel(warehouseInfo.id, firebaseUser.uid, updated).catch((err) => {
        setCloudError(err?.message || 'Не удалось обновить посылку в облаке.');
      });
    }
  };

  const handleDeleteItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    if (firebaseUser && warehouseInfo) {
      void deleteCloudParcel(warehouseInfo.id, id).catch((err) => {
        setCloudError(err?.message || 'Не удалось удалить посылку из облака.');
      });
    }
  };

  const handleClearAllItems = () => {
    const idsToDelete = items.map((i) => i.id);
    setItems([]);
    if (firebaseUser && warehouseInfo) {
      idsToDelete.forEach((id) => {
        void deleteCloudParcel(warehouseInfo.id, id).catch(() => {});
      });
    }
  };

  const handleImportItems = (imported: InventoryItem[]) => {
    setItems((prev) => [...imported, ...prev]);
    if (firebaseUser && warehouseInfo) {
      void uploadLocalItemsBatchToCloud(warehouseInfo.id, firebaseUser.uid, imported).catch((err) => {
        setCloudError(err?.message || 'Не удалось выгрузить импорт в облако.');
      });
    }
  };

  const handleSaveTariffSettings = (next: WarehouseTariffSettings) => {
    setTariffSettings(next);
    if (firebaseUser && warehouseInfo) {
      void saveCloudTariffSettings(warehouseInfo.id, firebaseUser.uid, next).catch((err) => {
        setCloudError(err?.message || 'Не удалось сохранить тариф в облаке.');
      });
    }
  };

  const handleCloudSignIn = async () => {
    setIsCloudSyncing(true);
    setCloudError(null);
    try {
      await signInWithGoogleWarehouse();
    } catch (err: any) {
      setCloudError(err?.message || 'Вход через Google отменён или недоступен.');
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleCloudSignOut = async () => {
    setIsCloudSyncing(true);
    setCloudError(null);
    try {
      await signOutWarehouse();
      setWarehouseInfo(null);
    } catch (err: any) {
      setCloudError(err?.message || 'Ошибка выхода из аккаунта.');
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleJoinByInviteCode = async (code: string) => {
    if (!firebaseUser) return;
    setIsCloudSyncing(true);
    setCloudError(null);
    try {
      const info = await joinWarehouseByInviteCode(firebaseUser, code);
      hasLoadedNonEmptyCloudRef.current = false;
      setWarehouseInfo(info);
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleSwitchToPersonal = async () => {
    if (!firebaseUser) return;
    setIsCloudSyncing(true);
    setCloudError(null);
    try {
      const info = await switchBackToPersonalWarehouse(firebaseUser);
      hasLoadedNonEmptyCloudRef.current = false;
      setWarehouseInfo(info);
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleUploadLocalToCloud = async (): Promise<number> => {
    if (!firebaseUser || !warehouseInfo) return 0;
    setIsCloudSyncing(true);
    try {
      const count = await uploadLocalItemsBatchToCloud(warehouseInfo.id, firebaseUser.uid, items);
      hasLoadedNonEmptyCloudRef.current = true;
      return count;
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleOpenMovement = (item: InventoryItem) => {
    setEditingItem(item);
    setIsMovementModalOpen(true);
  };

  const handleOpenExportModal = (subset?: InventoryItem[]) => {
    setExportSubset(subset && subset.length > 0 ? subset : null);
    setIsExportModalOpen(true);
  };

  const isOnline = useOnlineStatus();
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const {
    localInfo,
    appliedUpdate,
    serverInfo,
    hasUpdate,
    isChecking,
    isDownloading,
    downloadProgress,
    downloadStage,
    lastCheckedAt,
    checkMessage,
    justUpdatedNotice,
    checkForUpdates,
    startDownloadUpdate,
    dismissJustUpdatedNotice,
  } = useAppUpdate();

  const handleOpenUpdateModal = () => {
    setIsUpdateModalOpen(true);
    void checkForUpdates(true);
  };

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-slate-950">
      {/* Top Bar Header */}
      <WarehouseHeader
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onDownloadExcel={() => handleOpenExportModal()}
        totalItemsCount={items.length}
        hasAppUpdate={hasUpdate}
        isCheckingUpdate={isChecking}
        isDownloadingUpdate={isDownloading}
        onOpenUpdateModal={handleOpenUpdateModal}
        isCloudConnected={Boolean(firebaseUser && warehouseInfo)}
        onOpenCloudModal={() => setIsCloudModalOpen(true)}
        onOpenTariffModal={() => setIsTariffModalOpen(true)}
        tariffLabel={`$${tariffSettings.ratePerKgUsd}/кг`}
      />

      {!isOnline && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-200 flex items-center justify-center gap-2 text-center">
          <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-400" />
          <span>Офлайн-режим: сканер и база товаров работают локально на телефоне</span>
        </div>
      )}

      {hasUpdate && isOnline && (
        <div className="bg-emerald-500/15 border-b border-emerald-500/35 px-3 sm:px-6 py-2.5">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
            <div className="text-xs text-emerald-100 space-y-0.5">
              <div className="font-bold flex items-center gap-1.5 text-emerald-300">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Доступно обновление ({formatDateTimeRu(serverInfo?.builtAt || new Date().toISOString())})
                </span>
              </div>
              {serverInfo?.changes?.[0] && (
                <div className="text-[11px] text-emerald-200/90">
                  Обновлено: {serverInfo.changes.map((c) => c.title).slice(0, 2).join(', ')}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={() => setIsUpdateModalOpen(true)}
                className="min-h-[38px] px-3 rounded-xl border border-emerald-500/40 text-emerald-200 text-xs font-semibold hover:bg-emerald-500/15 cursor-pointer"
              >
                Что нового
              </button>
              <button
                onClick={() => void startDownloadUpdate()}
                disabled={isDownloading}
                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {isDownloading ? `Скачивание ${downloadProgress}%` : 'Скачать обновление'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!hasUpdate && justUpdatedNotice && (
        <div className="bg-sky-500/10 border-b border-sky-500/30 px-3 sm:px-6 py-2">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-2 text-xs text-sky-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Обновление установлено ({formatDateTimeRu(justUpdatedNotice.appliedAt)}):{' '}
                <button
                  onClick={() => setIsUpdateModalOpen(true)}
                  className="underline text-emerald-300 font-semibold cursor-pointer"
                >
                  посмотреть что обновилось
                </button>
              </span>
            </div>
            <button
              onClick={dismissJustUpdatedNotice}
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Скрыть уведомление"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-10">
        {/* TAB 1: CARGO SCANNER */}
        {activeTab === 'scanner' && (
          <div className="space-y-5">
            <CargoScanner
              items={items}
              tariffSettings={tariffSettings}
              onItemRegistered={handleItemRegistered}
              onOpenExcelExport={() => handleOpenExportModal()}
              onOpenTariffModal={() => setIsTariffModalOpen(true)}
            />
          </div>
        )}

        {/* TAB 2: INVENTORY TABLE */}
        {activeTab === 'inventory' && (
          <div className="space-y-5">
            <InventoryTable
              items={items}
              stats={stats}
              defaultCurrency={tariffSettings.defaultCurrency}
              onUpdateItem={handleUpdateItem}
              onDeleteItem={handleDeleteItem}
              onClearAll={handleClearAllItems}
              onOpenMovementModal={handleOpenMovement}
              onOpenAddNewModal={() => setIsAddNewModalOpen(true)}
              onImportItems={handleImportItems}
              onOpenExportModal={handleOpenExportModal}
            />
          </div>
        )}

        {/* TAB 3: CLIENTS & CONSOLIDATED WHATSAPP */}
        {activeTab === 'clients' && (
          <div className="space-y-5">
            <ClientsView
              items={items}
              defaultCurrency={tariffSettings.defaultCurrency}
              onUpdateItem={handleUpdateItem}
              onOpenMovementModal={handleOpenMovement}
              onOpenExportModal={handleOpenExportModal}
            />
          </div>
        )}

        {/* TAB 4: QUICK ISSUE MODE */}
        {activeTab === 'issue' && (
          <div className="space-y-5">
            <QuickIssueView
              items={items}
              defaultCurrency={tariffSettings.defaultCurrency}
              onUpdateItem={handleUpdateItem}
              onOpenScanner={() => setActiveTab('scanner')}
              onOpenMovementModal={handleOpenMovement}
            />
          </div>
        )}

        {/* TAB 5: BARCODE / QR GENERATOR */}
        {activeTab === 'generator' && (
          <div className="space-y-5">
            <div className="border-b border-slate-800 pb-3">
              <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-400" />
                <span>Печать Штрих-кодов и Маркировка</span>
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Генерация 1D штрих-кодов и 2D QR-кодов для наклейки на коробки и посылки.
              </p>
            </div>

            <QrGenerator
              initialText="CARGO-IMPORT-2026"
              onSendToScanner={() => setActiveTab('scanner')}
            />
          </div>
        )}

        {/* TAB 6: OPERATION LOGS */}
        {activeTab === 'logs' && (
          <div className="space-y-5">
            <MovementHistoryView items={items} />
          </div>
        )}
      </main>

      {/* Bottom Mobile Navigation (5 compact items, safe-area aware) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 border-t border-slate-800 backdrop-blur-md px-1.5 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around">
        <button
          onClick={() => {
            setIsMobileMoreOpen(false);
            setActiveTab('scanner');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] min-w-[54px] px-2 rounded-xl text-[10px] font-medium transition-colors ${
            activeTab === 'scanner' ? 'text-emerald-400 font-bold bg-emerald-500/10' : 'text-slate-400'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>Сканер</span>
        </button>

        <button
          onClick={() => {
            setIsMobileMoreOpen(false);
            setActiveTab('inventory');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] min-w-[54px] px-2 rounded-xl text-[10px] font-medium transition-colors ${
            activeTab === 'inventory' ? 'text-emerald-400 font-bold bg-emerald-500/10' : 'text-slate-400'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Реестр ({items.length})</span>
        </button>

        <button
          onClick={() => {
            setIsMobileMoreOpen(false);
            setActiveTab('clients');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] min-w-[54px] px-2 rounded-xl text-[10px] font-medium transition-colors ${
            activeTab === 'clients' ? 'text-emerald-400 font-bold bg-emerald-500/10' : 'text-slate-400'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Клиенты</span>
        </button>

        <button
          onClick={() => {
            setIsMobileMoreOpen(false);
            setActiveTab('issue');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] min-w-[54px] px-2 rounded-xl text-[10px] font-medium transition-colors ${
            activeTab === 'issue' ? 'text-purple-400 font-bold bg-purple-500/10' : 'text-slate-400'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Выдача</span>
        </button>

        <button
          onClick={() => setIsMobileMoreOpen((prev) => !prev)}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] min-w-[54px] px-2 rounded-xl text-[10px] font-medium transition-colors ${
            isMobileMoreOpen || activeTab === 'logs' || activeTab === 'generator'
              ? 'text-emerald-400 font-bold bg-emerald-500/10'
              : 'text-slate-400'
          }`}
        >
          <MoreHorizontal className="w-4 h-4" />
          <span>Ещё</span>
        </button>
      </nav>

      {/* Mobile "Ещё" Sheet */}
      {isMobileMoreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end"
          onClick={() => setIsMobileMoreOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-slate-900 border-t border-slate-800 rounded-t-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3"
          >
            <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto -mt-1" />
            <div className="grid grid-cols-2 gap-2.5 text-xs font-semibold">
              <button
                onClick={() => {
                  setIsMobileMoreOpen(false);
                  handleOpenExportModal();
                }}
                className="min-h-[48px] px-3 rounded-xl bg-emerald-400 text-slate-950 font-bold flex items-center justify-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Excel / WhatsApp</span>
              </button>

              <button
                onClick={() => {
                  setIsMobileMoreOpen(false);
                  setIsCloudModalOpen(true);
                }}
                className="min-h-[48px] px-3 rounded-xl bg-slate-800 text-sky-300 border border-sky-500/30 flex items-center justify-center gap-2"
              >
                <Cloud className="w-4 h-4" />
                <span>{warehouseInfo ? 'Облако (Вкл)' : 'Облако склада'}</span>
              </button>

              <button
                onClick={() => {
                  setIsMobileMoreOpen(false);
                  setIsTariffModalOpen(true);
                }}
                className="min-h-[48px] px-3 rounded-xl bg-slate-800 text-slate-200 flex items-center justify-center gap-2"
              >
                <Calculator className="w-4 h-4 text-emerald-400" />
                <span>Тариф (${tariffSettings.ratePerKgUsd}/кг)</span>
              </button>

              <button
                onClick={() => {
                  setIsMobileMoreOpen(false);
                  setActiveTab('logs');
                }}
                className="min-h-[48px] px-3 rounded-xl bg-slate-800 text-slate-200 flex items-center justify-center gap-2"
              >
                <History className="w-4 h-4 text-emerald-400" />
                <span>История операций</span>
              </button>

              <button
                onClick={() => {
                  setIsMobileMoreOpen(false);
                  setActiveTab('generator');
                }}
                className="col-span-2 min-h-[46px] px-3 rounded-xl bg-slate-800 text-slate-200 flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>Печать штрих-кодов и QR-этикеток</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <MovementModal
        item={editingItem}
        isOpen={isMovementModalOpen}
        tariffSettings={tariffSettings}
        onClose={() => {
          setIsMovementModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleUpdateItem}
      />

      <AddNewItemModal
        isOpen={isAddNewModalOpen}
        tariffSettings={tariffSettings}
        onClose={() => setIsAddNewModalOpen(false)}
        onAdd={handleItemRegistered}
      />

      <TariffSettingsModal
        isOpen={isTariffModalOpen}
        onClose={() => setIsTariffModalOpen(false)}
        settings={tariffSettings}
        onSave={handleSaveTariffSettings}
      />

      <CloudSyncModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        user={firebaseUser}
        warehouse={warehouseInfo}
        isSyncing={isCloudSyncing}
        syncError={cloudError}
        localCount={items.length}
        cloudCount={cloudCount}
        onSignIn={handleCloudSignIn}
        onSignOut={handleCloudSignOut}
        onJoinByCode={handleJoinByInviteCode}
        onSwitchToPersonal={handleSwitchToPersonal}
        onUploadLocalToCloud={handleUploadLocalToCloud}
      />

      <ExcelExportModal
        isOpen={isExportModalOpen}
        onClose={() => {
          setIsExportModalOpen(false);
          setExportSubset(null);
        }}
        items={exportSubset || items}
        title={
          exportSubset
            ? `Выбрано (${exportSubset.length} шт.) — Excel и WhatsApp`
            : 'Сохранить Excel и отправить в WhatsApp'
        }
      />

      <AppUpdateModal
        isOpen={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
        localInfo={localInfo}
        appliedUpdate={appliedUpdate}
        serverInfo={serverInfo}
        hasUpdate={hasUpdate}
        isChecking={isChecking}
        isDownloading={isDownloading}
        downloadProgress={downloadProgress}
        downloadStage={downloadStage}
        lastCheckedAt={lastCheckedAt}
        checkMessage={checkMessage}
        onCheckNow={() => void checkForUpdates(true)}
        onDownloadUpdate={() => void startDownloadUpdate()}
      />

      {/* Footer (Desktop only, phones use bottom bar) */}
      <footer className="hidden md:block border-t border-slate-900 bg-slate-950 py-5 px-6 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Globe2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>КаргоСклад · Сканирование, тарифы, клиенты и облачная синхронизация</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => handleOpenExportModal()}
              className="text-emerald-400 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Сохранить в Excel (.xlsx / CSV) / Отправить в WhatsApp</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
