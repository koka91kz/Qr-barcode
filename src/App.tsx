/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { WarehouseHeader } from './components/WarehouseHeader';
import { CargoScanner } from './components/CargoScanner';
import { InventoryTable } from './components/InventoryTable';
import { MovementModal } from './components/MovementModal';
import { AddNewItemModal } from './components/AddNewItemModal';
import { MovementHistoryView } from './components/MovementHistoryView';
import { QrGenerator } from './components/QrGenerator';
import { ExcelExportModal } from './components/ExcelExportModal';
import { InventoryItem } from './types/inventory';
import {
  loadInventory,
  saveInventory,
  calculateInventoryStats
} from './utils/inventoryStorage';
import {
  QrCode,
  Package,
  History,
  Sparkles,
  FileSpreadsheet,
  Globe2,
  Download,
  WifiOff,
  CheckCircle2,
  X
} from 'lucide-react';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useAppUpdate } from './hooks/useAppUpdate';
import { AppUpdateModal } from './components/AppUpdateModal';
import { formatDateTimeRu } from './utils/appUpdateService';

export default function App() {
  const [activeTab, setActiveTab] = useState<'scanner' | 'inventory' | 'generator' | 'logs'>('scanner');
  const [items, setItems] = useState<InventoryItem[]>(() => loadInventory());

  // Modals
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [isMovementModalOpen, setIsMovementModalOpen] = useState(false);
  const [isAddNewModalOpen, setIsAddNewModalOpen] = useState(false);

  // Excel & WhatsApp Modal
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportSubset, setExportSubset] = useState<InventoryItem[] | null>(null);

  // Sync to localStorage
  useEffect(() => {
    saveInventory(items);
  }, [items]);

  const stats = calculateInventoryStats(items);

  const handleItemRegistered = (newItem: InventoryItem) => {
    setItems((prev) => [newItem, ...prev]);
  };

  const handleUpdateItem = (updated: InventoryItem) => {
    setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleDeleteItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleImportItems = (imported: InventoryItem[]) => {
    setItems((prev) => [...imported, ...prev]);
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
              onItemRegistered={handleItemRegistered}
              onOpenExcelExport={() => handleOpenExportModal()}
            />
          </div>
        )}

        {/* TAB 2: INVENTORY TABLE */}
        {activeTab === 'inventory' && (
          <div className="space-y-5">
            <InventoryTable
              items={items}
              stats={stats}
              onUpdateItem={handleUpdateItem}
              onDeleteItem={handleDeleteItem}
              onOpenMovementModal={handleOpenMovement}
              onOpenAddNewModal={() => setIsAddNewModalOpen(true)}
              onImportItems={handleImportItems}
              onOpenExportModal={handleOpenExportModal}
            />
          </div>
        )}

        {/* TAB 3: BARCODE / QR GENERATOR */}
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

        {/* TAB 4: OPERATION LOGS */}
        {activeTab === 'logs' && (
          <div className="space-y-5">
            <MovementHistoryView items={items} />
          </div>
        )}
      </main>

      {/* Bottom Mobile Navigation (compact <=15% aggregate sticky cap, safe-area aware for iPhone 16/17/18 & Android) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 border-t border-slate-800 backdrop-blur-md px-1.5 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around">
        <button
          onClick={() => setActiveTab('scanner')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] min-w-[56px] px-2 rounded-xl text-[10px] font-medium transition-colors ${
            activeTab === 'scanner' ? 'text-emerald-400 font-bold bg-emerald-500/10' : 'text-slate-400'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>Сканер</span>
        </button>

        <button
          onClick={() => setActiveTab('inventory')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] min-w-[56px] px-2 rounded-xl text-[10px] font-medium transition-colors ${
            activeTab === 'inventory' ? 'text-emerald-400 font-bold bg-emerald-500/10' : 'text-slate-400'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Реестр ({items.length})</span>
        </button>

        <button
          onClick={() => handleOpenExportModal()}
          className="flex flex-col items-center justify-center gap-0.5 min-h-[46px] min-w-[64px] px-2.5 rounded-xl text-[10px] font-bold text-slate-950 bg-emerald-400 active:scale-[0.97]"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>WhatsApp</span>
        </button>

        <button
          onClick={() => setActiveTab('logs')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] min-w-[56px] px-2 rounded-xl text-[10px] font-medium transition-colors ${
            activeTab === 'logs' ? 'text-emerald-400 font-bold bg-emerald-500/10' : 'text-slate-400'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Движение</span>
        </button>

        <button
          onClick={() => setActiveTab('generator')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] min-w-[52px] px-2 rounded-xl text-[10px] font-medium transition-colors ${
            activeTab === 'generator' ? 'text-emerald-400 font-bold bg-emerald-500/10' : 'text-slate-400'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Код</span>
        </button>
      </nav>

      {/* Modals */}
      <MovementModal
        item={editingItem}
        isOpen={isMovementModalOpen}
        onClose={() => {
          setIsMovementModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleUpdateItem}
      />

      <AddNewItemModal
        isOpen={isAddNewModalOpen}
        onClose={() => setIsAddNewModalOpen(false)}
        onAdd={handleItemRegistered}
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
            <span>КаргоСклад · Сканирование и учет товаров из Китая, США, РФ и других стран</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => handleOpenExportModal()}
              className="text-emerald-400 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Сохранить в Excel (.xlsx) / Отправить в WhatsApp</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
