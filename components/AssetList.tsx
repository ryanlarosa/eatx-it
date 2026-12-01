
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Asset, ASSET_STATUSES, AssetStatus } from '../types';
import { Edit2, Trash2, Search, MapPin, Tag, User, Upload, AlertTriangle, Lock, Building2, Columns, Check, RefreshCw, ChevronLeft, ChevronRight, FileSpreadsheet, FileOutput, QrCode, X, CheckCircle2, Copy, ChevronsLeft, ChevronsRight, ShoppingCart, Loader2 } from 'lucide-react';
import { importAssetsBulk, getAppConfig, saveAppConfig, getVenues, syncVenuesFromLocations, getEmployees, syncEmployeesFromAssets, getCurrentUserProfile, getSandboxStatus, markAssetVerified, unverifyAsset } from '../services/storageService';
import ConfirmModal from './ui/ConfirmModal';

interface AssetListProps {
  assets: Asset[];
  onEdit: (asset: Asset) => void;
  onDuplicate: (asset: Asset) => void;
  onDelete: (id: string) => void;
}

type ColumnId = 'serialNumber' | 'category' | 'status' | 'location' | 'department' | 'assignedEmployee' | 'purchaseCost';

interface ColumnConfig {
    id: ColumnId;
    label: string;
    defaultVisible: boolean;
}

const AVAILABLE_COLUMNS: ColumnConfig[] = [
    { id: 'serialNumber', label: 'SERIAL NO.', defaultVisible: true },
    { id: 'category', label: 'CATEGORY', defaultVisible: true },
    { id: 'status', label: 'STATUS', defaultVisible: true },
    { id: 'location', label: 'LOCATION', defaultVisible: true },
    { id: 'department', label: 'DEPARTMENT', defaultVisible: true },
    { id: 'assignedEmployee', label: 'ASSIGNED TO', defaultVisible: true },
    { id: 'purchaseCost', label: 'COST', defaultVisible: true },
];

const AssetList: React.FC<AssetListProps> = ({ assets, onEdit, onDuplicate, onDelete }) => {
  const [searchTerm, setSearchTerm] = useState(() => localStorage.getItem('eatx_filter_search') || '');
  const [filterStatus, setFilterStatus] = useState<string>(() => localStorage.getItem('eatx_filter_status') || 'All');
  const [filterCategory, setFilterCategory] = useState<string>(() => localStorage.getItem('eatx_filter_category') || 'All');
  const [filterLocation, setFilterLocation] = useState<string>(() => localStorage.getItem('eatx_filter_location') || 'All');
  const [filterSerial, setFilterSerial] = useState(() => localStorage.getItem('eatx_filter_serial') || '');
  const [filterEmployee, setFilterEmployee] = useState(() => localStorage.getItem('eatx_filter_employee') || '');
  const [filterSupplier, setFilterSupplier] = useState(() => localStorage.getItem('eatx_filter_supplier') || '');
  const [filterAudit, setFilterAudit] = useState<'All' | 'Verified' | 'Unverified'>('All');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const currentYear = new Date().getFullYear().toString();
  const isVerifiedThisYear = (a: Asset) => Boolean(a.lastAuditedAt?.startsWith(currentYear));

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const [visibleColumns, setVisibleColumns] = useState<Record<ColumnId, boolean>>(() => {
      const saved = localStorage.getItem('eatx_table_columns');
      if (saved) return JSON.parse(saved);
      const defaults: any = {};
      AVAILABLE_COLUMNS.forEach(col => defaults[col.id] = col.defaultVisible);
      return defaults;
  });
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const columnMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isImporting, setIsImporting] = useState(false);
  const [showImportSuccess, setShowImportSuccess] = useState<number | null>(null);
  const [pendingDeleteAsset, setPendingDeleteAsset] = useState<Asset | null>(null);
  const [isDeletingAsset, setIsDeletingAsset] = useState(false);
  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);

  const user = getCurrentUserProfile();
  const canEdit = user?.role === 'admin' || user?.role === 'technician' || user?.role === 'sandbox_user';
  const isSandbox = getSandboxStatus();

  useEffect(() => {
    const loadConfig = async () => {
        const config = await getAppConfig();
        setCategories(config.categories);
        setLocations(config.locations);
        setDepartments(config.departments || []);
    };
    loadConfig();
    
    const handleClickOutside = (event: MouseEvent) => {
        if (columnMenuRef.current && !columnMenuRef.current.contains(event.target as Node)) {
            setShowColumnMenu(false);
        }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    localStorage.setItem('eatx_filter_search', searchTerm);
    localStorage.setItem('eatx_filter_status', filterStatus);
    localStorage.setItem('eatx_filter_category', filterCategory);
    localStorage.setItem('eatx_filter_location', filterLocation);
    localStorage.setItem('eatx_filter_serial', filterSerial);
    localStorage.setItem('eatx_filter_employee', filterEmployee);
    localStorage.setItem('eatx_filter_supplier', filterSupplier);
    setCurrentPage(1);
  }, [searchTerm, filterStatus, filterCategory, filterLocation, filterSerial, filterEmployee, filterSupplier]);

  const auditStats = useMemo(() => {
    const activeFleet = assets.filter(a => a.status !== 'Retired');
    const verified = activeFleet.filter(isVerifiedThisYear).length;
    const total = activeFleet.length;
    const pct = total ? Math.round((verified / total) * 100) : 0;
    return { verified, total, pct };
  }, [assets]);

  const handleToggleVerifyAsset = async (e: React.MouseEvent, asset: Asset) => {
    e.stopPropagation();
    if (!canEdit) return;
    setVerifyingId(asset.id);
    try {
      if (isVerifiedThisYear(asset)) {
        await unverifyAsset(asset.id);
      } else {
        await markAssetVerified(asset.id, asset.name);
      }
    } finally {
      setVerifyingId(null);
    }
  };

  const filteredAssets = useMemo(() => {
    return assets.filter(asset => {
        const matchesSearch = asset.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              asset.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                              (asset.assetTag || '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = filterStatus === 'All' || asset.status === filterStatus;
        const matchesCategory = filterCategory === 'All' || asset.category === filterCategory;
        const matchesLocation = filterLocation === 'All' || asset.location === filterLocation;
        const matchesSerial = filterSerial === '' || (asset.serialNumber && asset.serialNumber.toLowerCase().includes(filterSerial.toLowerCase()));
        const matchesEmployee = filterEmployee === '' || (asset.assignedEmployee && asset.assignedEmployee.toLowerCase().includes(filterEmployee.toLowerCase()));
        const matchesSupplier = filterSupplier === '' || (asset.supplier && asset.supplier.toLowerCase().includes(filterSupplier.toLowerCase()));
        const matchesAudit = filterAudit === 'All' || (filterAudit === 'Verified' ? isVerifiedThisYear(asset) : !isVerifiedThisYear(asset));
        return matchesSearch && matchesStatus && matchesCategory && matchesLocation && matchesSerial && matchesEmployee && matchesSupplier && matchesAudit;
    });
  }, [assets, searchTerm, filterStatus, filterCategory, filterLocation, filterSerial, filterEmployee, filterSupplier, filterAudit]);

  const totalPages = Math.ceil(filteredAssets.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, filteredAssets.length);
  const paginatedAssets = filteredAssets.slice(startIndex, endIndex);

  const toggleColumn = (id: ColumnId) => {
      const updated = { ...visibleColumns, [id]: !visibleColumns[id] };
      setVisibleColumns(updated);
      localStorage.setItem('eatx_table_columns', JSON.stringify(updated));
  };

  const handleDownloadTemplate = async () => {
    const ExcelJS = (await import('exceljs')).default;
    const workbook = new ExcelJS.Workbook();
    const validatorSheet = workbook.addWorksheet('Validators');
    validatorSheet.state = 'hidden';
    validatorSheet.getColumn(1).values = ['Categories', ...categories];
    validatorSheet.getColumn(2).values = ['Locations', ...locations];
    validatorSheet.getColumn(3).values = ['Statuses', ...ASSET_STATUSES];
    validatorSheet.getColumn(4).values = ['Departments', ...(departments.length > 0 ? departments : ['N/A'])];

    const sheet = workbook.addWorksheet('Assets');
    sheet.columns = [
        { header: 'System ID', key: 'id', width: 30 }, { header: 'Asset Name', key: 'name', width: 30 },
        { header: 'Category', key: 'category', width: 25 }, { header: 'Status', key: 'status', width: 15 },
        { header: 'Location', key: 'location', width: 25 }, { header: 'Department', key: 'department', width: 20 },
        { header: 'Serial Number', key: 'serialNumber', width: 20 }, { header: 'Supplier', key: 'supplier', width: 25 },
        { header: 'Cost', key: 'cost', width: 15 }, { header: 'Purchase Date', key: 'purchaseDate', width: 25 },
        { header: 'Assigned To', key: 'assignedEmployee', width: 25 }, { header: 'Description', key: 'description', width: 40 },
        { header: 'Printer IP', key: 'printerIp', width: 18 }, { header: 'Printer Password', key: 'printerPassword', width: 20 },
    ];
    
    for (let i = 2; i <= 1000; i++) {
        sheet.getCell(`C${i}`).dataValidation = { type: 'list', allowBlank: true, formulae: [`Validators!$A$2:$A$${categories.length + 1}`] };
        sheet.getCell(`D${i}`).dataValidation = { type: 'list', allowBlank: false, formulae: [`Validators!$C$2:$C$${ASSET_STATUSES.length + 1}`] };
        sheet.getCell(`D${i}`).value = 'Active';
        sheet.getCell(`E${i}`).dataValidation = { type: 'list', allowBlank: true, formulae: [`Validators!$B$2:$B$${locations.length + 1}`] };
        sheet.getCell(`F${i}`).dataValidation = { type: 'list', allowBlank: true, formulae: [`Validators!$D$2:$D$${Math.max(2, departments.length + 1)}`] };
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'AssetTrack_Import_Template.xlsx'; a.click();
    window.URL.revokeObjectURL(url);
  };

  const handleExportData = async () => {
      const ExcelJS = (await import('exceljs')).default;
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Assets Backup');
      sheet.columns = [
        { header: 'System ID', key: 'id' }, { header: 'Asset Name', key: 'name' }, { header: 'Category', key: 'category' },
        { header: 'Status', key: 'status' }, { header: 'Location', key: 'location' }, { header: 'Department', key: 'department' },
        { header: 'Serial Number', key: 'serialNumber' }, { header: 'Supplier', key: 'supplier' }, { header: 'Cost', key: 'cost' },
        { header: 'Purchase Date', key: 'purchaseDate' }, { header: 'Assigned Employee', key: 'assignedEmployee' }, { header: 'Description', key: 'description' },
        { header: 'Printer IP', key: 'printerIp' }, { header: 'Printer Password', key: 'printerPassword' }
      ];
      assets.forEach(asset => {
          sheet.addRow({
              id: asset.id, name: asset.name, category: asset.category, status: asset.status, location: asset.location,
              department: asset.department, serialNumber: asset.serialNumber, supplier: asset.supplier,
              cost: asset.purchaseCost, purchaseDate: asset.purchaseDate, assignedEmployee: asset.assignedEmployee, description: asset.description,
              printerIp: asset.printerIp || '', printerPassword: asset.printerPassword || ''
          });
      });
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `AssetTrack_Backup_${new Date().toISOString().split('T')[0]}.xlsx`; a.click();
      window.URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEdit) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingImportFile(file);
  };

  const executeFileImport = async () => {
    if (!canEdit || !pendingImportFile) return;
    const file = pendingImportFile;
    setPendingImportFile(null);
    setIsImporting(true);
    try {
        const ExcelJS = (await import('exceljs')).default;
        const buffer = await file.arrayBuffer();
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(buffer);
        const sheet = workbook.getWorksheet('Assets') || workbook.worksheets[0];
        const newAssets: Asset[] = [];

        sheet.eachRow((row: any, rowNumber: number) => {
            if (rowNumber === 1) return;
            const getVal = (idx: number) => {
                const cell = row.getCell(idx);
                if (cell.value && typeof cell.value === 'object' && 'text' in (cell.value as any)) return (cell.value as any).text;
                return cell.value ? String(cell.value).trim() : '';
            };
            const sysId = getVal(1);
            const name = getVal(2);
            if (!name) return;
            newAssets.push({
                id: sysId || 'ast-' + Math.random().toString(36).substr(2, 9),
                name: name, category: getVal(3) || 'Other', status: (ASSET_STATUSES.includes(getVal(4) as AssetStatus) ? getVal(4) : 'Active') as AssetStatus,
                location: getVal(5) || 'Head Office', department: getVal(6) || '', serialNumber: getVal(7) || '', supplier: getVal(8) || '',
                purchaseCost: getVal(9) ? parseFloat(getVal(9)) : undefined, purchaseDate: getVal(10) || undefined, assignedEmployee: getVal(11) || '',
                description: getVal(12) || 'Imported via Excel',
                printerIp: getVal(13) || '',
                printerPassword: getVal(14) || '',
                lastUpdated: new Date().toISOString()
            });
        });

        if (newAssets.length > 0) {
            await importAssetsBulk(newAssets);

            // Auto-sync Categories, Locations/Venues, Departments & Employee IT Profiles into Firestore
            try {
                const currentConfig = await getAppConfig();
                const mergeUnique = (existing: string[] = [], incoming: (string | undefined)[]) => {
                    const map = new Map<string, string>();
                    existing.forEach(v => { const clean = v?.trim(); if (clean) map.set(clean.toLowerCase(), clean); });
                    incoming.forEach(v => { const clean = v?.trim(); if (clean && !map.has(clean.toLowerCase())) map.set(clean.toLowerCase(), clean); });
                    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
                };

                const nextCategories = mergeUnique(currentConfig.categories, newAssets.map(a => a.category));
                const nextLocations = mergeUnique(currentConfig.locations, newAssets.map(a => a.location));
                const nextDepartments = mergeUnique(currentConfig.departments, newAssets.map(a => a.department));

                await saveAppConfig({
                    categories: nextCategories,
                    locations: nextLocations,
                    departments: nextDepartments,
                });
                setCategories(nextCategories);
                setLocations(nextLocations);
                setDepartments(nextDepartments);

                const [existingVenues, existingEmployees] = await Promise.all([
                    getVenues().catch(() => []),
                    getEmployees().catch(() => []),
                ]);
                await Promise.all([
                    syncVenuesFromLocations(nextLocations, existingVenues),
                    syncEmployeesFromAssets(newAssets, existingEmployees),
                ]);
            } catch (syncErr) {
                console.warn('Partial config/venue/employee auto-sync warning:', syncErr);
            }

            setShowImportSuccess(newAssets.length);
        } else {
            alert("No valid data found in the spreadsheet.");
        }
    } catch (err) { console.error(err); alert("Error parsing file. Ensure it follows the template format."); } finally { setIsImporting(false); if (fileInputRef.current) fileInputRef.current.value = ''; }
  };

  const inputClass = "p-2 border border-[#C1C7D0] dark:border-[#2E3A4D] rounded bg-white dark:bg-[#0F141C] text-[#172B4D] dark:text-[#E6EDF5] focus:border-[#0052CC] outline-none text-[13px] transition-colors";

  return (
    <div className="space-y-5">
      {/* Year-End Physical Inventory Audit Bar */}
      <div className="bg-white dark:bg-[#161C26] border border-[#DFE3E8] dark:border-[#242E40] rounded p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#172B4D] dark:text-[#E6EDF5]">
              Year-End Inventory Audit ({currentYear})
            </span>
            <span className="font-mono tabular-nums text-[#5E6C84] dark:text-[#94A3B8]">
              {auditStats.verified} / {auditStats.total} verified ({auditStats.pct}%)
            </span>
          </div>
          <div className="w-full h-1.5 bg-[#EBECF0] dark:bg-[#242E40] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#00875A] rounded-full transition-all"
              style={{ width: `${auditStats.pct}%` }}
            />
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {(['All', 'Verified', 'Unverified'] as const).map(opt => (
            <button
              key={opt}
              onClick={() => { setFilterAudit(opt); setCurrentPage(1); }}
              className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                filterAudit === opt
                  ? 'bg-[#0052CC] text-white border-[#0052CC]'
                  : 'bg-white dark:bg-[#0F141C] text-[#5E6C84] dark:text-[#94A3B8] border-[#DFE3E8] dark:border-[#2A3444] hover:bg-[#F4F5F7]'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      {/* Search & Actions Bar */}
      <div className="flex flex-col md:flex-row items-center gap-2.5">
        <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B778C]" size={16} />
            <input 
                type="text" 
                aria-label="Search assets"
                placeholder="Search asset name, tag, description..." 
                className="w-full pl-9 pr-4 py-2 bg-white dark:bg-[#161C26] border border-[#C1C7D0] dark:border-[#2E3A4D] rounded text-[13px] text-[#172B4D] dark:text-[#E6EDF5] focus:border-[#0052CC] outline-none transition-colors"
                value={searchTerm} 
                onChange={e => setSearchTerm(e.target.value)} 
            />
        </div>
        
        <div className="flex items-center gap-2" ref={columnMenuRef}>
            <div className="relative">
                <button onClick={() => setShowColumnMenu(!showColumnMenu)} className="flex items-center gap-2 px-3.5 py-2 bg-white dark:bg-[#161C26] border border-[#DFE3E8] dark:border-[#2A3444] rounded text-[13px] font-medium text-[#172B4D] dark:text-[#E6EDF5] hover:bg-[#F4F5F7] dark:hover:bg-[#1D2534] transition-colors">
                    <Columns size={15} className="text-[#6B778C]" /> Columns
                </button>
                {showColumnMenu && (
                    <div className="absolute right-0 top-11 w-56 bg-white dark:bg-[#161C26] rounded shadow-lg border border-[#DFE3E8] dark:border-[#2A3444] z-50 overflow-hidden">
                        <div className="px-3 py-2 bg-[#F9FAFB] dark:bg-[#1B2230] border-b border-[#EBECF0] dark:border-[#242E40] text-[11px] font-semibold text-[#6B778C] uppercase tracking-wide">Toggle Columns</div>
                        <div className="p-1.5 space-y-0.5">
                            {AVAILABLE_COLUMNS.map(col => (
                                <label key={col.id} className="flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-[#F4F5F7] dark:hover:bg-[#1D2534] cursor-pointer text-xs text-[#172B4D] dark:text-[#E6EDF5] font-medium">
                                    <input type="checkbox" checked={visibleColumns[col.id]} onChange={() => toggleColumn(col.id)} className="rounded border-[#C1C7D0] text-[#0052CC]"/>
                                    {col.label}
                                </label>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {canEdit && (
                <div className="flex gap-1.5">
                    <button onClick={handleDownloadTemplate} className="p-2 bg-white dark:bg-[#161C26] border border-[#DFE3E8] dark:border-[#2A3444] rounded text-[#5E6C84] hover:text-[#D97706] transition-colors" title="Download Import Template"><FileSpreadsheet size={16}/></button>
                    <button onClick={() => fileInputRef.current?.click()} className="p-2 bg-white dark:bg-[#161C26] border border-[#DFE3E8] dark:border-[#2A3444] rounded text-[#5E6C84] hover:text-[#00875A] transition-colors" title="Import / Bulk Update">
                        {isImporting ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16}/>}
                    </button>
                    <button onClick={handleExportData} className="p-2 bg-white dark:bg-[#161C26] border border-[#DFE3E8] dark:border-[#2A3444] rounded text-[#5E6C84] hover:text-[#0052CC] transition-colors" title="Export Full Registry"><FileOutput size={16}/></button>
                    <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept=".xlsx, .xls" />
                </div>
            )}
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex flex-wrap md:flex-nowrap items-center gap-3">
          <input aria-label="Filter by serial number" placeholder="Serial No." value={filterSerial} onChange={e => setFilterSerial(e.target.value)} className={`${inputClass} flex-1 min-w-[120px]`} />
          <input aria-label="Filter by assigned employee" placeholder="Employee" value={filterEmployee} onChange={e => setFilterEmployee(e.target.value)} className={`${inputClass} flex-1 min-w-[120px]`} />
          <input aria-label="Filter by supplier" placeholder="Supplier" value={filterSupplier} onChange={e => setFilterSupplier(e.target.value)} className={`${inputClass} flex-1 min-w-[120px]`} />
          <select aria-label="Filter by category" value={filterCategory} onChange={e => setFilterCategory(e.target.value)} className={`${inputClass} flex-1 min-w-[140px]`}>
              <option value="All">All Categories</option>{categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select aria-label="Filter by status" value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className={`${inputClass} flex-1 min-w-[130px]`}>
              <option value="All">All Statuses</option>{ASSET_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <select aria-label="Filter by location" value={filterLocation} onChange={e => setFilterLocation(e.target.value)} className={`${inputClass} flex-1 min-w-[140px]`}>
              <option value="All">All Locations</option>{locations.map(l => <option key={l} value={l}>{l}</option>)}
          </select>
          <button onClick={() => { setSearchTerm(''); setFilterStatus('All'); setFilterCategory('All'); setFilterLocation('All'); setFilterSerial(''); setFilterEmployee(''); setFilterSupplier(''); }} className="flex items-center justify-center gap-1.5 text-xs font-medium text-[#5E6C84] hover:text-[#172B4D] dark:text-[#94A3B8] dark:hover:text-white transition-colors px-2 whitespace-nowrap">
              <RefreshCw size={13} /> Clear Filters
          </button>
      </div>

      {/* Table Container */}
      <div className="bg-white dark:bg-[#161C26] rounded border border-[#DFE3E8] dark:border-[#242E40] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1150px]">
            <thead>
              <tr className="border-b border-[#EBECF0] dark:border-[#242E40] bg-[#F9FAFB] dark:bg-[#1B2230]">
                <th className="p-3.5 pl-5 text-[11px] font-semibold uppercase tracking-wide text-[#6B778C] min-w-[180px]">Asset Name</th>
                {visibleColumns.serialNumber && <th className="p-3.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B778C]">Serial No.</th>}
                {visibleColumns.category && <th className="p-3.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B778C]">Category</th>}
                {visibleColumns.status && <th className="p-3.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B778C]">Status</th>}
                {visibleColumns.location && <th className="p-3.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B778C]">Location</th>}
                {visibleColumns.department && <th className="p-3.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B778C]">Department</th>}
                {visibleColumns.assignedEmployee && <th className="p-3.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B778C]">Assigned To</th>}
                {visibleColumns.purchaseCost && <th className="p-3.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B778C] whitespace-nowrap">Cost</th>}
                <th className="p-3.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B778C] whitespace-nowrap">Audit</th>
                <th className="p-3.5 pr-5 text-[11px] font-semibold uppercase tracking-wide text-[#6B778C] text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-slate-800/50">
              {paginatedAssets.map(asset => (
                <tr
                  key={asset.id}
                  onClick={() => onEdit(asset)}
                  className="group cursor-pointer hover:bg-slate-50/80 dark:hover:bg-blue-500/[0.04] transition-colors"
                >
                  <td className="p-4 pl-6 max-w-[240px]">
                    <div className="font-black text-slate-900 dark:text-slate-100 text-[12px] uppercase truncate group-hover:text-[#0052CC] dark:group-hover:text-[#4C9AFF] transition-colors" title={asset.name}>{asset.name}</div>
                  </td>
                  {visibleColumns.serialNumber && (
                    <td className="p-4 text-[11px] font-medium text-slate-500 dark:text-slate-400 max-w-[140px] truncate" title={asset.serialNumber || ''}>
                      {asset.serialNumber || '-'}
                    </td>
                  )}
                  {visibleColumns.category && (
                    <td className="p-4 max-w-[170px]">
                      <div className="flex items-center gap-1.5 text-[9px] font-black bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 px-2 py-1 rounded-md w-fit text-slate-600 dark:text-slate-300 uppercase truncate max-w-full">
                        <Tag size={10} className="text-slate-400 shrink-0"/> <span className="truncate">{asset.category}</span>
                      </div>
                    </td>
                  )}
                  {visibleColumns.status && (
                    <td className="p-4 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-tight border ${asset.status === 'Active' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                        {asset.status}
                      </span>
                    </td>
                  )}
                  {visibleColumns.location && (
                    <td className="p-4 text-[11px] font-bold text-slate-600 dark:text-slate-400 max-w-[150px] truncate" title={asset.location}>
                      <div className="flex items-center gap-1.5"><MapPin size={12} className="text-slate-300 shrink-0"/> <span className="truncate">{asset.location}</span></div>
                    </td>
                  )}
                  {visibleColumns.department && (
                    <td className="p-4 text-[11px] font-bold text-slate-500 dark:text-slate-500 max-w-[130px] truncate" title={asset.department || ''}>
                      <div className="flex items-center gap-1.5"><Building2 size={12} className="text-slate-300 shrink-0"/> <span className="truncate">{asset.department || '-'}</span></div>
                    </td>
                  )}
                  {visibleColumns.assignedEmployee && (
                    <td className="p-4 text-[11px] font-bold text-slate-600 dark:text-slate-400 max-w-[150px] truncate" title={asset.assignedEmployee || ''}>
                      <div className="flex items-center gap-1.5"><User size={12} className="text-slate-300 shrink-0"/> <span className="truncate">{asset.assignedEmployee || '-'}</span></div>
                    </td>
                  )}
                  {visibleColumns.purchaseCost && (
                    <td className="p-4 whitespace-nowrap">
                      <div className="text-[11px] text-slate-900 dark:text-slate-200">
                        {asset.purchaseCost ? (
                          <span className="inline-flex items-center gap-1">
                            <span className="text-[9px] text-slate-400 font-bold uppercase">AED</span> 
                            <span className="font-black tabular-nums">{asset.purchaseCost.toLocaleString(undefined, {minimumFractionDigits: 0})}</span>
                          </span>
                        ) : '-'}
                      </div>
                    </td>
                  )}
                  <td className="p-4 whitespace-nowrap">
                    {isVerifiedThisYear(asset) ? (
                      canEdit ? (
                        <button
                          type="button"
                          onClick={(e) => handleToggleVerifyAsset(e, asset)}
                          disabled={verifyingId === asset.id}
                          title={`Verified on ${new Date(asset.lastAuditedAt!).toLocaleDateString()} by ${asset.lastAuditedBy || 'IT'} — click to unverify`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-[#00875A] hover:bg-amber-50 hover:text-amber-700 dark:bg-emerald-900/20 dark:text-[#36B37E] dark:hover:bg-amber-900/20 dark:hover:text-amber-400 border border-emerald-200/70 dark:border-emerald-800/40 transition-colors"
                        >
                          {verifyingId === asset.id ? <Loader2 size={11} className="animate-spin"/> : <CheckCircle2 size={12} />}
                          Verified
                        </button>
                      ) : (
                        <span
                          title={`Verified on ${new Date(asset.lastAuditedAt!).toLocaleDateString()} by ${asset.lastAuditedBy || 'IT'}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-[#00875A] dark:bg-emerald-900/20 dark:text-[#36B37E]"
                        >
                          <CheckCircle2 size={12} /> Verified
                        </span>
                      )
                    ) : canEdit ? (
                      <button
                        type="button"
                        onClick={(e) => handleToggleVerifyAsset(e, asset)}
                        disabled={verifyingId === asset.id}
                        title="Mark physically verified for year-end inventory"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border border-[#C1C7D0] dark:border-[#2E3A4D] text-[#42526E] dark:text-[#CBD5E1] hover:border-[#00875A] hover:text-[#00875A] transition-colors"
                      >
                        {verifyingId === asset.id ? <Loader2 size={11} className="animate-spin"/> : <CheckCircle2 size={11} />}
                        Verify
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">—</span>
                    )}
                  </td>
                  <td className="p-4 pr-6 text-right whitespace-nowrap">
                    {canEdit && (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onEdit(asset); }}
                          title="Edit Asset"
                          className="p-1.5 text-slate-400 hover:text-blue-500 transition-colors"
                        >
                          <Edit2 size={14}/>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onDuplicate(asset); }}
                          title="Duplicate Asset"
                          className="p-1.5 text-slate-400 hover:text-indigo-500 transition-colors"
                        >
                          <Copy size={14}/>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setPendingDeleteAsset(asset); }}
                          title="Delete Asset"
                          aria-label={`Delete ${asset.name}`}
                          className="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
                        >
                          <Trash2 size={14}/>
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {filteredAssets.length === 0 && (
                <tr>
                  <td colSpan={11} className="p-20 text-center text-slate-400 font-bold text-xs uppercase tracking-[0.2em] opacity-30">No matching records</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Footer */}
      <div className="bg-white dark:bg-[#161C26] rounded border border-[#DFE3E8] dark:border-[#242E40] px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#5E6C84] dark:text-[#94A3B8]">Rows:</span>
                  <select 
                    aria-label="Rows per page"
                    value={itemsPerPage} 
                    onChange={e => { setItemsPerPage(parseInt(e.target.value)); setCurrentPage(1); }}
                    className="bg-white dark:bg-[#0F141C] border border-[#C1C7D0] dark:border-[#2E3A4D] rounded text-xs font-medium text-[#172B4D] dark:text-[#E6EDF5] px-1.5 py-0.5 cursor-pointer"
                  >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                  </select>
              </div>
              <div className="text-xs font-mono tabular-nums text-[#5E6C84] dark:text-[#94A3B8]">
                  {filteredAssets.length === 0 ? 0 : startIndex + 1}-{endIndex} of {filteredAssets.length}
              </div>
          </div>

          <div className="flex items-center gap-1">
              <button type="button" aria-label="First page" onClick={() => setCurrentPage(1)} disabled={currentPage === 1} className="p-1.5 rounded hover:bg-[#F4F5F7] dark:hover:bg-[#1D2534] disabled:opacity-25 transition-colors"><ChevronsLeft size={16}/></button>
              <button type="button" aria-label="Previous page" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-1.5 rounded hover:bg-[#F4F5F7] dark:hover:bg-[#1D2534] disabled:opacity-25 transition-colors"><ChevronLeft size={16}/></button>
              <div className="px-3 text-xs font-medium text-[#172B4D] dark:text-[#E6EDF5] tabular-nums">Page {currentPage} of {Math.max(1, totalPages)}</div>
              <button type="button" aria-label="Next page" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages || totalPages === 0} className="p-1.5 rounded hover:bg-[#F4F5F7] dark:hover:bg-[#1D2534] disabled:opacity-25 transition-colors"><ChevronRight size={16}/></button>
              <button type="button" aria-label="Last page" onClick={() => setCurrentPage(totalPages)} disabled={currentPage === totalPages || totalPages === 0} className="p-1.5 rounded hover:bg-[#F4F5F7] dark:hover:bg-[#1D2534] disabled:opacity-25 transition-colors"><ChevronsRight size={16}/></button>
          </div>
      </div>

      {/* Delete Asset Confirmation Modal */}
      <ConfirmModal
        isOpen={!!pendingDeleteAsset}
        title="Delete Asset"
        tone="danger"
        confirmLabel="Delete Asset"
        isBusy={isDeletingAsset}
        message={
          pendingDeleteAsset ? (
            <>
              Are you sure you want to permanently delete{" "}
              <strong className="text-[#172B4D] dark:text-white">{pendingDeleteAsset.name}</strong>
              {pendingDeleteAsset.serialNumber ? ` (SN: ${pendingDeleteAsset.serialNumber})` : ""}
              ? This action cannot be undone.
            </>
          ) : null
        }
        onCancel={() => !isDeletingAsset && setPendingDeleteAsset(null)}
        onConfirm={async () => {
          if (!pendingDeleteAsset) return;
          setIsDeletingAsset(true);
          try {
            await onDelete(pendingDeleteAsset.id);
            setPendingDeleteAsset(null);
          } finally {
            setIsDeletingAsset(false);
          }
        }}
      />

      {/* Bulk Excel Import Confirmation Modal */}
      <ConfirmModal
        isOpen={!!pendingImportFile}
        title="Confirm Bulk Excel Import"
        tone="warning"
        confirmLabel="Import Spreadsheet"
        message={
          pendingImportFile ? (
            <>
              Proceed importing <strong className="text-[#172B4D] dark:text-white">{pendingImportFile.name}</strong>?
              Existing assets with matching System IDs will be updated, and new rows will be created.
            </>
          ) : null
        }
        onCancel={() => {
          setPendingImportFile(null);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }}
        onConfirm={executeFileImport}
      />

      {/* Success Modal */}
      {showImportSuccess !== null && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-sm w-full p-8 border border-slate-100 dark:border-slate-800 animate-in fade-in zoom-in">
                <div className="flex flex-col items-center text-center gap-6">
                    <div className="bg-emerald-50 dark:bg-emerald-900/20 p-5 rounded-full text-emerald-600 dark:text-emerald-400 shadow-sm border border-emerald-100 dark:border-emerald-900/30">
                        <CheckCircle2 size={48} />
                    </div>
                    <div>
                        <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Import Complete</h3>
                        <p className="text-slate-500 dark:text-slate-400 text-sm mt-2 leading-relaxed">
                            Successfully processed <span className="font-bold text-slate-900 dark:text-white">{showImportSuccess}</span> assets from the spreadsheet.
                        </p>
                    </div>
                    <button 
                        onClick={() => setShowImportSuccess(null)} 
                        className="w-full py-3.5 bg-slate-900 dark:bg-blue-600 text-white rounded-2xl font-bold hover:bg-black dark:hover:bg-blue-700 shadow-lg transition-all active:scale-95"
                    >
                        Dismiss
                    </button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};

export default AssetList;
