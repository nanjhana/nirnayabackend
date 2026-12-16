import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { X, Search, Package } from 'lucide-react';

export const StockView: React.FC = () => {
  const { products, user, updateProduct, language, t, addToast, triggerConfetti, setCurrentTab } =
    useApp();

  const [poModalProduct, setPoModalProduct] = useState<Product | null>(null);
  const [poQuantity, setPoQuantity] = useState(50);
  const [savingPo, setSavingPo] = useState(false);
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'dead'>('all');
  const [search, setSearch] = useState('');

  const totalStock = products.reduce((acc, p) => acc + p.stockQuantity, 0);
  const lowStockItems = products.filter((p) => p.stockQuantity <= p.reorderLevel);
  const overstockedItems = products.filter(
    (p) => p.daysOfStockLeft > 60 && p.lifecycleStage !== 'dead'
  );
  const deadStockItems = products.filter((p) => p.lifecycleStage === 'dead');
  const deadCapital = deadStockItems.reduce(
    (sum, p) => sum + p.stockQuantity * p.costPrice,
    0
  );

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (stockFilter === 'low') return p.stockQuantity <= p.reorderLevel;
    if (stockFilter === 'dead') return p.lifecycleStage === 'dead';
    return true;
  });

  const handleOpenPO = (prod: Product) => {
    setPoModalProduct(prod);
    setPoQuantity(Math.max(10, prod.reorderLevel * 2 || 40));
  };

  const handleConfirmPO = async () => {
    if (!poModalProduct) return;
    setSavingPo(true);
    try {
      const newQty = poModalProduct.stockQuantity + poQuantity;
      await updateProduct(poModalProduct.id, { stockQuantity: newQty });

      triggerConfetti();
      addToast(
        language === 'hi'
          ? `${poModalProduct.nameHi} के लिए खरीद आर्डर तैयार किया गया!`
          : language === 'kn'
          ? `${poModalProduct.nameKn} ಗೆ ಖರೀದಿ ಆರ್ಡರ್ ಅನುಮೋದಿಸಲಾಗಿದೆ!`
          : `Restocked +${poQuantity} pcs for ${poModalProduct.name} (New stock: ${newQty} pcs)`,
        'success'
      );
      setPoModalProduct(null);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to update stock.', 'error');
    } finally {
      setSavingPo(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {t.stockView.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.stockView.subtitle}</p>
        </div>
      </div>

      {/* 4 Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/90">
          <span className="text-xs font-medium text-slate-500">
            {t.stockView.availableStock}
          </span>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {totalStock.toLocaleString('en-IN')} pcs
          </div>
          <span className="text-xs text-slate-400 mt-1 block">
            {user.hubLocation || 'Primary Warehouse'}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/90">
          <span className="text-xs font-medium text-[#F18D78]">
            {t.stockView.outOfStockSoon}
          </span>
          <div className="text-2xl font-bold text-[#F18D78] tabular-nums mt-1">
            {lowStockItems.length} {lowStockItems.length === 1 ? 'SKU' : 'SKUs'}
          </div>
          <span className="text-xs text-[#F18D78] mt-1 block font-medium">
            At or below reorder point
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/90">
          <span className="text-xs font-medium text-slate-500">
            {t.stockView.overstocked}
          </span>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {overstockedItems.length} {overstockedItems.length === 1 ? 'SKU' : 'SKUs'}
          </div>
          <span className="text-xs text-slate-400 mt-1 block">&gt; 60 days of stock on hand</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/90">
          <span className="text-xs font-medium text-slate-500">
            {t.stockView.deadStock}
          </span>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {deadStockItems.length} {deadStockItems.length === 1 ? 'SKU' : 'SKUs'} (₹
            {deadCapital.toLocaleString('en-IN')})
          </div>
          <span className="text-xs text-slate-400 mt-1 block">Trapped inventory capital</span>
        </div>
      </div>

      {/* Warehouse Inventory Table */}
      <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Warehouse Stock Status & Reorder Planner
            </h3>
            <p className="text-xs text-slate-500">
              Monitor days of stock left and prevent stockout losses
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-xs">
              <button
                onClick={() => setStockFilter('all')}
                type="button"
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  stockFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600'
                }`}
              >
                All ({products.length})
              </button>
              <button
                onClick={() => setStockFilter('low')}
                type="button"
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  stockFilter === 'low'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600'
                }`}
              >
                Low Stock ({lowStockItems.length})
              </button>
              <button
                onClick={() => setStockFilter('dead')}
                type="button"
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  stockFilter === 'dead'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600'
                }`}
              >
                Dead Stock ({deadStockItems.length})
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter SKU..."
                className="pl-8 pr-3 py-1 text-xs rounded-md border border-slate-200 focus:outline-none focus:border-[#073F35] w-36"
              />
            </div>
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">No stock records to display</div>
            <p className="text-xs text-slate-500">
              {products.length === 0
                ? 'Add products or import your inventory CSV to manage reorder points.'
                : 'Try clearing the stock filter or search query.'}
            </p>
            {products.length === 0 && (
              <button
                onClick={() => setCurrentTab('products')}
                type="button"
                className="px-3 py-1.5 rounded-lg bg-[#073F35] text-white text-xs font-semibold cursor-pointer"
              >
                Go to Products
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-2.5 px-4">Product Name</th>
                  <th className="py-2.5 px-3">Available Stock</th>
                  <th className="py-2.5 px-3">Sales Speed</th>
                  <th className="py-2.5 px-3">Days Remaining</th>
                  <th className="py-2.5 px-3">Reorder Point</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredProducts.map((p) => {
                  const isLow = p.stockQuantity <= p.reorderLevel;
                  const isDead = p.lifecycleStage === 'dead';

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">
                          {language === 'hi'
                            ? p.nameHi
                            : language === 'kn'
                            ? p.nameKn
                            : p.name}
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">{p.sku}</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium text-slate-900 tabular-nums">
                        {p.stockQuantity} pcs
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 tabular-nums">
                        {p.dailyVelocity} pcs / day
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold tabular-nums">
                        <span
                          className={
                            isLow ? 'text-[#F18D78]' : isDead ? 'text-slate-400' : 'text-[#073F35]'
                          }
                        >
                          {p.daysOfStockLeft > 90 ? '90+ days' : `${p.daysOfStockLeft} days`}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 tabular-nums">
                        Trigger at {p.reorderLevel} pcs
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          onClick={() => handleOpenPO(p)}
                          type="button"
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            isLow
                              ? 'bg-[#073F35] hover:bg-[#0B5145] text-white shadow-2xs'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          }`}
                        >
                          Restock
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PO Creation Modal */}
      {poModalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-2xs">
          <div className="bg-white rounded-xl p-5 max-w-sm w-full shadow-xl border border-slate-200 text-slate-900 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-sm">Create Restock Purchase Order</h3>
              <button
                type="button"
                onClick={() => setPoModalProduct(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-1">
              <p className="font-semibold text-slate-900">
                {language === 'hi'
                  ? poModalProduct.nameHi
                  : language === 'kn'
                  ? poModalProduct.nameKn
                  : poModalProduct.name}
              </p>
              <p className="text-slate-500 font-mono text-[11px]">
                {poModalProduct.sku} · Current Stock: {poModalProduct.stockQuantity} pcs
              </p>
              <p className="text-slate-500 text-[11px]">
                Vendor unit cost: ₹{poModalProduct.costPrice.toLocaleString('en-IN')}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Order Quantity (pieces)
              </label>
              <input
                type="number"
                min={1}
                max={2000}
                value={poQuantity}
                onChange={(e) => setPoQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full px-3 py-1.5 rounded-md border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#073F35] font-mono tabular-nums"
              />
              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                Total PO cost: ₹{(poQuantity * poModalProduct.costPrice).toLocaleString('en-IN')}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPoModalProduct(null)}
                className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingPo}
                onClick={handleConfirmPO}
                className="px-3 py-1.5 bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white text-xs font-semibold rounded-md shadow-2xs transition-colors cursor-pointer"
              >
                {savingPo ? 'Updating Stock...' : 'Confirm Order'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
