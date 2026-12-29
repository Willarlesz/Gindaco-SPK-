/**
 * assets/js/db.js
 * Cloud Database Engine (Supabase) with Local Cache for Gindaco SPK
 * Connects to: https://nyxuzuqgxtrwrcssdyyq.supabase.co
 * Multi-branch support: All operational data is partitioned by branch (outlet).
 */

(function(window) {
    'use strict';

    const DB_KEYS = {
        BAHAN: 'gindaco_bahan_baku',
        MENU: 'gindaco_menu',
        BOM: 'gindaco_bom_recipes',
        HISTORIS: 'gindaco_historis',
        PENJUALAN: 'gindaco_penjualan',
        USERS: 'gindaco_users',
        CURRENT_USER: 'gindaco_current_user',
        SPK_MATERIALS: 'gindaco_spk_materials',
        SPK_CONFIG: 'gindaco_spk_config',
        DATASETS: 'gindaco_monthly_datasets',
        SALES_HISTORY: 'gindaco_sales_import_history',
        INITIALIZED: 'gindaco_db_initialized_v2',
        CLOUD_SYNCED: 'gindaco_cloud_synced_v1'
    };

    // POS Article Code mapping ke Menu ID (Ported from includes/bom_service.php)
    const POS_CODE_TO_MENU = {
        '10622408': 1,  '10622409': 4,  '10622410': 7,  '10622411': 10,
        '10622412': 2,  '10622413': 5,  '10622414': 8,  '10622415': 11,
        '10622404': 3,  '10622405': 6,  '10622406': 9,  '10622407': 12,
        '10698023': 109,'10698024': 110,'10698025': 111,'10698026': 112,
        '10622416': 13, '10622417': 14, '10622418': 15,
        '10698027': 113,'10698028': 114,'10698029': 115,
        '10515225': 61, '10515226': 62, '10515227': 86, '10698031': 86,
        '10590982': 43, '10590983': 107,'10590984': 43, '10698030': 107
    };

    const ADDONS_MAPPING = {
        '10460034': { kode: '10420731', m: 1.0 }, // Spunbond
        '10592691': { kode: '10591374', m: 1.0 }, // Box Taiyaki
        '10521058': { kode: '10502591', m: 1.0 }, // Air Mineral 600ml
        '10238765': { kode: '10175143', m: 15.0 }, // Takoyaki Sauce
        '10238766': { kode: '10175144', m: 15.0 }, // Teriyaki Sauce
        '10238767': { kode: '10175666', m: 15.0 }, // Mayonaise Kewpie
        '10238768': { kode: '10175140', m: 2.0 },  // Fish Shaving
        '10238769': { kode: '10432429', m: 25.0 }, // Tamagoyaki Egg
        '10238770': { kode: '10184385', m: 10.0 }, // Mozzarella
        '10238771': { kode: '10184382', m: 10.0 }  // Mentaiko
    };

    const DEFAULT_USERS = [
        { id: 1, nik: 'manager', nama: 'Manager Outlet MAG', outlet: 'GDC MAL ARTHA GADING 2', password: 'password', level: 'manager' },
        { id: 2, nik: 'staff', nama: 'Staff Inventory Gindaco', outlet: 'GDC MAL ARTHA GADING 2', password: 'password', level: 'staff' },
        { id: 3, nik: 'admin', nama: 'Administrator Artha Gading', outlet: 'GDC MAL ARTHA GADING 2', password: 'admin', level: 'manager' }
    ];

    const DEFAULT_BASELINE_DATASETS = [
        {
            id: 'DS_WEEK_01',
            periode: 'Minggu Lalu (W-1)',
            bulan: 'September',
            tahun: 2026,
            filename: 'sample_week1.csv',
            uploaded_at: '2026-09-07T18:00:00.000Z',
            raw_row_count: 12,
            menu_sales: [
                { code: '10622408', name: 'Original Takoyaki 4 pcs', qty: 45 },
                { code: '10622409', name: 'Original Takoyaki 6 pcs', qty: 60 },
                { code: '10622410', name: 'Original Takoyaki 8 pcs', qty: 30 },
                { code: '10622412', name: 'Teritama Takoyaki 4 pcs', qty: 25 },
                { code: '10622413', name: 'Teritama Takoyaki 6 pcs', qty: 40 },
                { code: '10622404', name: 'Mentaiko Cheese 4 pcs', qty: 35 },
                { code: '10622405', name: 'Mentaiko Cheese 6 pcs', qty: 50 },
                { code: '10590982', name: 'Taiyaki Custard', qty: 20 }
            ],
            status: 'Terintegrasi'
        },
        {
            id: 'DS_WEEK_02',
            periode: 'Minggu Sekarang (W-0)',
            bulan: 'September',
            tahun: 2026,
            filename: 'sample_week2.csv',
            uploaded_at: '2026-09-14T18:00:00.000Z',
            raw_row_count: 12,
            menu_sales: [
                { code: '10622408', name: 'Original Takoyaki 4 pcs', qty: 50 },
                { code: '10622409', name: 'Original Takoyaki 6 pcs', qty: 70 },
                { code: '10622410', name: 'Original Takoyaki 8 pcs', qty: 35 },
                { code: '10622412', name: 'Teritama Takoyaki 4 pcs', qty: 30 },
                { code: '10622413', name: 'Teritama Takoyaki 6 pcs', qty: 45 },
                { code: '10622404', name: 'Mentaiko Cheese 4 pcs', qty: 40 },
                { code: '10622405', name: 'Mentaiko Cheese 6 pcs', qty: 55 },
                { code: '10590982', name: 'Taiyaki Custard', qty: 25 }
            ],
            status: 'Terintegrasi'
        }
    ];

    const GindacoDB = {
        CONFIG: {
            MANAGER_SECRET_CODE: 'GINDACO-SM-2026'
        },

        // Helper akses Supabase Client
        getSupabase: function() {
            if (window.SupabaseConfig && typeof window.SupabaseConfig.getClient === 'function') {
                return window.SupabaseConfig.getClient();
            }
            return window.supabaseClient || null;
        },

        // Dapatkan nama cabang (branch) user yang sedang login
        getActiveBranch: function() {
            const u = this.getCurrentUser();
            return (u && u.outlet) ? u.outlet : 'GDC MAL ARTHA GADING 2';
        },

        // Inisialisasi Database LocalStorage dari seed jika belum ada (Cache Layer)
        init: function(forceReset = false) {
            const isInitialized = localStorage.getItem(DB_KEYS.INITIALIZED);
            const bomSanitized = localStorage.getItem('gindaco_bom_sanitized_v3');

            if (!isInitialized || forceReset) {
                const seed = window.GINDACO_SEED || { bahan_baku: [], bom_recipes: {}, menu: [], historis: [], penjualan: [] };
                
                localStorage.setItem(DB_KEYS.BAHAN, JSON.stringify(seed.bahan_baku || []));
                localStorage.setItem(DB_KEYS.MENU, JSON.stringify(seed.menu || []));
                localStorage.setItem(DB_KEYS.BOM, JSON.stringify(seed.bom_recipes || {}));
                localStorage.setItem(DB_KEYS.HISTORIS, JSON.stringify(seed.historis || []));
                localStorage.setItem(DB_KEYS.PENJUALAN, JSON.stringify(seed.penjualan || []));
                localStorage.setItem(DB_KEYS.USERS, JSON.stringify(DEFAULT_USERS));
                localStorage.setItem(DB_KEYS.DATASETS, JSON.stringify(DEFAULT_BASELINE_DATASETS));

                // Default config SPK
                localStorage.setItem(DB_KEYS.SPK_CONFIG, JSON.stringify({
                    alpha: 0.3,
                    buffer_unit: 'days',
                    buffer_value: 1.0,
                    updated_at: new Date().toISOString()
                }));

                if (forceReset) {
                    localStorage.removeItem(DB_KEYS.CURRENT_USER);
                }

                localStorage.setItem(DB_KEYS.INITIALIZED, 'true');
                localStorage.setItem('gindaco_bom_sanitized_v3', 'true');
            } else if (!bomSanitized) {
                const seed = window.GINDACO_SEED;
                if (seed && seed.bom_recipes) {
                    localStorage.setItem(DB_KEYS.BOM, JSON.stringify(seed.bom_recipes));
                    localStorage.setItem('gindaco_bom_sanitized_v3', 'true');
                }
            }
        },

        // =====================================================================
        // DATA BAHAN BAKU (MATERIALS) - Filtered per Branch
        // =====================================================================

        // Sync getter (reads from fast local cache)
        getBahanBaku: function() {
            this.init();
            return JSON.parse(localStorage.getItem(DB_KEYS.BAHAN) || '[]');
        },

        getBahanById: function(id) {
            const list = this.getBahanBaku();
            return list.find(b => b.id === parseInt(id, 10)) || null;
        },

        getBahanByKode: function(kode) {
            const list = this.getBahanBaku();
            return list.find(b => String(b.kode_bahan).trim() === String(kode).trim()) || null;
        },

        saveBahanBaku: function(items) {
            localStorage.setItem(DB_KEYS.BAHAN, JSON.stringify(items));
        },

        /**
         * Mengambil data bahan baku dari Supabase untuk cabang yang sedang login.
         * Jika cabang baru belum memiliki data bahan, otomatis mem-provision 64 bahan master.
         */
        loadBahanBakuAsync: async function(branch) {
            const activeBranch = branch || this.getActiveBranch();
            const sb = this.getSupabase();

            if (sb) {
                try {
                    let { data, error } = await sb
                        .from('materials')
                        .select('*')
                        .eq('branch', activeBranch)
                        .order('id', { ascending: true });

                    if (!error && data) {
                        if (data.length === 0) {
                            // Cabang ini belum memiliki data bahan di Cloud, lakukan auto-provision
                            data = await this.provisionBranchMaterials(activeBranch);
                        }
                        if (data && data.length > 0) {
                            this.saveBahanBaku(data);
                            return data;
                        }
                    }
                } catch (err) {
                    console.warn('GindacoDB: Supabase load materials error, using cache:', err);
                }
            }

            return this.getBahanBaku();
        },

        /**
         * Otomatis inisialisasi 64 bahan baku master untuk cabang tertentu di Supabase.
         */
        provisionBranchMaterials: async function(branch) {
            const sb = this.getSupabase();
            if (!sb) return this.getBahanBaku();

            const seed = window.GINDACO_SEED || {};
            const masterList = seed.bahan_baku || [];
            if (!masterList.length) return [];

            const rowsToInsert = masterList.map(b => ({
                branch: branch,
                kode_bahan: b.kode_bahan,
                nama_bahan: b.nama_bahan,
                satuan: b.satuan,
                stok_aktual: parseFloat(b.stok_aktual || 0),
                safety_stock: parseFloat(b.safety_stock || 0)
            }));

            try {
                const { data, error } = await sb
                    .from('materials')
                    .insert(rowsToInsert)
                    .select();

                if (!error && data) {
                    console.log(`✅ Auto-provisioned ${data.length} materials for branch: ${branch}`);
                    return data;
                }
            } catch (err) {
                console.error('Provision materials error:', err);
            }

            return masterList;
        },

        updateBahanBaku: function(id, updatedData) {
            this.init();
            const list = this.getBahanBaku();
            const index = list.findIndex(b => b.id === parseInt(id, 10));
            if (index !== -1) {
                list[index] = { ...list[index], ...updatedData, updated_at: new Date().toISOString() };
                this.saveBahanBaku(list);

                // Asynchronous update to Supabase
                const sb = this.getSupabase();
                if (sb) {
                    sb.from('materials')
                        .update(updatedData)
                        .eq('id', id)
                        .then(({ error }) => {
                            if (error) console.warn('Supabase update material error:', error);
                        });
                }
                return true;
            }
            return false;
        },

        addBahanBaku: async function(data) {
            this.init();
            const branch = this.getActiveBranch();
            const list = this.getBahanBaku();
            const maxId = list.reduce((max, b) => Math.max(max, b.id || 0), 0);

            const newItem = {
                id: maxId + 1,
                branch: branch,
                kode_bahan: data.kode_bahan,
                nama_bahan: data.nama_bahan,
                satuan: data.satuan || 'g',
                stok_aktual: parseFloat(data.stok_aktual || 0),
                safety_stock: parseFloat(data.safety_stock || 0),
                created_at: new Date().toISOString()
            };

            list.push(newItem);
            this.saveBahanBaku(list);

            const sb = this.getSupabase();
            if (sb) {
                try {
                    const { data: inserted, error } = await sb.from('materials').insert([{
                        branch: branch,
                        kode_bahan: newItem.kode_bahan,
                        nama_bahan: newItem.nama_bahan,
                        satuan: newItem.satuan,
                        stok_aktual: newItem.stok_aktual,
                        safety_stock: newItem.safety_stock
                    }]).select();

                    if (!error && inserted && inserted[0]) {
                        newItem.id = inserted[0].id;
                        this.saveBahanBaku(list);
                    }
                } catch (err) {
                    console.warn('Supabase insert material error:', err);
                }
            }

            return newItem;
        },

        deleteBahanBaku: async function(id) {
            this.init();
            let list = this.getBahanBaku();
            list = list.filter(b => b.id !== parseInt(id, 10));
            this.saveBahanBaku(list);

            const sb = this.getSupabase();
            if (sb) {
                try {
                    await sb.from('materials').delete().eq('id', id);
                } catch (err) {
                    console.warn('Supabase delete material error:', err);
                }
            }
            return true;
        },

        // =====================================================================
        // DATA HISTORIS & PENJUALAN
        // =====================================================================

        getHistoris: function() {
            this.init();
            return JSON.parse(localStorage.getItem(DB_KEYS.HISTORIS) || '[]');
        },

        getPenjualan: function() {
            this.init();
            return JSON.parse(localStorage.getItem(DB_KEYS.PENJUALAN) || '[]');
        },

        // =====================================================================
        // DATASETS POS (W-1 dan W-0) - Filtered per Branch
        // =====================================================================

        getMonthlyDatasets: function() {
            this.init();
            return JSON.parse(localStorage.getItem(DB_KEYS.DATASETS) || '[]');
        },

        loadMonthlyDatasetsAsync: async function(branch) {
            const activeBranch = branch || this.getActiveBranch();
            const sb = this.getSupabase();

            if (sb) {
                try {
                    const { data, error } = await sb
                        .from('pos_datasets')
                        .select('*')
                        .eq('branch', activeBranch)
                        .order('uploaded_at', { ascending: false });

                    if (!error && data && data.length > 0) {
                        localStorage.setItem(DB_KEYS.DATASETS, JSON.stringify(data));
                        return data;
                    }
                } catch (err) {
                    console.warn('Supabase load pos_datasets error:', err);
                }
            }

            return this.getMonthlyDatasets();
        },

        getMonthlyDataset: function(periode) {
            const clean = String(periode || '').trim().toLowerCase();
            const datasets = this.getMonthlyDatasets();
            return datasets.find(d => String(d.periode).trim().toLowerCase() === clean) || null;
        },

        saveMonthlyDataset: function(datasetOrName, filename, menuSalesMap, rawRowCount) {
            this.init();
            const branch = this.getActiveBranch();
            const datasets = this.getMonthlyDatasets();

            let dsObj = {};
            if (typeof datasetOrName === 'object' && datasetOrName !== null) {
                dsObj = {
                    id: datasetOrName.id || 'DS_' + Date.now().toString(36).toUpperCase(),
                    branch: branch,
                    periode: datasetOrName.periode,
                    bulan: datasetOrName.bulan || 'N/A',
                    tahun: datasetOrName.tahun || new Date().getFullYear(),
                    filename: datasetOrName.filename || 'upload.csv',
                    uploaded_at: datasetOrName.uploaded_at || new Date().toISOString(),
                    raw_row_count: datasetOrName.raw_row_count || 0,
                    menu_sales: Array.isArray(datasetOrName.menu_sales) ? datasetOrName.menu_sales : [],
                    status: datasetOrName.status || 'Terintegrasi'
                };
            } else {
                let salesArr = [];
                if (Array.isArray(menuSalesMap)) {
                    salesArr = menuSalesMap;
                } else if (typeof menuSalesMap === 'object' && menuSalesMap !== null) {
                    salesArr = Object.values(menuSalesMap);
                }
                dsObj = {
                    id: 'DS_' + Date.now().toString(36).toUpperCase(),
                    branch: branch,
                    periode: String(datasetOrName || '').trim(),
                    bulan: 'N/A',
                    tahun: new Date().getFullYear(),
                    filename: filename || 'upload.csv',
                    uploaded_at: new Date().toISOString(),
                    raw_row_count: parseInt(rawRowCount || salesArr.length) || 0,
                    menu_sales: salesArr,
                    status: 'Terintegrasi'
                };
            }

            const cleanPeriode = String(dsObj.periode || '').trim().toLowerCase();
            const existingIdx = datasets.findIndex(d => String(d.periode).trim().toLowerCase() === cleanPeriode);

            if (existingIdx !== -1) {
                dsObj.id = datasets[existingIdx].id || dsObj.id;
                datasets[existingIdx] = dsObj;
            } else {
                datasets.push(dsObj);
            }

            localStorage.setItem(DB_KEYS.DATASETS, JSON.stringify(datasets));

            // Sync to Supabase pos_datasets
            const sb = this.getSupabase();
            if (sb) {
                sb.from('pos_datasets').upsert({
                    id: dsObj.id,
                    branch: branch,
                    periode: dsObj.periode,
                    filename: dsObj.filename,
                    uploaded_at: dsObj.uploaded_at,
                    raw_row_count: dsObj.raw_row_count,
                    menu_sales: dsObj.menu_sales,
                    status: dsObj.status
                }).then(({ error }) => {
                    if (error) console.warn('Supabase upsert pos_dataset error:', error);
                });
            }

            return dsObj;
        },

        updateMonthlyDatasetItems: function(periode, updatedItems) {
            this.init();
            const branch = this.getActiveBranch();
            const datasets = this.getMonthlyDatasets();
            const cleanPeriode = String(periode || '').trim().toLowerCase();
            const ds = datasets.find(d => String(d.periode).trim().toLowerCase() === cleanPeriode);
            if (!ds) return false;

            ds.menu_sales = updatedItems;
            ds.raw_row_count = updatedItems.length;
            ds.uploaded_at = new Date().toISOString();

            localStorage.setItem(DB_KEYS.DATASETS, JSON.stringify(datasets));

            const sb = this.getSupabase();
            if (sb) {
                sb.from('pos_datasets').update({
                    menu_sales: ds.menu_sales,
                    raw_row_count: ds.raw_row_count,
                    uploaded_at: ds.uploaded_at
                }).eq('id', ds.id).eq('branch', branch).then(({ error }) => {
                    if (error) console.warn('Supabase update pos_dataset error:', error);
                });
            }

            return true;
        },

        deleteMonthlyDataset: function(periode) {
            const cleanPeriode = String(periode || '').trim().toLowerCase();
            const branch = this.getActiveBranch();
            let datasets = this.getMonthlyDatasets();
            const target = datasets.find(d => String(d.periode).trim().toLowerCase() === cleanPeriode);

            datasets = datasets.filter(d => String(d.periode).trim().toLowerCase() !== cleanPeriode);
            localStorage.setItem(DB_KEYS.DATASETS, JSON.stringify(datasets));

            const sb = this.getSupabase();
            if (sb && target) {
                sb.from('pos_datasets').delete().eq('id', target.id).eq('branch', branch).then(({ error }) => {
                    if (error) console.warn('Supabase delete pos_dataset error:', error);
                });
            }

            return true;
        },

        // Alias compatibility
        getDatasets: function() { return this.getMonthlyDatasets(); },
        getDataset: function(p) { return this.getMonthlyDataset(p); },
        saveDataset: function(d) { return this.saveMonthlyDataset(d); },
        updateDatasetItems: function(p, i) { return this.updateMonthlyDatasetItems(p, i); },
        deleteDataset: function(p) { return this.deleteMonthlyDataset(p); },

        // =====================================================================
        // CSV PARSER
        // =====================================================================

        parseMonthlyPOSCSV: function(csvText) {
            if (!csvText || typeof csvText !== 'string') {
                throw new Error('Konten CSV kosong atau tidak valid.');
            }

            const splitCSVRow = function(rowStr) {
                const res = [];
                let insideQuote = false;
                let entry = '';
                for (let i = 0; i < rowStr.length; i++) {
                    const char = rowStr[i];
                    if (char === '"' || char === "'") {
                        if (insideQuote && rowStr[i + 1] === char) {
                            entry += char;
                            i++;
                        } else {
                            insideQuote = !insideQuote;
                        }
                    } else if (char === ',' && !insideQuote) {
                        res.push(entry.trim());
                        entry = '';
                    } else {
                        entry += char;
                    }
                }
                res.push(entry.trim());
                return res;
            };

            const lines = csvText.split(/\r\n|\n/).filter(l => l.trim().length > 0);
            if (lines.length < 2) throw new Error('File CSV tidak memiliki baris data.');

            const headerRow = splitCSVRow(lines[0]);
            const header = headerRow.map(h => h.trim().toLowerCase().replace(/["'\uFEFF]/g, ''));

            const colCode = header.findIndex(h => ['article_code', 'item_code', 'kode_artikel', 'code', 'kode_barang', 'kode_menu'].includes(h));
            const colName = header.findIndex(h => ['article_name', 'item_name', 'nama_artikel', 'name', 'nama_barang', 'nama_menu'].includes(h));
            const colQty = header.findIndex(h => [
                'quantity sold', 'quantity_sold', 'qty sold', 'qty_sold',
                'quantity', 'qty', 'jumlah terjual', 'jumlah_terjual', 'jumlah'
            ].includes(h));
            const colVoid = header.findIndex(h => ['void', 'is_void', 'status_void', 'status'].includes(h));
            const colDate = header.findIndex(h => ['created_date', 'date', 'tanggal'].includes(h));

            if (colCode === -1 || colQty === -1) {
                throw new Error('Kolom kode artikel ("article_code") dan kuantitas ("quantity" / "quantity sold") wajib ada dalam file CSV.');
            }

            const menuSalesMap = {};
            let totalRawRows = 0;
            let detectedYear = null;
            let detectedMonthNum = null;

            const monthsId = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

            for (let i = 1; i < lines.length; i++) {
                const row = splitCSVRow(lines[i]);
                if (row.length <= Math.max(colCode, colQty)) continue;

                // 1. Filter void
                if (colVoid !== -1) {
                    const v = (row[colVoid] || '').toLowerCase().replace(/["']/g, '').trim();
                    if (['true', '1', 't', 'yes', 'void'].includes(v)) continue;
                }

                const code = String(row[colCode] || '').replace(/["']/g, '').trim();
                const name = (colName !== -1 && row[colName]) ? String(row[colName]).replace(/["']/g, '').trim() : code;
                const qtyVal = parseFloat(String(row[colQty]).replace(/["']/g, '').replace(/,/g, '.')) || 0;

                // 2. Strict Filter: Abaikan subtotal, total, summary, grand total
                if (!code) continue;
                const codeUpper = code.toUpperCase();
                const nameUpper = name.toUpperCase();
                const isSummaryRow = 
                    codeUpper === 'TOTAL' || codeUpper.startsWith('TOTAL') || codeUpper.includes('SUBTOTAL') || codeUpper.includes('SUMMARY') ||
                    nameUpper === 'TOTAL' || nameUpper.startsWith('TOTAL ') || nameUpper.includes('SUBTOTAL') || nameUpper.includes('SUB TOTAL') ||
                    nameUpper.includes('GRAND TOTAL') || nameUpper.includes('RINGKASAN') || nameUpper.includes('SUMMARY') ||
                    nameUpper.includes('TOTAL SALES') || nameUpper.includes('TOTAL QTY');
                
                if (isSummaryRow) continue;

                // 3. Abaikan kuantitas 0 atau negatif
                if (qtyVal <= 0 || isNaN(qtyVal)) continue;

                totalRawRows++;

                // Detect Date if present
                if (colDate !== -1 && !detectedYear && row[colDate]) {
                    const dateStr = row[colDate].trim().replace(/["']/g, '');
                    if (dateStr.includes('-')) {
                        const parts = dateStr.split('-');
                        if (parts[0].length === 4) {
                            detectedYear = parseInt(parts[0], 10);
                            detectedMonthNum = parseInt(parts[1], 10);
                        }
                    } else if (dateStr.includes('/')) {
                        const parts = dateStr.split('/');
                        if (parts[2] && parts[2].length === 4) {
                            detectedYear = parseInt(parts[2], 10);
                            detectedMonthNum = parseInt(parts[1], 10);
                        }
                    }
                }

                if (!menuSalesMap[code]) {
                    menuSalesMap[code] = { name: name, qty: 0 };
                }
                menuSalesMap[code].qty += qtyVal;
            }

            const menuSalesArray = [];
            for (const c in menuSalesMap) {
                menuSalesArray.push({
                    code: c,
                    name: menuSalesMap[c].name,
                    qty: parseFloat(menuSalesMap[c].qty.toFixed(2))
                });
            }

            let suggestedPeriode = '';
            if (detectedYear && detectedMonthNum && detectedMonthNum >= 1 && detectedMonthNum <= 12) {
                suggestedPeriode = `${monthsId[detectedMonthNum - 1]} ${detectedYear}`;
            }

            return {
                menuSalesMap: menuSalesMap,
                menuSalesArray: menuSalesArray,
                totalRawRows: totalRawRows,
                suggestedPeriode: suggestedPeriode,
                detectedYear: detectedYear,
                detectedMonth: detectedMonthNum ? monthsId[detectedMonthNum - 1] : ''
            };
        },

        // =====================================================================
        // AUTHENTICATION & USERS (Cloud Supabase + Local Cache)
        // =====================================================================

        getUsers: function() {
            this.init();
            return JSON.parse(localStorage.getItem(DB_KEYS.USERS) || '[]');
        },

        getCurrentUser: function() {
            this.init();
            const u = localStorage.getItem(DB_KEYS.CURRENT_USER);
            if (!u || u === 'null' || u === 'undefined') return null;
            try {
                return JSON.parse(u);
            } catch (e) {
                return null;
            }
        },

        isLoggedIn: function() {
            return this.getCurrentUser() !== null;
        },

        requireAuth: function() {
            if (!this.isLoggedIn()) {
                window.location.replace('login.html');
                return false;
            }
            return true;
        },

        setCurrentUser: function(user) {
            if (user) {
                localStorage.setItem(DB_KEYS.CURRENT_USER, JSON.stringify(user));
            } else {
                localStorage.removeItem(DB_KEYS.CURRENT_USER);
            }
        },

        /**
         * Login verifikasi langsung ke tabel users Supabase (dengan local fallback).
         */
        login: async function(nikOrEmail, password) {
            const cleanIdent = String(nikOrEmail || '').trim().toLowerCase();
            const cleanPass = String(password || '');

            if (!cleanIdent || !cleanPass) {
                return { success: false, message: 'Username / NIK dan Password wajib diisi!' };
            }

            // 1. Coba verifikasi langsung ke Supabase
            const sb = this.getSupabase();
            if (sb) {
                try {
                    const { data, error } = await sb
                        .from('users')
                        .select('*')
                        .eq('nik', cleanIdent)
                        .limit(1);

                    if (!error && data && data.length > 0) {
                        const user = data[0];
                        if (String(user.password) === cleanPass) {
                            this.setCurrentUser(user);
                            // Pre-load data bahan cabang ini di background
                            this.loadBahanBakuAsync(user.outlet);
                            return { success: true, user: user };
                        } else {
                            return { success: false, message: 'Password salah. Silakan periksa kembali!' };
                        }
                    }
                } catch (err) {
                    console.warn('GindacoDB: Supabase login check error, falling back to cache:', err);
                }
            }

            // 2. Fallback verifikasi lokal jika offline atau Supabase lambat
            const users = this.getUsers();
            const found = users.find(u => {
                const uNik = String(u.nik || '').trim().toLowerCase();
                const uEmail = String(u.email || '').trim().toLowerCase();
                return (uNik === cleanIdent || uEmail === cleanIdent) && String(u.password) === cleanPass;
            });

            if (found) {
                this.setCurrentUser(found);
                return { success: true, user: found };
            }

            return { success: false, message: 'Username/NIK atau Password salah. Silakan periksa kembali!' };
        },

        /**
         * Registrasi user baru langsung ke Supabase users (dan auto-provision bahan untuk cabangnya).
         */
        register: async function(nik, nama, password, level = 'staff', outlet = 'GDC MAL ARTHA GADING 2', secretCode = '') {
            const cleanNik = String(nik || '').trim().toLowerCase();
            const cleanNama = String(nama || '').trim();
            const cleanPass = String(password || '');
            const cleanOutlet = String(outlet || 'GDC MAL ARTHA GADING 2').trim();

            if (!cleanNik || !cleanNama || !cleanPass) {
                return { success: false, message: 'Semua kolom formulir wajib diisi!' };
            }

            // Validasi Kode Otorisasi Khusus jika mendaftar sebagai Store Manager
            if (level === 'manager') {
                const expectedCode = this.CONFIG ? this.CONFIG.MANAGER_SECRET_CODE : 'GINDACO-SM-2026';
                const enteredCode = String(secretCode || '').trim();
                if (!enteredCode) {
                    return { success: false, message: 'Kode Khusus Store Manager wajib diisi untuk peran Store Manager!' };
                }
                if (enteredCode !== expectedCode) {
                    return { success: false, message: 'Kode Otorisasi Store Manager tidak valid! Akses pendaftaran ditolak.' };
                }
            }

            // 1. Simpan ke Supabase users
            const sb = this.getSupabase();
            let newUser = null;

            if (sb) {
                try {
                    // Cek duplikasi di Supabase
                    const { data: existing } = await sb
                        .from('users')
                        .select('id')
                        .eq('nik', cleanNik)
                        .limit(1);

                    if (existing && existing.length > 0) {
                        return { success: false, message: `Username/NIK "${nik.trim()}" sudah terdaftar di sistem!` };
                    }

                    const { data, error } = await sb
                        .from('users')
                        .insert([{
                            nik: cleanNik,
                            nama: cleanNama,
                            outlet: cleanOutlet,
                            password: cleanPass,
                            level: level
                        }])
                        .select();

                    if (!error && data && data.length > 0) {
                        newUser = data[0];
                        // Auto-provision bahan untuk cabang baru ini
                        await this.provisionBranchMaterials(cleanOutlet);
                    }
                } catch (err) {
                    console.warn('GindacoDB: Supabase register error:', err);
                }
            }

            // 2. Simpan ke LocalStorage cache
            const users = this.getUsers();
            if (!newUser) {
                if (users.some(u => String(u.nik || '').trim().toLowerCase() === cleanNik)) {
                    return { success: false, message: `Username/NIK "${nik.trim()}" sudah terdaftar dalam sistem!` };
                }
                const maxId = users.reduce((max, u) => Math.max(max, u.id || 0), 0);
                newUser = {
                    id: maxId + 1,
                    nik: cleanNik,
                    nama: cleanNama,
                    outlet: cleanOutlet,
                    password: cleanPass,
                    level: level,
                    created_at: new Date().toISOString()
                };
            }

            users.push(newUser);
            localStorage.setItem(DB_KEYS.USERS, JSON.stringify(users));

            return { success: true, user: newUser };
        },

        logout: function() {
            localStorage.removeItem(DB_KEYS.CURRENT_USER);
        },

        // =====================================================================
        // SPK RECIPE EXPLOSION & WEEKLY FORECAST ENGINE
        // =====================================================================

        getBOMRecipes: function() {
            this.init();
            return JSON.parse(localStorage.getItem(DB_KEYS.BOM) || '{}');
        },

        loadBOMRecipesAsync: async function() {
            const sb = this.getSupabase();
            if (sb) {
                try {
                    const { data, error } = await sb
                        .from('bom_recipes')
                        .select('*')
                        .order('menu_id', { ascending: true });

                    if (!error && data && data.length > 0) {
                        const recipesMap = {};
                        data.forEach(row => {
                            const mId = String(row.menu_id);
                            if (!recipesMap[mId]) recipesMap[mId] = [];
                            recipesMap[mId].push({
                                id: row.id,
                                kode_bahan: row.kode_bahan,
                                nama_bahan: row.nama_bahan,
                                satuan: row.satuan,
                                qty_dibutuhkan: parseFloat(row.qty_dibutuhkan || 0)
                            });
                        });
                        localStorage.setItem(DB_KEYS.BOM, JSON.stringify(recipesMap));
                        return recipesMap;
                    }
                } catch (err) {
                    console.warn('GindacoDB: Supabase load bom_recipes error:', err);
                }
            }
            return this.getBOMRecipes();
        },

        getMenus: function() {
            this.init();
            return JSON.parse(localStorage.getItem(DB_KEYS.MENU) || '[]');
        },

        loadMenusAsync: async function() {
            const sb = this.getSupabase();
            if (sb) {
                try {
                    const { data, error } = await sb.from('menu').select('*').order('id', { ascending: true });
                    if (!error && data && data.length > 0) {
                        localStorage.setItem(DB_KEYS.MENU, JSON.stringify(data));
                        return data;
                    }
                } catch (err) {
                    console.warn('GindacoDB: Supabase load menu error:', err);
                }
            }
            return this.getMenus();
        },

        resolveItemToBOM: function(article_code, article_name) {
            const code = String(article_code || '').trim();
            const nameClean = String(article_name || '').trim();
            const nameUpper = nameClean.toUpperCase();

            // 0. Strict filter: abaikan summary, subtotal, dan baris kosong
            if (!code || !nameUpper || 
                nameUpper === 'TOTAL' || nameUpper.startsWith('TOTAL ') || nameUpper.includes('SUBTOTAL') || 
                nameUpper.includes('GRAND TOTAL') || nameUpper.includes('RINGKASAN') || nameUpper.includes('SUMMARY') || 
                code.toUpperCase().includes('TOTAL') || code.toUpperCase().includes('SUM')) {
                return null;
            }

            // 1. Cek langsung tabel menu berdasarkan kode_menu
            const menus = this.getMenus();
            const menuFound = menus.find(m => String(m.kode_menu).trim() === code);
            if (menuFound) {
                return { type: 'menu', id: menuFound.id };
            }

            // 2. Pemetaan kode artikel mesin POS Gindaco ke ID Menu
            if (POS_CODE_TO_MENU[code]) {
                return { type: 'menu', id: POS_CODE_TO_MENU[code] };
            }

            // 3. Cek langsung bahan baku (packaging/kemasan) berdasarkan kode_bahan persis
            const bahanList = this.getBahanBaku();
            const bbFound = bahanList.find(b => String(b.kode_bahan).trim() === code);
            if (bbFound) {
                return { type: 'bahan_direct', kode_bahan: code, qty_multiplier: 1.0 };
            }

            // 4. Perlengkapan & Add-on langsung
            if (ADDONS_MAPPING[code]) {
                return { type: 'bahan_direct', kode_bahan: ADDONS_MAPPING[code].kode, qty_multiplier: ADDONS_MAPPING[code].m };
            }

            // 5. Pencocokan berbasis teks nama menu Takoyaki
            const isTakoyakiItem = nameUpper.includes('TAKOYAKI') || nameUpper.startsWith('GDC ') || nameUpper.includes('PARTY');
            if (isTakoyakiItem) {
                if (nameUpper.includes('ORIGINAL')) {
                    if (nameUpper.includes('4') && !nameUpper.includes('16')) return { type: 'menu', id: 1 };
                    if (nameUpper.includes('6') && !nameUpper.includes('16')) return { type: 'menu', id: 4 };
                    if (nameUpper.includes('8')) return { type: 'menu', id: 7 };
                    if (nameUpper.includes('16') || nameUpper.includes('PARTY')) return { type: 'menu', id: 10 };
                }
                if (nameUpper.includes('TERITAMA')) {
                    if (nameUpper.includes('4') && !nameUpper.includes('16')) return { type: 'menu', id: 2 };
                    if (nameUpper.includes('6') && !nameUpper.includes('16')) return { type: 'menu', id: 5 };
                    if (nameUpper.includes('8')) return { type: 'menu', id: 8 };
                    if (nameUpper.includes('16') || nameUpper.includes('PARTY')) return { type: 'menu', id: 11 };
                }
                if (nameUpper.includes('MENTAIKO')) {
                    if (nameUpper.includes('4') && !nameUpper.includes('16')) return { type: 'menu', id: 3 };
                    if (nameUpper.includes('6') && !nameUpper.includes('16')) return { type: 'menu', id: 6 };
                    if (nameUpper.includes('8')) return { type: 'menu', id: 9 };
                    if (nameUpper.includes('16') || nameUpper.includes('PARTY')) return { type: 'menu', id: 12 };
                }
                if (nameUpper.includes('TRIPLE CHEESE')) {
                    if (nameUpper.includes('4') && !nameUpper.includes('16')) return { type: 'menu', id: 109 };
                    if (nameUpper.includes('6') && !nameUpper.includes('16')) return { type: 'menu', id: 110 };
                    if (nameUpper.includes('8')) return { type: 'menu', id: 111 };
                    if (nameUpper.includes('16') || nameUpper.includes('PARTY')) return { type: 'menu', id: 112 };
                }
            }

            // 6. Pencocokan nama bahan langsung secara PERSIS (Strict Exact Match)
            const bbByName = bahanList.find(b => {
                const bName = String(b.nama_bahan || '').trim().toLowerCase();
                const nClean = nameClean.toLowerCase();
                return bName === nClean;
            });
            if (bbByName) {
                return { type: 'bahan_direct', kode_bahan: bbByName.kode_bahan, qty_multiplier: 1.0 };
            }

            return null;
        },

        explodeMenuSalesWithBreakdown: function(menuSales) {
            this.init();
            const bomRecipes = this.getBOMRecipes();
            const allRaw = this.getBahanBaku();

            const ingredientUsage = {};
            const breakdown = {};

            allRaw.forEach(b => {
                ingredientUsage[b.kode_bahan] = 0.0;
                breakdown[b.kode_bahan] = [];
            });

            for (const articleCode in menuSales) {
                const item = menuSales[articleCode];
                const qtySold = parseFloat(item.qty || 0);
                if (qtySold <= 0) continue;

                const resolved = this.resolveItemToBOM(articleCode, item.name || '');
                if (!resolved) continue;

                if (resolved.type === 'menu') {
                    const idMenu = resolved.id;
                    const recipe = bomRecipes[idMenu] || [];
                    recipe.forEach(bomItem => {
                        const kb = bomItem.kode_bahan;
                        const bomQty = parseFloat(bomItem.qty_dibutuhkan) || 0;
                        if (bomQty <= 0) return;
                        
                        // Deducted Stock = Exact Quantity Sold * Exact BOM Quantity per Unit
                        const butuh = parseFloat((qtySold * bomQty).toFixed(4));
                        
                        if (ingredientUsage[kb] === undefined) {
                            ingredientUsage[kb] = 0.0;
                            breakdown[kb] = [];
                        }
                        ingredientUsage[kb] = parseFloat((ingredientUsage[kb] + butuh).toFixed(4));
                        breakdown[kb].push({
                            article_code: articleCode,
                            article_name: item.name || articleCode,
                            qty_sold: qtySold,
                            bom_qty: bomQty,
                            subtotal: butuh,
                            satuan: bomItem.satuan || ''
                        });
                    });
                } else if (resolved.type === 'bahan_direct') {
                    const kb = resolved.kode_bahan;
                    const mult = parseFloat(resolved.qty_multiplier || 1.0);
                    const butuh = parseFloat((qtySold * mult).toFixed(4));
                    if (ingredientUsage[kb] === undefined) {
                        ingredientUsage[kb] = 0.0;
                        breakdown[kb] = [];
                    }
                    ingredientUsage[kb] = parseFloat((ingredientUsage[kb] + butuh).toFixed(4));
                    breakdown[kb].push({
                        article_code: articleCode,
                        article_name: item.name || articleCode,
                        qty_sold: qtySold,
                        bom_qty: mult,
                        subtotal: butuh,
                        satuan: ''
                    });
                }
            }

            return { ingredientUsage, breakdown };
        },

        explodeMenuSalesToIngredients: function(menuSales) {
            return this.explodeMenuSalesWithBreakdown(menuSales).ingredientUsage;
        },

        // =====================================================================
        // BOM / RECIPE MANAGER CRUD METHODS (Cloud Supabase + Local Cache)
        // =====================================================================

        saveBOMRecipes: function(recipes) {
            this.init();
            localStorage.setItem(DB_KEYS.BOM, JSON.stringify(recipes));
            localStorage.setItem('gindaco_bom_sanitized_v3', 'true');
            return true;
        },

        getRecipeForMenu: function(menuId) {
            this.init();
            const recipes = this.getBOMRecipes();
            return recipes[menuId] || [];
        },

        updateRecipeItem: async function(menuId, kode_bahan, newQty) {
            this.init();
            const recipes = this.getBOMRecipes();
            const mId = String(menuId);
            if (!recipes[mId]) recipes[mId] = [];

            const item = recipes[mId].find(it => String(it.kode_bahan).trim() === String(kode_bahan).trim());
            if (item) {
                item.qty_dibutuhkan = parseFloat(parseFloat(newQty || 0).toFixed(4));
                this.saveBOMRecipes(recipes);

                // Update to Supabase
                const sb = this.getSupabase();
                if (sb) {
                    try {
                        await sb.from('bom_recipes')
                            .update({ qty_dibutuhkan: item.qty_dibutuhkan })
                            .eq('menu_id', menuId)
                            .eq('kode_bahan', kode_bahan);
                    } catch (err) {
                        console.warn('Supabase update recipe item error:', err);
                    }
                }

                return { success: true, message: 'Takaran BOM berhasil diperbarui.' };
            }
            return { success: false, message: 'Bahan tidak ditemukan dalam resep menu ini.' };
        },

        addRecipeItem: async function(menuId, kode_bahan, qty) {
            this.init();
            const recipes = this.getBOMRecipes();
            const mId = String(menuId);
            if (!recipes[mId]) recipes[mId] = [];

            const kb = String(kode_bahan).trim();
            const existing = recipes[mId].find(it => String(it.kode_bahan).trim() === kb);
            if (existing) {
                return { success: false, message: 'Bahan ini sudah ada dalam resep menu. Silakan edit takarannya langsung.' };
            }

            const bahan = this.getBahanByKode(kb);
            const namaBahan = bahan ? bahan.nama_bahan : kb;
            const satuan = bahan ? bahan.satuan : 'g';
            const qtyVal = parseFloat(parseFloat(qty || 1).toFixed(4));

            recipes[mId].push({
                kode_bahan: kb,
                qty_dibutuhkan: qtyVal,
                nama_bahan: namaBahan,
                satuan: satuan
            });

            this.saveBOMRecipes(recipes);

            // Insert to Supabase
            const sb = this.getSupabase();
            if (sb) {
                try {
                    await sb.from('bom_recipes').insert([{
                        menu_id: parseInt(menuId, 10),
                        kode_bahan: kb,
                        nama_bahan: namaBahan,
                        satuan: satuan,
                        qty_dibutuhkan: qtyVal
                    }]);
                } catch (err) {
                    console.warn('Supabase insert recipe item error:', err);
                }
            }

            return { success: true, message: 'Bahan berhasil ditambahkan ke resep menu.' };
        },

        removeRecipeItem: async function(menuId, kode_bahan) {
            this.init();
            const recipes = this.getBOMRecipes();
            const mId = String(menuId);
            if (!recipes[mId]) return { success: false, message: 'Resep menu tidak ditemukan.' };

            const kb = String(kode_bahan).trim();
            const initialLen = recipes[mId].length;
            recipes[mId] = recipes[mId].filter(it => String(it.kode_bahan).trim() !== kb);

            if (recipes[mId].length < initialLen) {
                this.saveBOMRecipes(recipes);

                // Delete from Supabase
                const sb = this.getSupabase();
                if (sb) {
                    try {
                        await sb.from('bom_recipes')
                            .delete()
                            .eq('menu_id', menuId)
                            .eq('kode_bahan', kb);
                    } catch (err) {
                        console.warn('Supabase delete recipe item error:', err);
                    }
                }

                return { success: true, message: 'Bahan berhasil dihapus dari resep menu.' };
            }
            return { success: false, message: 'Bahan tidak ditemukan dalam resep menu.' };
        },

        resetBOMToDefault: async function() {
            const seed = window.GINDACO_SEED;
            if (seed && seed.bom_recipes) {
                localStorage.setItem(DB_KEYS.BOM, JSON.stringify(seed.bom_recipes));
                localStorage.setItem('gindaco_bom_sanitized_v3', 'true');

                // Sync to Supabase
                const sb = this.getSupabase();
                if (sb) {
                    try {
                        await sb.from('bom_recipes').delete().neq('id', 0);
                        const rows = [];
                        for (const menuId in seed.bom_recipes) {
                            seed.bom_recipes[menuId].forEach(it => {
                                rows.push({
                                    menu_id: parseInt(menuId, 10),
                                    kode_bahan: it.kode_bahan,
                                    nama_bahan: it.nama_bahan,
                                    satuan: it.satuan || 'g',
                                    qty_dibutuhkan: parseFloat(it.qty_dibutuhkan || 1)
                                });
                            });
                        }
                        if (rows.length > 0) {
                            const chunks = [];
                            for (let i = 0; i < rows.length; i += 200) {
                                chunks.push(rows.slice(i, i + 200));
                            }
                            for (const chunk of chunks) {
                                await sb.from('bom_recipes').insert(chunk);
                            }
                        }
                    } catch (err) {
                        console.warn('Supabase reset BOM error:', err);
                    }
                }
                return true;
            }
            return false;
        },

        // =====================================================================
        // SALES IMPORT HISTORY — Auto-Deduct Stock from Sales CSV (per Branch)
        // =====================================================================

        getSalesImportHistory: function() {
            this.init();
            const raw = localStorage.getItem(DB_KEYS.SALES_HISTORY);
            return raw ? JSON.parse(raw) : [];
        },

        loadSalesImportHistoryAsync: async function(branch) {
            const activeBranch = branch || this.getActiveBranch();
            const sb = this.getSupabase();

            if (sb) {
                try {
                    const { data, error } = await sb
                        .from('sales_imports')
                        .select('*')
                        .eq('branch', activeBranch)
                        .order('tanggal', { ascending: false });

                    if (!error && data) {
                        localStorage.setItem(DB_KEYS.SALES_HISTORY, JSON.stringify(data));
                        return data;
                    }
                } catch (err) {
                    console.warn('GindacoDB: Supabase load sales_imports error:', err);
                }
            }

            return this.getSalesImportHistory();
        },

        saveSalesImportBatch: async function(batch) {
            this.init();
            const branch = this.getActiveBranch();
            const currentUser = this.getCurrentUser();
            const history = this.getSalesImportHistory();

            const newBatch = {
                id: 'IMP_' + Date.now().toString(36).toUpperCase(),
                branch: branch,
                filename: batch.filename || 'unknown.csv',
                periode: batch.periode || '',
                tanggal: new Date().toISOString(),
                status: 'Selesai',
                total_bahan_terdampak: (batch.deductions || []).length,
                total_qty_terpakai: (batch.deductions || []).reduce((s, d) => s + (parseFloat(d.jumlah_terpakai) || 0), 0),
                deductions: batch.deductions || [],
                created_by: currentUser ? currentUser.nama : 'Staff'
            };

            history.unshift(newBatch);
            localStorage.setItem(DB_KEYS.SALES_HISTORY, JSON.stringify(history));

            // Simpan ke Supabase sales_imports
            const sb = this.getSupabase();
            if (sb) {
                try {
                    await sb.from('sales_imports').insert([{
                        id: newBatch.id,
                        branch: branch,
                        filename: newBatch.filename,
                        periode: newBatch.periode,
                        tanggal: newBatch.tanggal,
                        status: newBatch.status,
                        total_bahan_terdampak: newBatch.total_bahan_terdampak,
                        total_qty_terpakai: newBatch.total_qty_terpakai,
                        deductions: newBatch.deductions,
                        created_by: newBatch.created_by
                    }]);
                } catch (err) {
                    console.warn('Supabase insert sales_imports error:', err);
                }
            }

            return newBatch;
        },

        rollbackSalesImportBatch: async function(batchId) {
            this.init();
            const branch = this.getActiveBranch();
            const history = this.getSalesImportHistory();
            const idx = history.findIndex(b => b.id === batchId);
            if (idx === -1) return false;

            const batch = history[idx];
            const allBahan = this.getBahanBaku();
            const sb = this.getSupabase();

            // Kembalikan setiap deduction
            for (const d of (batch.deductions || [])) {
                const bahan = allBahan.find(b => b.id === d.id || b.kode_bahan === d.kode_bahan);
                if (bahan) {
                    const restored = parseFloat((parseFloat(bahan.stok_aktual || 0) + parseFloat(d.jumlah_terpakai || 0)).toFixed(4));
                    bahan.stok_aktual = restored;

                    if (sb) {
                        sb.from('materials')
                            .update({ stok_aktual: restored })
                            .eq('branch', branch)
                            .eq('kode_bahan', d.kode_bahan)
                            .then(({ error }) => {
                                if (error) console.warn('Supabase rollback material error:', error);
                            });
                    }
                }
            }

            this.saveBahanBaku(allBahan);

            // Hapus batch dari history
            history.splice(idx, 1);
            localStorage.setItem(DB_KEYS.SALES_HISTORY, JSON.stringify(history));

            if (sb) {
                try {
                    await sb.from('sales_imports').delete().eq('id', batchId).eq('branch', branch);
                } catch (err) {
                    console.warn('Supabase delete sales_imports error:', err);
                }
            }

            return true;
        },

        executeStockDeduction: function(deductions) {
            this.init();
            const branch = this.getActiveBranch();
            const allBahan = this.getBahanBaku();
            const sb = this.getSupabase();

            deductions.forEach(d => {
                const bahan = allBahan.find(b => b.id === d.id || b.kode_bahan === d.kode_bahan);
                if (bahan) {
                    const sisa = parseFloat((parseFloat(bahan.stok_aktual || 0) - parseFloat(d.jumlah_terpakai || 0)).toFixed(4));
                    bahan.stok_aktual = sisa;

                    if (sb) {
                        sb.from('materials')
                            .update({ stok_aktual: sisa })
                            .eq('branch', branch)
                            .eq('kode_bahan', d.kode_bahan)
                            .then(({ error }) => {
                                if (error) console.warn('Supabase deduct material error:', error);
                            });
                    }
                }
            });

            this.saveBahanBaku(allBahan);
        },

        // =====================================================================
        // FORECAST & SPK STATE (Cloud Supabase + Local Cache per Branch)
        // =====================================================================

        processWeeklySPK: function(menuW1, menuW2, alpha = 0.3, bufferUnit = 'days', bufferValue = 1.0) {
            const bahanW1 = this.explodeMenuSalesToIngredients(menuW1);
            const bahanW2 = this.explodeMenuSalesToIngredients(menuW2);
            const allRaw = this.getBahanBaku();

            const spkMaterials = [];
            let totalOrderItems = 0;
            let totalQtyOrder = 0.0;
            let totalW1 = 0.0;
            let totalW2 = 0.0;

            allRaw.forEach(b => {
                const kb = b.kode_bahan;
                const aktualLalu = bahanW1[kb] || 0.0;
                const aktualSekarang = bahanW2[kb] || 0.0;
                const ramalanLalu = aktualLalu;

                const rawForecast = (alpha * aktualSekarang) + ((1.0 - alpha) * ramalanLalu);
                const forecastSistem = parseFloat(rawForecast.toFixed(2));
                const finalForecast = forecastSistem;
                const stokAkhir = parseFloat(b.stok_aktual || 0);

                // Dynamic Safety Stock
                const dailyUsage = finalForecast / 7.0;
                let dynamicSafeStock = 0;

                if (bufferUnit === 'days') {
                    dynamicSafeStock = Math.round(dailyUsage * parseFloat(bufferValue || 1.0));
                } else if (bufferUnit === 'percent') {
                    dynamicSafeStock = Math.round(finalForecast * (parseFloat(bufferValue || 15.0) / 100.0));
                } else {
                    dynamicSafeStock = Math.round(dailyUsage * 1.0);
                }

                const targetStok = finalForecast + dynamicSafeStock;
                let saranOrder = 0.0;
                let isOrder = false;

                if (targetStok > stokAkhir) {
                    saranOrder = parseFloat((targetStok - stokAkhir).toFixed(2));
                    isOrder = true;
                    totalOrderItems++;
                    totalQtyOrder += saranOrder;
                } else {
                    saranOrder = 0.0;
                    isOrder = false;
                }

                totalW1 += aktualLalu;
                totalW2 += aktualSekarang;

                spkMaterials.push({
                    id: b.id,
                    kode_bahan: b.kode_bahan,
                    nama_bahan: b.nama_bahan,
                    satuan: b.satuan,
                    aktual_lalu: parseFloat(aktualLalu.toFixed(2)),
                    ramalan_lalu: parseFloat(ramalanLalu.toFixed(2)),
                    aktual_sekarang: parseFloat(aktualSekarang.toFixed(2)),
                    forecast_sistem: forecastSistem,
                    manual_override: null,
                    final_forecast: finalForecast,
                    daily_usage: parseFloat(dailyUsage.toFixed(2)),
                    dynamic_safety_stock: dynamicSafeStock,
                    target_stok: targetStok,
                    stok_fisik: stokAkhir,
                    saran_order: saranOrder,
                    order_final: saranOrder,
                    is_order: isOrder
                });
            });

            const state = {
                materials: spkMaterials,
                alpha: alpha,
                buffer_unit: bufferUnit,
                buffer_value: bufferValue,
                stats: {
                    total_materials: spkMaterials.length,
                    total_order_items: totalOrderItems,
                    total_qty_order: parseFloat(totalQtyOrder.toFixed(2)),
                    total_w1: parseFloat(totalW1.toFixed(2)),
                    total_w2: parseFloat(totalW2.toFixed(2))
                },
                updated_at: new Date().toISOString()
            };

            this.saveSPKState(state);
            return state;
        },

        getSPKState: function() {
            this.init();
            const raw = localStorage.getItem(DB_KEYS.SPK_MATERIALS);
            if (!raw) {
                const allRaw = this.getBahanBaku();
                const materials = allRaw.map(b => ({
                    id: b.id,
                    kode_bahan: b.kode_bahan,
                    nama_bahan: b.nama_bahan,
                    satuan: b.satuan,
                    aktual_lalu: 0.0,
                    ramalan_lalu: 0.0,
                    aktual_sekarang: 0.0,
                    forecast_sistem: 0.0,
                    manual_override: null,
                    final_forecast: 0.0,
                    daily_usage: 0.0,
                    dynamic_safety_stock: 0.0,
                    target_stok: 0.0,
                    stok_fisik: parseFloat(b.stok_aktual || 0),
                    saran_order: 0.0,
                    order_final: 0.0,
                    is_order: false
                }));
                const state = {
                    materials: materials,
                    alpha: 0.3,
                    buffer_unit: 'days',
                    buffer_value: 1.0,
                    stats: {
                        total_materials: materials.length,
                        total_order_items: 0,
                        total_qty_order: 0.0,
                        total_w1: 0.0,
                        total_w2: 0.0
                    },
                    updated_at: new Date().toISOString()
                };
                return state;
            }
            return JSON.parse(raw);
        },

        loadSPKStateAsync: async function(branch) {
            const activeBranch = branch || this.getActiveBranch();
            const sb = this.getSupabase();

            if (sb) {
                try {
                    const { data, error } = await sb
                        .from('weekly_forecasts')
                        .select('*')
                        .eq('branch', activeBranch)
                        .maybeSingle();

                    if (!error && data && data.materials) {
                        const state = {
                            materials: data.materials,
                            alpha: parseFloat(data.alpha || 0.3),
                            buffer_unit: data.buffer_unit || 'days',
                            buffer_value: parseFloat(data.buffer_value || 1.0),
                            stats: data.stats || {},
                            w1_dataset_id: data.w1_dataset_id,
                            w2_dataset_id: data.w2_dataset_id,
                            updated_at: data.updated_at
                        };
                        localStorage.setItem(DB_KEYS.SPK_MATERIALS, JSON.stringify(state));
                        return state;
                    }
                } catch (err) {
                    console.warn('GindacoDB: Supabase load SPK state error:', err);
                }
            }

            return this.getSPKState();
        },

        saveSPKState: function(state) {
            localStorage.setItem(DB_KEYS.SPK_MATERIALS, JSON.stringify(state));

            // Sync to Supabase weekly_forecasts
            const branch = this.getActiveBranch();
            const sb = this.getSupabase();
            if (sb) {
                sb.from('weekly_forecasts').upsert({
                    branch: branch,
                    alpha: state.alpha,
                    buffer_unit: state.buffer_unit,
                    buffer_value: state.buffer_value,
                    materials: state.materials,
                    stats: state.stats,
                    w1_dataset_id: state.w1_dataset_id || null,
                    w2_dataset_id: state.w2_dataset_id || null,
                    updated_at: new Date().toISOString()
                }, { onConflict: 'branch' }).then(({ error }) => {
                    if (error) console.warn('Supabase upsert weekly_forecast error:', error);
                });
            }
        }
    };

    // Auto initialize on script load
    GindacoDB.init();

    window.GindacoDB = GindacoDB;

})(window);