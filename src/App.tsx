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
import { InventoryItem } from './types/inventory';
import {
  loadInventory,
  saveInventory,
  calculateInventoryStats
} from './utils/inventoryStorage';
import { exportInventoryToExcel } from './utils/excelService';
import {
  QrCode,
  Package,
  History,
  Sparkles,
  FileSpreadsheet,
  Globe2,
  Lock,
  Download
} from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<'scanner' | 'inventory' | 'generator' | 'logs'>('scanner');
  const [items, setItems] = useState<InventoryItem[]>(() => loadInventory());

  // Modals
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [isMovementModalOpen, setIsMovementModalOpen] = useState(false);
  const [isAddNewModalOpen, setIsAddNewModalOpen] = useState(false);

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

  const handleDownloadExcel = () => {
    exportInventoryToExcel(items, 'Sklad_Import_Tovarov');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-slate-950">
      {/* Top Bar Header */}
      <WarehouseHeader
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onDownloadExcel={handleDownloadExcel}
        totalItemsCount={items.length}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-20 md:pb-10">
        {/* TAB 1: CARGO SCANNER */}
        {activeTab === 'scanner' && (
          <div className="space-y-6">
            <CargoScanner
              onItemRegistered={handleItemRegistered}
              onOpenExcelExport={handleDownloadExcel}
            />
          </div>
        )}

        {/* TAB 2: INVENTORY TABLE */}
        {activeTab === 'inventory' && (
          <div className="space-y-6">
            <InventoryTable
              items={items}
              stats={stats}
              onUpdateItem={handleUpdateItem}
              onDeleteItem={handleDeleteItem}
              onOpenMovementModal={handleOpenMovement}
              onOpenAddNewModal={() => setIsAddNewModalOpen(true)}
              onImportItems={handleImportItems}
            />
          </div>
        )}

        {/* TAB 3: BARCODE / QR GENERATOR */}
        {activeTab === 'generator' && (
          <div className="space-y-6">
            <div className="border-b border-slate-800 pb-3">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-400" />
                <span>Печать Штрих-кодов и Маркировка Грузов</span>
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Генерация 1D штрих-кодов (Code 128 / артикулов) и 2D QR-кодов для наклейки на коробки и упаковки.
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
          <div className="space-y-6">
            <MovementHistoryView items={items} />
          </div>
        )}
      </main>

      {/* Bottom Mobile Navigation (15% sticky cap, touch-friendly) */}
      <div className="md:hidden sticky bottom-0 z-40 bg-slate-950/95 border-t border-slate-800 backdrop-blur-md px-3 py-2 flex items-center justify-around">
        <button
          onClick={() => setActiveTab('scanner')}
          className={`flex flex-col items-center gap-1 p-1 text-[10px] font-medium transition-colors ${
            activeTab === 'scanner' ? 'text-emerald-400 font-bold' : 'text-slate-400'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>Сканер</span>
        </button>

        <button
          onClick={() => setActiveTab('inventory')}
          className={`flex flex-col items-center gap-1 p-1 text-[10px] font-medium transition-colors ${
            activeTab === 'inventory' ? 'text-emerald-400 font-bold' : 'text-slate-400'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Реестр ({items.length})</span>
        </button>

        <button
          onClick={handleDownloadExcel}
          className="flex flex-col items-center gap-1 p-1 text-[10px] font-bold text-emerald-400"
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
          <span>Excel</span>
        </button>

        <button
          onClick={() => setActiveTab('logs')}
          className={`flex flex-col items-center gap-1 p-1 text-[10px] font-medium transition-colors ${
            activeTab === 'logs' ? 'text-emerald-400 font-bold' : 'text-slate-400'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Движение</span>
        </button>

        <button
          onClick={() => setActiveTab('generator')}
          className={`flex flex-col items-center gap-1 p-1 text-[10px] font-medium transition-colors ${
            activeTab === 'generator' ? 'text-emerald-400 font-bold' : 'text-slate-400'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Код</span>
        </button>
      </div>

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

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-5 px-6 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Globe2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>КаргоСклад · Сканирование и учет товаров из США, Китая, РФ и других стран</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleDownloadExcel}
              className="text-emerald-400 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Экспорт всей базы в Excel (.xlsx)</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
