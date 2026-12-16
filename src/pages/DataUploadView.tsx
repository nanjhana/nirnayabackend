import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { CsvImportResult } from '../types';
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  RefreshCw,
  Check,
  ShieldCheck,
  AlertTriangle,
  Loader2,
} from 'lucide-react';

type UploadCategory = 'orders' | 'products' | 'inventory' | 'returns';

const SAMPLE_TEMPLATES: Record<UploadCategory, string> = {
  orders:
    'order_id,sku,order_date,customer_name,city,customer_pincode,channel,payment_method,qty,selling_price,courier_cost\n' +
    `ORD-CSV-${Math.floor(1000 + Math.random() * 8999)},SKU-DEMO-01,${new Date().toISOString().slice(0, 10)},Ananya Verma,Bengaluru,560001,amazon,PREPAID,1,999,85\n` +
    `ORD-CSV-${Math.floor(1000 + Math.random() * 8999)},SKU-DEMO-02,${new Date().toISOString().slice(0, 10)},Rohit Mehra,Jaipur,302001,meesho,COD,2,1499,115`,
  products:
    'sku,name,category,base_price,selling_price,cost_price,stock_quantity,reorder_level,daily_velocity\n' +
    'CSV-KUR-901,Jaipur Mulmul Cotton Kurta,Kurtas,1499,1099,520,45,15,1.8\n' +
    'CSV-EAR-902,Oxidized Silver Jhumka Set,Accessories,599,399,140,80,20,2.4',
  inventory:
    'sku,stock_quantity\n' +
    'CSV-KUR-901,60\n' +
    'CSV-EAR-902,95',
  returns:
    'order_id,status,return_reason\n' +
    'ORD-SAMPLE-1,Returned,Size / Fit Mismatch',
};

export const DataUploadView: React.FC = () => {
  const { orders, products, importCsv, language, t, addToast, triggerConfetti } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<UploadCategory>('orders');
  const [lastResult, setLastResult] = useState<CsvImportResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const buildSampleForSeller = (cat: UploadCategory): string => {
    const firstSku = products[0]?.sku || 'CSV-DEMO-01';
    const firstOrderId = orders[0]?.orderId || 'ORD-98230';
    const today = new Date().toISOString().slice(0, 10);

    if (cat === 'orders') {
      const rand1 = Math.floor(10000 + Math.random() * 89999);
      const rand2 = Math.floor(10000 + Math.random() * 89999);
      return (
        'order_id,sku,order_date,customer_name,city,customer_pincode,channel,payment_method,qty,selling_price,courier_cost\n' +
        `ORD-${rand1},${firstSku},${today},Sneha Iyer,Bengaluru,560034,amazon,PREPAID,1,${products[0]?.sellingPrice || 899},85\n` +
        `ORD-${rand2},${firstSku},${today},Vikash Rao,Lucknow,226001,meesho,COD,1,${products[0]?.sellingPrice || 899},110`
      );
    }
    if (cat === 'inventory') {
      return `sku,stock_quantity\n${firstSku},${(products[0]?.stockQuantity || 25) + 15}`;
    }
    if (cat === 'returns') {
      return `order_id,status,return_reason\n${firstOrderId},Returned,Size / Fit Mismatch`;
    }
    return SAMPLE_TEMPLATES.products;
  };

  const runCsvImport = async (category: UploadCategory, fileName: string, csvText: string) => {
    setIsProcessing(true);
    setUploadError(null);
    try {
      const result = await importCsv(category, fileName, csvText);
      setLastResult(result);
      triggerConfetti();
      addToast(
        language === 'hi'
          ? `${fileName} सफलतापूर्वक आयात किया गया!`
          : language === 'kn'
          ? `${fileName} ಯಶಸ್ವಿಯಾಗಿ ಆಮದು ಮಾಡಲಾಗಿದೆ!`
          : `${fileName}: ${result.importedCount} created, ${result.updatedCount} updated (${result.healthScore}% health).`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to parse CSV file.';
      setUploadError(msg);
      addToast(msg, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      const msg = 'Please upload a UTF-8 .csv file (export Excel sheets as CSV first).';
      setUploadError(msg);
      addToast(msg, 'warning');
      return;
    }

    const csvText = await file.text();
    await runCsvImport(selectedCategory, file.name, csvText);
  };

  const handleImportSampleCsv = async () => {
    const csvText = buildSampleForSeller(selectedCategory);
    await runCsvImport(selectedCategory, `sample_${selectedCategory}.csv`, csvText);
  };

  const handleDownloadTemplate = () => {
    const csvContent = buildSampleForSeller(selectedCategory);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `nirnaya_${selectedCategory}_template.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    addToast(`Downloaded ${selectedCategory} CSV template.`, 'success');
  };

  const previewRows: Record<string, string | number>[] = lastResult
    ? lastResult.previewRows
    : orders.slice(0, 6).map((o) => ({
        orderId: o.orderId,
        sku: o.sku,
        qty: o.quantity,
        amount: `₹${o.amount}`,
        channel: o.channel,
        date: o.date,
      }));

  const previewColumns =
    previewRows.length > 0 ? Object.keys(previewRows[0]) : ['orderId', 'sku', 'qty', 'amount'];

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {t.dataUpload.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.dataUpload.subtitle}</p>
        </div>

        <button
          onClick={handleImportSampleCsv}
          disabled={isProcessing}
          type="button"
          className="text-xs font-medium px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 border border-slate-200 transition-colors flex items-center gap-1.5 self-start sm:self-auto cursor-pointer shadow-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#28B99B] ${isProcessing ? 'animate-spin' : ''}`} />
          <span>Import Sample {selectedCategory} CSV</span>
        </button>
      </div>

      {/* Category Selection Tabs */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-semibold text-slate-500 mr-2 uppercase tracking-wide">
          Dataset:
        </span>
        {(
          [
            { id: 'orders', label: t.dataUpload.categoryOrders },
            { id: 'products', label: t.dataUpload.categoryProducts },
            { id: 'inventory', label: t.dataUpload.categoryInventory },
            { id: 'returns', label: t.dataUpload.categoryReturns },
          ] as Array<{ id: UploadCategory; label: string }>
        ).map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            type="button"
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              selectedCategory === cat.id
                ? 'bg-[#073F35] text-white shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {uploadError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">CSV Import Error</p>
            <p className="text-rose-700 mt-0.5">{uploadError}</p>
          </div>
        </div>
      )}

      {/* Drag & Drop File Zone */}
      <div className="bg-white rounded-xl p-6 sm:p-8 border-2 border-dashed border-slate-200 text-center hover:border-slate-400 transition-colors">
        <input
          type="file"
          id="fileUploadInput"
          accept=".csv,text/csv"
          onChange={handleFileUpload}
          disabled={isProcessing}
          className="hidden"
        />
        <label
          htmlFor="fileUploadInput"
          className="cursor-pointer flex flex-col items-center justify-center space-y-2"
        >
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
            {isProcessing ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#073F35]" />
            ) : (
              <UploadCloud className="w-5 h-5 text-slate-700" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {isProcessing ? 'Parsing and importing CSV into database...' : t.dataUpload.dragDropText}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Accepts UTF-8 CSV exports for <strong className="uppercase">{selectedCategory}</strong>{' '}
              — rows are validated, deduplicated, and saved to your seller store
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-medium shadow-xs transition-colors mt-2">
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#28B99B]" />
            <span>{t.dataUpload.browseFiles}</span>
          </span>
        </label>
      </div>

      {/* Upload Health & Hygiene Verification Results */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
              {t.dataUpload.healthScore}
            </span>
            <div className="text-2xl font-bold text-emerald-700 mt-0.5 tabular-nums">
              {lastResult ? `${lastResult.healthScore}% Ready` : 'Ready'}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {lastResult
                ? `${lastResult.importedCount} added · ${lastResult.updatedCount} updated`
                : `${orders.length} orders · ${products.length} SKUs active`}
            </p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center font-bold">
            <ShieldCheck className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
              {t.dataUpload.checkMissing}
            </span>
            <div className="text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
              {lastResult ? lastResult.missingValues : 0} Null Cells
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {lastResult && lastResult.missingValues > 0
                ? 'Empty CSV cells defaulted safely'
                : 'All mandatory attributes present'}
            </p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
            <Check className="w-4 h-4 text-emerald-600" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
              {t.dataUpload.checkDuplicates}
            </span>
            <div className="text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
              {lastResult ? lastResult.duplicates : 0} Duplicates
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {lastResult && lastResult.duplicates > 0
                ? 'Duplicate order IDs skipped cleanly'
                : 'Zero overlapping records'}
            </p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
            <Check className="w-4 h-4 text-emerald-600" />
          </div>
        </div>
      </div>

      {/* Records Preview Table */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t.dataUpload.recordsPreview} (
              {lastResult ? lastResult.fileName : 'Live Store Orders Preview'})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {lastResult
                ? `Parsed ${lastResult.totalRows} CSV rows for ${lastResult.category}`
                : 'Showing recent verified records from your seller ledger'}
            </p>
          </div>

          <button
            onClick={handleDownloadTemplate}
            type="button"
            className="text-xs font-semibold text-[#073F35] hover:text-[#0B5145] flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#28B99B]" />
            <span>Download {selectedCategory} CSV Template</span>
          </button>
        </div>

        {previewRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No imported rows yet. Download a template or upload a CSV file above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                  {previewColumns.map((col) => (
                    <th key={col} className="py-2.5 px-4">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-mono">
                {previewRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                    {previewColumns.map((col) => (
                      <td key={col} className="py-2.5 px-4 tabular-nums">
                        {String(row[col] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
