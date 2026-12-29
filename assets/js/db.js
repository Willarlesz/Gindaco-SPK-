/**
 * assets/js/db.js
 * Cloud Database Engine (Supabase) with Branch-Isolated Local Cache & Strict RBAC for Gindaco SPK
 * Connects to: https://nyxuzuqgxtrwrcssdyyq.supabase.co
 * Multi-branch support: All operational data is strictly namespaced & isolated by branch (outlet).
 * RBAC enforcement: Store Manager has full management access; Staff is restricted to read-only Weekly Forecasting.
 */

(function(window) {
    'use strict';

    const DEFAULT_BRANCH = 'GDC MAL ARTHA GADING 2';
    const SESSION_PEPPER = 'GDC_SPK_RBAC_SEAL_2026_V3';

    const DB_KEYS = Object.freeze({
        // Global / Master keys
        MENU: 'gindaco_menu',
        BOM: 'gindaco_bom_recipes',
        USERS: 'gindaco_users',
        CURRENT_USER: 'gindaco_current_user',
        INITIALIZED: 'gindaco_db_initialized_v2',
        LEGACY_MIGRATED: 'gindaco_branch_migrated_v3',
        PENDING_SYNC: 'gindaco_pending_sync_queue_v1',

        // Base prefixes for Branch-Namespaced Operational Data (BUG-02)
        BAHAN: 'gindaco_bahan_baku',
        HISTORIS: 'gindaco_historis',
        PENJUALAN: 'gindaco_penjualan',
        SPK_MATERIALS: 'gindaco_spk_materials',
        SPK_CONFIG: 'gindaco_spk_config',
        DATASETS: 'gindaco_monthly_datasets',
        SALES_HISTORY: 'gindaco_sales_import_history',
        BRANCH_INIT: 'gindaco_branch_initialized_v3'
    });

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

    // =========================================================================
    // PRIVATE CLOSURE HELPERS: SESSION SEALING, RBAC, & BRANCH NAMESPACING
    // =========================================================================

    function normalizeBranchName(branch) {
        const clean = String(branch || '').trim();
        return clean || DEFAULT_BRANCH;
    }

    function normalizeBranchSlug(branch) {
        return normalizeBranchName(branch)
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '') || 'GDC_MAL_ARTHA_GADING_2';
    }

    function branchStorageKey(baseKey, branchName) {
        return `${baseKey}__${normalizeBranchSlug(branchName)}`;
    }

    function computeSessionSeal(userObj) {
        if (!userObj || !userObj.nik) return '';
        const payload = [
            String(userObj.id || ''),
            String(userObj.nik || '').trim().toLowerCase(),
            normalizeBranchName(userObj.outlet),
            String(userObj.level || 'staff').trim().toLowerCase(),
            SESSION_PEPPER
        ].join('|');
        let h1 = 0xdeadbeef ^ payload.length;
        let h2 = 0x41c6ce57 ^ payload.length;
        for (let i = 0; i < payload.length; i++) {
            const ch = payload.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return 'S3_' + (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
    }

    function getInternalUsers() {
        try {
            const raw = localStorage.getItem(DB_KEYS.USERS);
            if (!raw) return DEFAULT_USERS.map(u => ({ ...u }));
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : DEFAULT_USERS.map(u => ({ ...u }));
        } catch (_) {
            return DEFAULT_USERS.map(u => ({ ...u }));
        }
    }

    function buildSealedSession(userObj) {
        const cleanUser = {
            id: userObj.id,
            nik: String(userObj.nik || '').trim().toLowerCase(),
            nama: String(userObj.nama || userObj.nik || 'User Gindaco').trim(),
            outlet: normalizeBranchName(userObj.outlet),
            level: String(userObj.level || 'staff').trim().toLowerCase() === 'manager' ? 'manager' : 'staff'
        };
        if (userObj.session_token) {
            cleanUser.session_token = String(userObj.session_token);
        }
        cleanUser.session_seal = computeSessionSeal(cleanUser);
        return cleanUser;
    }

    function persistAuthenticatedSession(userObj) {
        const sealed = buildSealedSession(userObj);
        localStorage.setItem(DB_KEYS.CURRENT_USER, JSON.stringify(sealed));
        if (window.SupabaseConfig && typeof window.SupabaseConfig.setSessionToken === 'function') {
            window.SupabaseConfig.setSessionToken(sealed.session_token || null);
        }
        ensureBranchNamespaceInitialized(sealed.outlet);
        return sealed;
    }

    function getVerifiedCurrentUser() {
        const raw = localStorage.getItem(DB_KEYS.CURRENT_USER);
        if (!raw || raw === 'null' || raw === 'undefined') return null;

        let parsed;
        try {
            parsed = JSON.parse(raw);
        } catch (_) {
            localStorage.removeItem(DB_KEYS.CURRENT_USER);
            return null;
        }

        if (!parsed || typeof parsed !== 'object' || !parsed.nik) {
            localStorage.removeItem(DB_KEYS.CURRENT_USER);
            return null;
        }

        const cleanNik = String(parsed.nik).trim().toLowerCase();
        const knownUsers = getInternalUsers();
        const localRecord = knownUsers.find(u => String(u.nik || '').trim().toLowerCase() === cleanNik);

        // 1. Jika sesi sudah memiliki session_seal, wajib cocok!
        if (parsed.session_seal) {
            const expectedSeal = computeSessionSeal(parsed);
            if (parsed.session_seal !== expectedSeal) {
                console.warn('GindacoDB Security: Manipulasi sesi terdeteksi. Sesi diakhiri.');
                localStorage.removeItem(DB_KEYS.CURRENT_USER);
                return null;
            }
            // Cross-check terhadap registry lokal jika user terdaftar lokal tanpa token cloud baru
            if (localRecord && !parsed.session_token) {
                if (
                    String(localRecord.level).toLowerCase() !== String(parsed.level).toLowerCase() ||
                    normalizeBranchSlug(localRecord.outlet) !== normalizeBranchSlug(parsed.outlet)
                ) {
                    console.warn('GindacoDB Security: Ketidakcocokan role/cabang sesi. Sesi diakhiri.');
                    localStorage.removeItem(DB_KEYS.CURRENT_USER);
                    return null;
                }
            }
            return {
                id: parsed.id,
                nik: cleanNik,
                nama: parsed.nama,
                outlet: normalizeBranchName(parsed.outlet),
                level: parsed.level === 'manager' ? 'manager' : 'staff',
                session_token: parsed.session_token || null
            };
        }

        // 2. Kompatibilitas mundur satu kali untuk sesi pra-migrasi:
        //    HANYA diterima jika nik, level, DAN outlet cocok persis dengan akun terdaftar di USERS.
        if (
            localRecord &&
            String(localRecord.level || 'staff').toLowerCase() === String(parsed.level || 'staff').toLowerCase() &&
            normalizeBranchSlug(localRecord.outlet) === normalizeBranchSlug(parsed.outlet || localRecord.outlet)
        ) {
            const upgraded = persistAuthenticatedSession(localRecord);
            return {
                id: upgraded.id,
                nik: upgraded.nik,
                nama: upgraded.nama,
                outlet: upgraded.outlet,
                level: upgraded.level,
                session_token: upgraded.session_token || null
            };
        }

        // Jika tidak ada seal dan tidak cocok dengan akun sah, tolak manipulasi storage!
        console.warn('GindacoDB Security: Sesi tanpa tanda tangan otentik ditolak.');
        localStorage.removeItem(DB_KEYS.CURRENT_USER);
        return null;
    }

    function requireAuthenticatedUser(operationName) {
        const user = getVerifiedCurrentUser();
        if (!user) {
            throw new Error(`Akses Ditolak (401): Anda harus login terlebih dahulu untuk menjalankan "${operationName || 'operasi ini'}".`);
        }
        return user;
    }

    function assertManagerRole(operationName) {
        const user = requireAuthenticatedUser(operationName);
        if (user.level !== 'manager') {
            throw new Error(`Akses Ditolak (403): Operasi "${operationName || 'Pengelolaan Data'}" hanya diizinkan untuk Store Manager.`);
        }
        return user;
    }

    function resolveAuthorizedBranch(requestedBranch, operationName) {
        const user = requireAuthenticatedUser(operationName || 'Akses Data Cabang');
        const userBranch = normalizeBranchName(user.outlet);
        if (requestedBranch !== undefined && requestedBranch !== null && String(requestedBranch).trim() !== '') {
            if (normalizeBranchSlug(requestedBranch) !== normalizeBranchSlug(userBranch)) {
                throw new Error(`Akses Ditolak (403): Pelanggaran isolasi cabang. Akun cabang "${userBranch}" tidak diizinkan mengakses data cabang "${requestedBranch}".`);
            }
        }
        ensureBranchNamespaceInitialized(userBranch);
        return userBranch;
    }

    // Inisialisasi namespace khusus untuk 1 cabang tanpa menyentuh cabang lain
    function ensureBranchNamespaceInitialized(branchName, forceResetBranch = false) {
        const branch = normalizeBranchName(branchName);
        const slug = normalizeBranchSlug(branch);
        const initKey = branchStorageKey(DB_KEYS.BRANCH_INIT, branch);

        if (!localStorage.getItem(initKey) || forceResetBranch) {
            const seed = window.GINDACO_SEED || { bahan_baku: [], bom_recipes: {}, menu: [], historis: [], penjualan: [] };
            const isDefaultMagBranch = (slug === normalizeBranchSlug(DEFAULT_BRANCH));

            const clonedBahan = (seed.bahan_baku || []).map(b => ({
                ...b,
                branch: branch
            }));
            const clonedDatasets = DEFAULT_BASELINE_DATASETS.map(ds => ({
                ...JSON.parse(JSON.stringify(ds)),
                id: isDefaultMagBranch ? ds.id : `${ds.id}__${slug}`,
                branch: branch
            }));

            localStorage.setItem(branchStorageKey(DB_KEYS.BAHAN, branch), JSON.stringify(clonedBahan));
            localStorage.setItem(branchStorageKey(DB_KEYS.DATASETS, branch), JSON.stringify(clonedDatasets));
            localStorage.setItem(branchStorageKey(DB_KEYS.SALES_HISTORY, branch), JSON.stringify([]));
            localStorage.setItem(
                branchStorageKey(DB_KEYS.HISTORIS, branch),
                JSON.stringify(isDefaultMagBranch ? (seed.historis || []) : [])
            );
            localStorage.setItem(
                branchStorageKey(DB_KEYS.PENJUALAN, branch),
                JSON.stringify(isDefaultMagBranch ? (seed.penjualan || []) : [])
            );
            localStorage.setItem(branchStorageKey(DB_KEYS.SPK_CONFIG, branch), JSON.stringify({
                alpha: 0.3,
                buffer_unit: 'days',
                buffer_value: 1.0,
                updated_at: new Date().toISOString()
            }));
            localStorage.removeItem(branchStorageKey(DB_KEYS.SPK_MATERIALS, branch));
            localStorage.setItem(initKey, 'true');
        }
    }

    // Migrasi aman data lama (un-namespaced) ke namespace cabang tanpa kehilangan data
    function migrateLegacyStorageOnce() {
        if (localStorage.getItem(DB_KEYS.LEGACY_MIGRATED) === 'true') return;

        let ownerBranch = DEFAULT_BRANCH;
        try {
            const rawSession = localStorage.getItem(DB_KEYS.CURRENT_USER);
            if (rawSession && rawSession !== 'null' && rawSession !== 'undefined') {
                const parsedSession = JSON.parse(rawSession);
                if (parsedSession && parsedSession.outlet) {
                    ownerBranch = normalizeBranchName(parsedSession.outlet);
                }
            }
        } catch (_) {}

        const partitionArrayByBranch = (legacyKey) => {
            const raw = localStorage.getItem(legacyKey);
            if (!raw) return;
            try {
                const arr = JSON.parse(raw);
                if (Array.isArray(arr) && arr.length > 0) {
                    const grouped = {};
                    arr.forEach(item => {
                        const b = normalizeBranchName((item && item.branch) ? item.branch : ownerBranch);
                        if (!grouped[b]) grouped[b] = [];
                        grouped[b].push({ ...item, branch: b });
                    });
                    Object.keys(grouped).forEach(b => {
                        ensureBranchNamespaceInitialized(b, false);
                        localStorage.setItem(branchStorageKey(legacyKey, b), JSON.stringify(grouped[b]));
                    });
                }
            } catch (_) {}
            localStorage.removeItem(legacyKey);
        };

        const moveSingleBranchKey = (legacyKey) => {
            const raw = localStorage.getItem(legacyKey);
            if (!raw) return;
            ensureBranchNamespaceInitialized(ownerBranch, false);
            localStorage.setItem(branchStorageKey(legacyKey, ownerBranch), raw);
            localStorage.removeItem(legacyKey);
        };

        // Partisi data array yang mungkin memiliki atribut branch
        partitionArrayByBranch(DB_KEYS.BAHAN);
        partitionArrayByBranch(DB_KEYS.DATASETS);
        partitionArrayByBranch(DB_KEYS.SALES_HISTORY);

        // Pindahkan state tunggal ke cabang pemilik sesi lama
        moveSingleBranchKey(DB_KEYS.SPK_MATERIALS);
        moveSingleBranchKey(DB_KEYS.SPK_CONFIG);
        moveSingleBranchKey(DB_KEYS.HISTORIS);
        moveSingleBranchKey(DB_KEYS.PENJUALAN);

        localStorage.setItem(DB_KEYS.LEGACY_MIGRATED, 'true');
    }

    // Antrean sinkronisasi cloud per cabang (agar logout tidak membuang data belum tersinkronisasi)
    function enqueuePendingSync(branch, opType, table, payload) {
        try {
            const raw = localStorage.getItem(DB_KEYS.PENDING_SYNC);
            const queue = raw ? JSON.parse(raw) : [];
            queue.push({
                id: 'SYNC_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
                branch: normalizeBranchName(branch),
                opType: opType,
                table: table,
                payload: payload,
                queued_at: new Date().toISOString()
            });
            localStorage.setItem(DB_KEYS.PENDING_SYNC, JSON.stringify(queue));
        } catch (e) {
            console.warn('GindacoDB: Gagal menyimpan antrean sinkronisasi:', e);
        }
    }

    async function flushPendingSyncForBranch(branch, sb) {
        if (!sb) return;
        let queue = [];
        try {
            queue = JSON.parse(localStorage.getItem(DB_KEYS.PENDING_SYNC) || '[]');
        } catch (_) {
            queue = [];
        }
        if (!Array.isArray(queue) || queue.length === 0) return;

        const targetSlug = normalizeBranchSlug(branch);
        const remaining = [];

        for (const item of queue) {
            if (normalizeBranchSlug(item.branch) !== targetSlug) {
                remaining.push(item);
                continue;
            }
            try {
                let res = null;
                if (item.opType === 'upsert') {
                    res = await sb.from(item.table).upsert(item.payload.data, item.payload.options || {});
                } else if (item.opType === 'insert') {
                    res = await sb.from(item.table).insert(item.payload.data);
                } else if (item.opType === 'update_material_kode') {
                    res = await sb.from('materials')
                        .update(item.payload.data)
                        .eq('branch', item.branch)
                        .eq('kode_bahan', item.payload.kode_bahan);
                } else if (item.opType === 'delete_by_id_branch') {
                    res = await sb.from(item.table)
                        .delete()
                        .eq('id', item.payload.id)
                        .eq('branch', item.branch);
                }
                if (res && res.error) {
                    remaining.push(item);
                }
            } catch (_) {
                remaining.push(item);
            }
        }

        localStorage.setItem(DB_KEYS.PENDING_SYNC, JSON.stringify(remaining));
    }

    function writeBranchBahanCacheInternal(branch, items) {
        localStorage.setItem(branchStorageKey(DB_KEYS.BAHAN, branch), JSON.stringify(items));
    }

    // =========================================================================
    // PUBLIC GINDACODB ENGINE
    // =========================================================================

    const GindacoDB = {
        CONFIG: Object.freeze({
            MANAGER_SECRET_CODE: 'GINDACO-SM-2026',
            ALPHA_MIN: 0.1,
            ALPHA_MAX: 0.9
        }),

        // Helper akses Supabase Client
        getSupabase: function() {
            if (window.SupabaseConfig && typeof window.SupabaseConfig.getClient === 'function') {
                return window.SupabaseConfig.getClient();
            }
            return window.supabaseClient || null;
        },

        // Dapatkan nama cabang (branch) user yang sedang login terverifikasi
        getActiveBranch: function() {
            const u = getVerifiedCurrentUser();
            return u ? normalizeBranchName(u.outlet) : null;
        },

        // Validasi ketat Parameter Alpha [0.1, 0.9] (BUG-03)
        parseAndValidateAlpha: function(rawVal) {
            if (rawVal === null || rawVal === undefined || typeof rawVal === 'boolean' || typeof rawVal === 'object') {
                return {
                    valid: false,
                    reason: 'empty',
                    message: 'Nilai Alpha tidak boleh kosong. Masukkan angka antara 0.10 sampai 0.90.'
                };
            }
            const str = String(rawVal).trim();
            if (str === '') {
                return {
                    valid: false,
                    reason: 'empty',
                    message: 'Nilai Alpha tidak boleh kosong. Masukkan angka antara 0.10 sampai 0.90.'
                };
            }
            if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(str)) {
                return {
                    valid: false,
                    reason: 'non_numeric',
                    message: 'Nilai Alpha harus berupa angka desimal yang valid (contoh: 0.30).'
                };
            }
            const num = Number(str);
            if (!Number.isFinite(num)) {
                return {
                    valid: false,
                    reason: 'non_numeric',
                    message: 'Nilai Alpha tidak valid (NaN / Infinity ditolak).'
                };
            }
            if (num < 0.1 - 1e-9 || num > 0.9 + 1e-9) {
                return {
                    valid: false,
                    reason: 'out_of_range',
                    message: `Nilai Alpha (${num}) berada di luar batas! Rentang yang diizinkan adalah 0.10 sampai 0.90.`
                };
            }
            return {
                valid: true,
                value: parseFloat(num.toFixed(4)),
                message: ''
            };
        },

        isValidAlpha: function(rawVal) {
            return this.parseAndValidateAlpha(rawVal).valid;
        },

        // Inisialisasi Master Data Global & Migrasi Namespace Cabang
        init: function(forceReset = false) {
            if (forceReset) {
                // BUG-01: Reset Database hanya boleh dilakukan oleh Store Manager!
                const manager = assertManagerRole('Reset Database ke Awal');
                const seed = window.GINDACO_SEED || { bahan_baku: [], bom_recipes: {}, menu: [], historis: [], penjualan: [] };
                localStorage.setItem(DB_KEYS.MENU, JSON.stringify(seed.menu || []));
                localStorage.setItem(DB_KEYS.BOM, JSON.stringify(seed.bom_recipes || {}));
                localStorage.setItem('gindaco_bom_sanitized_v3', 'true');
                // Reset HANYA data operasional cabang Manager yang sedang aktif (tidak merusak cabang lain!)
                ensureBranchNamespaceInitialized(manager.outlet, true);
                return true;
            }

            const isInitialized = localStorage.getItem(DB_KEYS.INITIALIZED);
            const bomSanitized = localStorage.getItem('gindaco_bom_sanitized_v3');

            if (!isInitialized) {
                const seed = window.GINDACO_SEED || { bahan_baku: [], bom_recipes: {}, menu: [], historis: [], penjualan: [] };
                localStorage.setItem(DB_KEYS.MENU, JSON.stringify(seed.menu || []));
                localStorage.setItem(DB_KEYS.BOM, JSON.stringify(seed.bom_recipes || {}));
                if (!localStorage.getItem(DB_KEYS.USERS)) {
                    localStorage.setItem(DB_KEYS.USERS, JSON.stringify(DEFAULT_USERS));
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

            if (!localStorage.getItem(DB_KEYS.USERS)) {
                localStorage.setItem(DB_KEYS.USERS, JSON.stringify(DEFAULT_USERS));
            }

            migrateLegacyStorageOnce();

            const currentUser = getVerifiedCurrentUser();
            if (currentUser && currentUser.outlet) {
                ensureBranchNamespaceInitialized(currentUser.outlet, false);
            }
            return true;
        },

        // =====================================================================
        // DATA BAHAN BAKU (MATERIALS) - Strictly Isolated per Active Branch
        // =====================================================================

        getBahanBaku: function() {
            this.init();
            const branch = resolveAuthorizedBranch(undefined, 'Baca Data Bahan Baku');
            return JSON.parse(localStorage.getItem(branchStorageKey(DB_KEYS.BAHAN, branch)) || '[]');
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
            const manager = assertManagerRole('Simpan Data Bahan Baku');
            if (!Array.isArray(items)) {
                throw new Error('Data bahan baku harus berupa array.');
            }
            writeBranchBahanCacheInternal(manager.outlet, items);
            return true;
        },

        loadBahanBakuAsync: async function(requestedBranch) {
            const activeBranch = resolveAuthorizedBranch(requestedBranch, 'Muat Data Bahan Baku Cloud');
            const sb = this.getSupabase();

            if (sb) {
                try {
                    if (this.isManager()) {
                        await flushPendingSyncForBranch(activeBranch, sb);
                    }
                    let { data, error } = await sb
                        .from('materials')
                        .select('*')
                        .eq('branch', activeBranch)
                        .order('id', { ascending: true });

                    if (!error && data) {
                        if (data.length === 0) {
                            data = await provisionBranchMaterialsInternal(activeBranch, sb, this.isManager());
                        }
                        if (data && data.length > 0) {
                            const filtered = data.filter(row => !row.branch || normalizeBranchSlug(row.branch) === normalizeBranchSlug(activeBranch));
                            if (filtered.length > 0) {
                                writeBranchBahanCacheInternal(activeBranch, filtered);
                                return filtered;
                            }
                        }
                    }
                } catch (err) {
                    console.warn('GindacoDB: Supabase load materials error, using branch cache:', err);
                }
            }

            return this.getBahanBaku();
        },

        provisionBranchMaterials: async function(requestedBranch) {
            const manager = assertManagerRole('Provision Master Bahan Cabang');
            const activeBranch = resolveAuthorizedBranch(requestedBranch || manager.outlet, 'Provision Master Bahan Cabang');
            return provisionBranchMaterialsInternal(activeBranch, this.getSupabase(), true);
        },

        updateBahanBaku: function(id, updatedData) {
            const manager = assertManagerRole('Edit Bahan Baku');
            this.init();
            const branch = normalizeBranchName(manager.outlet);
            const list = this.getBahanBaku();
            const index = list.findIndex(b => b.id === parseInt(id, 10));
            if (index !== -1) {
                const targetKode = list[index].kode_bahan;
                list[index] = {
                    ...list[index],
                    ...updatedData,
                    branch: branch,
                    updated_at: new Date().toISOString()
                };
                writeBranchBahanCacheInternal(branch, list);
                this.syncInventoryToSPKCache(list);

                const sb = this.getSupabase();
                if (sb) {
                    sb.from('materials')
                        .update(updatedData)
                        .eq('branch', branch)
                        .eq('kode_bahan', targetKode)
                        .then(({ error }) => {
                            if (error) {
                                console.warn('Supabase update material error:', error);
                                enqueuePendingSync(branch, 'update_material_kode', 'materials', {
                                    kode_bahan: targetKode,
                                    data: updatedData
                                });
                            }
                        })
                        .catch(() => {
                            enqueuePendingSync(branch, 'update_material_kode', 'materials', {
                                kode_bahan: targetKode,
                                data: updatedData
                            });
                        });
                } else {
                    enqueuePendingSync(branch, 'update_material_kode', 'materials', {
                        kode_bahan: targetKode,
                        data: updatedData
                    });
                }
                return true;
            }
            return false;
        },

        addBahanBaku: async function(data) {
            const manager = assertManagerRole('Tambah Bahan Baku');
            this.init();
            const branch = normalizeBranchName(manager.outlet);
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
            writeBranchBahanCacheInternal(branch, list);

            const sb = this.getSupabase();
            const rowPayload = {
                branch: branch,
                kode_bahan: newItem.kode_bahan,
                nama_bahan: newItem.nama_bahan,
                satuan: newItem.satuan,
                stok_aktual: newItem.stok_aktual,
                safety_stock: newItem.safety_stock
            };
            if (sb) {
                try {
                    const { data: inserted, error } = await sb.from('materials').insert([rowPayload]).select();

                    if (!error && inserted && inserted[0]) {
                        newItem.id = inserted[0].id;
                        writeBranchBahanCacheInternal(branch, list);
                    } else if (error) {
                        enqueuePendingSync(branch, 'insert', 'materials', { data: [rowPayload] });
                    }
                } catch (err) {
                    console.warn('Supabase insert material error:', err);
                    enqueuePendingSync(branch, 'insert', 'materials', { data: [rowPayload] });
                }
            } else {
                enqueuePendingSync(branch, 'insert', 'materials', { data: [rowPayload] });
            }

            return newItem;
        },

        deleteBahanBaku: async function(id) {
            const manager = assertManagerRole('Hapus Bahan Baku');
            this.init();
            const branch = normalizeBranchName(manager.outlet);
            let list = this.getBahanBaku();
            const target = list.find(b => b.id === parseInt(id, 10));
            list = list.filter(b => b.id !== parseInt(id, 10));
            writeBranchBahanCacheInternal(branch, list);

            const sb = this.getSupabase();
            if (sb && target) {
                try {
                    const { error } = await sb.from('materials')
                        .delete()
                        .eq('branch', branch)
                        .eq('kode_bahan', target.kode_bahan);
                    if (error) {
                        enqueuePendingSync(branch, 'delete_by_id_branch', 'materials', { id: target.id });
                    }
                } catch (err) {
                    console.warn('Supabase delete material error:', err);
                    enqueuePendingSync(branch, 'delete_by_id_branch', 'materials', { id: target.id });
                }
            }
            return true;
        },

        // =====================================================================
        // DATA HISTORIS & PENJUALAN - Strictly Isolated per Active Branch
        // =====================================================================

        getHistoris: function() {
            this.init();
            const branch = resolveAuthorizedBranch(undefined, 'Baca Data Historis');
            return JSON.parse(localStorage.getItem(branchStorageKey(DB_KEYS.HISTORIS, branch)) || '[]');
        },

        getPenjualan: function() {
            this.init();
            const branch = resolveAuthorizedBranch(undefined, 'Baca Data Penjualan');
            return JSON.parse(localStorage.getItem(branchStorageKey(DB_KEYS.PENJUALAN, branch)) || '[]');
        },

        // =====================================================================
        // DATASETS POS (W-1 dan W-0) - Strictly Isolated per Branch & RBAC
        // =====================================================================

        getMonthlyDatasets: function() {
            this.init();
            const branch = resolveAuthorizedBranch(undefined, 'Baca Dataset Penjualan POS');
            const key = branchStorageKey(DB_KEYS.DATASETS, branch);
            const raw = localStorage.getItem(key);
            if (!raw) {
                ensureBranchNamespaceInitialized(branch, false);
                return JSON.parse(localStorage.getItem(key) || '[]');
            }
            return JSON.parse(raw);
        },

        loadMonthlyDatasetsAsync: async function(requestedBranch) {
            const activeBranch = resolveAuthorizedBranch(requestedBranch, 'Muat Dataset POS Cloud');
            const sb = this.getSupabase();

            if (sb) {
                try {
                    const { data, error } = await sb
                        .from('pos_datasets')
                        .select('*')
                        .eq('branch', activeBranch)
                        .order('uploaded_at', { ascending: false });

                    if (!error && data && data.length > 0) {
                        const filtered = data.filter(d => normalizeBranchSlug(d.branch) === normalizeBranchSlug(activeBranch));
                        if (filtered.length > 0) {
                            localStorage.setItem(branchStorageKey(DB_KEYS.DATASETS, activeBranch), JSON.stringify(filtered));
                            return filtered;
                        }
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
            const manager = assertManagerRole('Simpan Dataset Penjualan POS');
            this.init();
            const branch = normalizeBranchName(manager.outlet);
            const slug = normalizeBranchSlug(branch);
            const datasets = this.getMonthlyDatasets();

            let dsObj = {};
            if (typeof datasetOrName === 'object' && datasetOrName !== null) {
                dsObj = {
                    id: datasetOrName.id || `DS_${slug}_${Date.now().toString(36).toUpperCase()}`,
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
                    salesArr = menuSalesMap.map(it => ({
                        code: String(it.code || '').trim(),
                        name: it.name || it.code || '',
                        qty: parseFloat(it.qty) || 0
                    })).filter(it => it.code && it.qty > 0);
                } else if (typeof menuSalesMap === 'object' && menuSalesMap !== null) {
                    salesArr = Object.entries(menuSalesMap).map(([k, val]) => ({
                        code: String((val && val.code) ? val.code : k).trim(),
                        name: (val && val.name) ? val.name : k,
                        qty: parseFloat(val && val.qty !== undefined ? val.qty : val) || 0
                    })).filter(it => it.code && it.qty > 0);
                }
                dsObj = {
                    id: `DS_${slug}_${Date.now().toString(36).toUpperCase()}`,
                    branch: branch,
                    periode: String(datasetOrName || '').trim(),
                    bulan: 'N/A',
                    tahun: new Date().getFullYear(),
                    filename: filename || 'upload.csv',
                    uploaded_at: new Date().toISOString(),
                    raw_row_count: parseInt(rawRowCount || salesArr.length, 10) || 0,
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

            localStorage.setItem(branchStorageKey(DB_KEYS.DATASETS, branch), JSON.stringify(datasets));

            const sb = this.getSupabase();
            const upsertPayload = {
                id: dsObj.id,
                branch: branch,
                periode: dsObj.periode,
                filename: dsObj.filename,
                uploaded_at: dsObj.uploaded_at,
                raw_row_count: dsObj.raw_row_count,
                menu_sales: dsObj.menu_sales,
                status: dsObj.status
            };
            if (sb) {
                sb.from('pos_datasets').upsert(upsertPayload).then(({ error }) => {
                    if (error) {
                        console.warn('Supabase upsert pos_dataset error:', error);
                        enqueuePendingSync(branch, 'upsert', 'pos_datasets', { data: upsertPayload });
                    }
                }).catch(() => {
                    enqueuePendingSync(branch, 'upsert', 'pos_datasets', { data: upsertPayload });
                });
            } else {
                enqueuePendingSync(branch, 'upsert', 'pos_datasets', { data: upsertPayload });
            }

            return dsObj;
        },

        updateMonthlyDatasetItems: function(periode, updatedItems) {
            const manager = assertManagerRole('Edit Dataset Penjualan POS');
            this.init();
            const branch = normalizeBranchName(manager.outlet);
            const datasets = this.getMonthlyDatasets();
            const cleanPeriode = String(periode || '').trim().toLowerCase();
            const ds = datasets.find(d => String(d.periode).trim().toLowerCase() === cleanPeriode);
            if (!ds) return false;

            ds.menu_sales = updatedItems;
            ds.raw_row_count = updatedItems.length;
            ds.uploaded_at = new Date().toISOString();

            localStorage.setItem(branchStorageKey(DB_KEYS.DATASETS, branch), JSON.stringify(datasets));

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
            const manager = assertManagerRole('Hapus Dataset Penjualan POS');
            const cleanPeriode = String(periode || '').trim().toLowerCase();
            const branch = normalizeBranchName(manager.outlet);
            let datasets = this.getMonthlyDatasets();
            const target = datasets.find(d => String(d.periode).trim().toLowerCase() === cleanPeriode);

            datasets = datasets.filter(d => String(d.periode).trim().toLowerCase() !== cleanPeriode);
            localStorage.setItem(branchStorageKey(DB_KEYS.DATASETS, branch), JSON.stringify(datasets));

            const sb = this.getSupabase();
            if (sb && target) {
                sb.from('pos_datasets').delete().eq('id', target.id).eq('branch', branch).then(({ error }) => {
                    if (error) console.warn('Supabase delete pos_dataset error:', error);
                });
            }

            return true;
        },

        resetBranchDatasetsToDefault: function() {
            const manager = assertManagerRole('Reset Dataset Baseline POS');
            const branch = normalizeBranchName(manager.outlet);
            const slug = normalizeBranchSlug(branch);
            const isDefaultMagBranch = (slug === normalizeBranchSlug(DEFAULT_BRANCH));
            const clonedDatasets = DEFAULT_BASELINE_DATASETS.map(ds => ({
                ...JSON.parse(JSON.stringify(ds)),
                id: isDefaultMagBranch ? ds.id : `${ds.id}__${slug}`,
                branch: branch
            }));
            localStorage.setItem(branchStorageKey(DB_KEYS.DATASETS, branch), JSON.stringify(clonedDatasets));
            return clonedDatasets;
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
            if (!csvText || typeof csvText !== 'string' || !csvText.trim()) {
                throw new Error('File CSV kosong atau tidak berisi teks data yang valid.');
            }

            if (/\x00/.test(csvText) || csvText.startsWith('PK\x03\x04') || csvText.startsWith('%PDF-')) {
                throw new Error('File terdeteksi sebagai dokumen biner (bukan CSV teks murni). Pastikan file disimpan dalam format CSV (Comma delimited).');
            }

            const cleanText = csvText.replace(/^\uFEFF/, '');
            const lines = cleanText.split(/\r\n|\n|\r/).filter(l => l.trim().length > 0);
            if (lines.length < 2) {
                throw new Error('File CSV tidak memiliki baris data transaksi (minimal harus terdiri dari 1 baris header dan 1 baris data).');
            }

            const countOutsideQuotes = function(str, sep) {
                let count = 0;
                let inQ = false;
                for (let i = 0; i < str.length; i++) {
                    const ch = str[i];
                    if (ch === '"' || ch === "'") inQ = !inQ;
                    else if (ch === sep && !inQ) count++;
                }
                return count;
            };
            const delimiter = countOutsideQuotes(lines[0], ';') > countOutsideQuotes(lines[0], ',') ? ';' : ',';

            const splitCSVRow = function(rowStr) {
                const res = [];
                let insideQuote = false;
                let quoteChar = '';
                let entry = '';
                for (let i = 0; i < rowStr.length; i++) {
                    const char = rowStr[i];
                    if ((char === '"' || char === "'") && (!insideQuote || char === quoteChar)) {
                        if (insideQuote && rowStr[i + 1] === quoteChar) {
                            entry += char;
                            i++;
                        } else {
                            insideQuote = !insideQuote;
                            quoteChar = insideQuote ? char : '';
                        }
                    } else if (char === delimiter && !insideQuote) {
                        res.push(entry.trim());
                        entry = '';
                    } else {
                        entry += char;
                    }
                }
                res.push(entry.trim());
                return res;
            };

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
                const missingCols = [];
                if (colCode === -1) missingCols.push('kode artikel ("article_code" / "kode_menu")');
                if (colQty === -1) missingCols.push('kuantitas ("quantity" / "qty")');
                const foundPreview = header.filter(Boolean).slice(0, 6).join(', ') || '(header tidak terbaca)';
                throw new Error(`Struktur kolom CSV tidak sesuai: kolom ${missingCols.join(' dan ')} tidak ditemukan. Kolom yang terdeteksi: [${foundPreview}].`);
            }

            const menuSalesMap = {};
            let totalRawRows = 0;
            let detectedYear = null;
            let detectedMonthNum = null;

            const monthsId = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

            for (let i = 1; i < lines.length; i++) {
                const row = splitCSVRow(lines[i]);
                if (row.length <= Math.max(colCode, colQty)) continue;

                if (colVoid !== -1) {
                    const v = (row[colVoid] || '').toLowerCase().replace(/["']/g, '').trim();
                    if (['true', '1', 't', 'yes', 'void'].includes(v)) continue;
                }

                const code = String(row[colCode] || '').replace(/["']/g, '').trim();
                const name = (colName !== -1 && row[colName]) ? String(row[colName]).replace(/["']/g, '').trim() : code;
                const qtyVal = parseFloat(String(row[colQty]).replace(/["']/g, '').replace(/,/g, '.')) || 0;

                if (!code) continue;
                const codeUpper = code.toUpperCase();
                const nameUpper = name.toUpperCase();
                const isSummaryRow =
                    codeUpper === 'TOTAL' || codeUpper.startsWith('TOTAL') || codeUpper.includes('SUBTOTAL') || codeUpper.includes('SUMMARY') ||
                    nameUpper === 'TOTAL' || nameUpper.startsWith('TOTAL ') || nameUpper.includes('SUBTOTAL') || nameUpper.includes('SUB TOTAL') ||
                    nameUpper.includes('GRAND TOTAL') || nameUpper.includes('RINGKASAN') || nameUpper.includes('SUMMARY') ||
                    nameUpper.includes('TOTAL SALES') || nameUpper.includes('TOTAL QTY');

                if (isSummaryRow) continue;
                if (qtyVal <= 0 || isNaN(qtyVal)) continue;

                totalRawRows++;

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

            if (totalRawRows === 0 || menuSalesArray.length === 0) {
                throw new Error('Tidak ditemukan baris data penjualan yang valid (kuantitas > 0 dan bukan transaksi void) di dalam file CSV.');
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
        // AUTHENTICATION, RBAC, & USERS (Cloud Supabase RPC + Local Fallback)
        // =====================================================================

        // Sanitized user list (never exposes plaintext passwords to console)
        getUsers: function() {
            assertManagerRole('Lihat Daftar Pengguna');
            this.init();
            return getInternalUsers().map(u => ({
                id: u.id,
                nik: u.nik,
                nama: u.nama,
                outlet: u.outlet,
                level: u.level
            }));
        },

        getCurrentUser: function() {
            this.init();
            return getVerifiedCurrentUser();
        },

        isLoggedIn: function() {
            return this.getCurrentUser() !== null;
        },

        isManager: function() {
            const u = this.getCurrentUser();
            return !!(u && u.level === 'manager');
        },

        isStaff: function() {
            const u = this.getCurrentUser();
            return !!(u && u.level === 'staff');
        },

        assertManager: function(operationName) {
            return assertManagerRole(operationName);
        },

        requireAuth: function() {
            if (!this.isLoggedIn()) {
                window.location.replace('login.html');
                return false;
            }
            return true;
        },

        requireManager: function() {
            if (!this.isLoggedIn()) {
                window.location.replace('login.html');
                return false;
            }
            if (!this.isManager()) {
                window.location.replace('weekly_forecast.html?denied=1');
                return false;
            }
            return true;
        },

        /**
         * Proteksi dari manipulasi console: setCurrentUser menolak objek palsu tanpa segel kriptografis
         * atau tanpa verifikasi password yang cocok dengan akun terdaftar.
         */
        setCurrentUser: function(user) {
            if (!user) {
                this.logout();
                return null;
            }
            if (user.session_seal && user.session_seal === computeSessionSeal(user)) {
                return persistAuthenticatedSession(user);
            }
            const cleanNik = String(user.nik || '').trim().toLowerCase();
            const found = getInternalUsers().find(u => String(u.nik || '').trim().toLowerCase() === cleanNik);
            if (
                found &&
                user.password !== undefined &&
                String(user.password) === String(found.password) &&
                String(user.level || found.level).toLowerCase() === String(found.level).toLowerCase() &&
                normalizeBranchSlug(user.outlet || found.outlet) === normalizeBranchSlug(found.outlet)
            ) {
                return persistAuthenticatedSession(found);
            }
            throw new Error('Akses Ditolak (403): Manipulasi sesi ditolak. Silakan login menggunakan kredensial yang sah.');
        },

        login: async function(nikOrEmail, password) {
            this.init();
            const cleanIdent = String(nikOrEmail || '').trim().toLowerCase();
            const cleanPass = String(password || '');

            if (!cleanIdent || !cleanPass) {
                return { success: false, message: 'Username / NIK dan Password wajib diisi!' };
            }

            const sb = this.getSupabase();
            if (sb) {
                // 1A. Utama: Gunakan SECURITY DEFINER RPC rpc_login (mendukung RLS ketat & token sesi server)
                try {
                    const { data: rpcRes, error: rpcErr } = await sb.rpc('rpc_login', {
                        p_nik: cleanIdent,
                        p_password: cleanPass
                    });
                    if (!rpcErr && rpcRes && typeof rpcRes === 'object') {
                        if (rpcRes.success && rpcRes.user) {
                            const sealed = persistAuthenticatedSession(rpcRes.user);
                            this.loadBahanBakuAsync(sealed.outlet).catch(() => {});
                            return { success: true, user: sealed };
                        } else if (rpcRes.success === false) {
                            return { success: false, message: rpcRes.message || 'Username/NIK atau Password salah.' };
                        }
                    }
                } catch (rpcEx) {
                    console.warn('GindacoDB: rpc_login belum tersedia/offline, mencoba fallback:', rpcEx);
                }

                // 1B. Kompatibilitas sebelum SQL migration dijalankan: cek tabel users langsung
                try {
                    const { data, error } = await sb
                        .from('users')
                        .select('*')
                        .eq('nik', cleanIdent)
                        .limit(1);

                    if (!error && data && data.length > 0) {
                        const user = data[0];
                        if (String(user.password) === cleanPass) {
                            const sealed = persistAuthenticatedSession(user);
                            this.loadBahanBakuAsync(sealed.outlet).catch(() => {});
                            return { success: true, user: sealed };
                        } else {
                            return { success: false, message: 'Password salah. Silakan periksa kembali!' };
                        }
                    }
                } catch (err) {
                    console.warn('GindacoDB: Supabase login check error, falling back to local registry:', err);
                }
            }

            // 2. Fallback verifikasi lokal
            const users = getInternalUsers();
            const found = users.find(u => {
                const uNik = String(u.nik || '').trim().toLowerCase();
                const uEmail = String(u.email || '').trim().toLowerCase();
                return (uNik === cleanIdent || uEmail === cleanIdent) && String(u.password) === cleanPass;
            });

            if (found) {
                const sealed = persistAuthenticatedSession(found);
                return { success: true, user: sealed };
            }

            return { success: false, message: 'Username/NIK atau Password salah. Silakan periksa kembali!' };
        },

        register: async function(nik, nama, password, level = 'staff', outlet = DEFAULT_BRANCH, secretCode = '') {
            this.init();
            const cleanNik = String(nik || '').trim().toLowerCase();
            const cleanNama = String(nama || '').trim();
            const cleanPass = String(password || '');
            const cleanOutlet = normalizeBranchName(outlet);
            const cleanLevel = String(level || 'staff').trim().toLowerCase() === 'manager' ? 'manager' : 'staff';

            if (!cleanNik || !cleanNama || !cleanPass) {
                return { success: false, message: 'Semua kolom formulir wajib diisi!' };
            }

            if (cleanLevel === 'manager') {
                const expectedCode = this.CONFIG.MANAGER_SECRET_CODE;
                const enteredCode = String(secretCode || '').trim();
                if (!enteredCode) {
                    return { success: false, message: 'Kode Khusus Store Manager wajib diisi untuk peran Store Manager!' };
                }
                if (enteredCode !== expectedCode) {
                    return { success: false, message: 'Kode Otorisasi Store Manager tidak valid! Akses pendaftaran ditolak.' };
                }
            }

            const sb = this.getSupabase();
            let newUser = null;

            if (sb) {
                // 1A. Utama: Gunakan SECURITY DEFINER RPC rpc_register
                try {
                    const { data: rpcRes, error: rpcErr } = await sb.rpc('rpc_register', {
                        p_nik: cleanNik,
                        p_nama: cleanNama,
                        p_password: cleanPass,
                        p_level: cleanLevel,
                        p_outlet: cleanOutlet,
                        p_secret_code: String(secretCode || '').trim()
                    });
                    if (!rpcErr && rpcRes && typeof rpcRes === 'object') {
                        if (!rpcRes.success) {
                            return { success: false, message: rpcRes.message || 'Pendaftaran ditolak.' };
                        }
                        newUser = { ...rpcRes.user, password: cleanPass };
                    }
                } catch (_) {}

                // 1B. Fallback sebelum SQL migration dijalankan
                if (!newUser) {
                    try {
                        const { data: existing, error: exErr } = await sb
                            .from('users')
                            .select('id')
                            .eq('nik', cleanNik)
                            .limit(1);

                        if (!exErr && existing && existing.length > 0) {
                            return { success: false, message: `Username/NIK "${nik.trim()}" sudah terdaftar di sistem!` };
                        }

                        if (!exErr) {
                            const { data, error } = await sb
                                .from('users')
                                .insert([{
                                    nik: cleanNik,
                                    nama: cleanNama,
                                    outlet: cleanOutlet,
                                    password: cleanPass,
                                    level: cleanLevel
                                }])
                                .select();

                            if (!error && data && data.length > 0) {
                                newUser = data[0];
                            }
                        }
                    } catch (err) {
                        console.warn('GindacoDB: Supabase register error:', err);
                    }
                }
            }

            const users = getInternalUsers();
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
                    level: cleanLevel,
                    created_at: new Date().toISOString()
                };
            }

            if (!users.some(u => String(u.nik || '').trim().toLowerCase() === cleanNik)) {
                users.push(newUser);
                localStorage.setItem(DB_KEYS.USERS, JSON.stringify(users));
            }

            // Inisialisasi namespace lokal cabang baru tanpa menyentuh cabang lain
            ensureBranchNamespaceInitialized(cleanOutlet, false);

            return {
                success: true,
                user: {
                    id: newUser.id,
                    nik: newUser.nik,
                    nama: newUser.nama,
                    outlet: newUser.outlet,
                    level: newUser.level
                }
            };
        },

        /**
         * Logout aman (BUG-02): Mencabut sesi pengguna aktif TANPA menghapus namespace
         * LocalStorage cabang maupun antrean sinkronisasi yang belum terkirim ke Cloud.
         */
        logout: function() {
            const sb = this.getSupabase();
            if (sb) {
                try {
                    sb.rpc('rpc_logout').catch(() => {});
                } catch (_) {}
            }
            if (window.SupabaseConfig && typeof window.SupabaseConfig.clearSessionToken === 'function') {
                window.SupabaseConfig.clearSessionToken();
            }
            localStorage.removeItem(DB_KEYS.CURRENT_USER);
        },

        // =====================================================================
        // SPK RECIPE EXPLOSION & WEEKLY FORECAST ENGINE
        // =====================================================================

        getBOMRecipes: function() {
            this.init();
            requireAuthenticatedUser('Baca Resep BOM');
            return JSON.parse(localStorage.getItem(DB_KEYS.BOM) || '{}');
        },

        loadBOMRecipesAsync: async function() {
            requireAuthenticatedUser('Muat Resep BOM Cloud');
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
            requireAuthenticatedUser('Baca Master Menu');
            return JSON.parse(localStorage.getItem(DB_KEYS.MENU) || '[]');
        },

        loadMenusAsync: async function() {
            requireAuthenticatedUser('Muat Master Menu Cloud');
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

            if (!code || !nameUpper ||
                nameUpper === 'TOTAL' || nameUpper.startsWith('TOTAL ') || nameUpper.includes('SUBTOTAL') ||
                nameUpper.includes('GRAND TOTAL') || nameUpper.includes('RINGKASAN') || nameUpper.includes('SUMMARY') ||
                code.toUpperCase().includes('TOTAL') || code.toUpperCase().includes('SUM')) {
                return null;
            }

            const menus = this.getMenus();
            const menuFound = menus.find(m => String(m.kode_menu).trim() === code);
            if (menuFound) {
                return { type: 'menu', id: menuFound.id };
            }

            if (POS_CODE_TO_MENU[code]) {
                return { type: 'menu', id: POS_CODE_TO_MENU[code] };
            }

            const bahanList = this.getBahanBaku();
            const bbFound = bahanList.find(b => String(b.kode_bahan).trim() === code);
            if (bbFound) {
                return { type: 'bahan_direct', kode_bahan: code, qty_multiplier: 1.0 };
            }

            if (ADDONS_MAPPING[code]) {
                return { type: 'bahan_direct', kode_bahan: ADDONS_MAPPING[code].kode, qty_multiplier: ADDONS_MAPPING[code].m };
            }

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
        // BOM / RECIPE MANAGER CRUD METHODS (Manager-Only RBAC)
        // =====================================================================

        saveBOMRecipes: function(recipes) {
            assertManagerRole('Simpan Resep Master BOM');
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
            assertManagerRole('Edit Takaran Resep BOM');
            this.init();
            const recipes = this.getBOMRecipes();
            const mId = String(menuId);
            if (!recipes[mId]) recipes[mId] = [];

            const item = recipes[mId].find(it => String(it.kode_bahan).trim() === String(kode_bahan).trim());
            if (item) {
                item.qty_dibutuhkan = parseFloat(parseFloat(newQty || 0).toFixed(4));
                this.saveBOMRecipes(recipes);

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
            assertManagerRole('Tambah Bahan Resep BOM');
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
            assertManagerRole('Hapus Bahan Resep BOM');
            this.init();
            const recipes = this.getBOMRecipes();
            const mId = String(menuId);
            if (!recipes[mId]) return { success: false, message: 'Resep menu tidak ditemukan.' };

            const kb = String(kode_bahan).trim();
            const initialLen = recipes[mId].length;
            recipes[mId] = recipes[mId].filter(it => String(it.kode_bahan).trim() !== kb);

            if (recipes[mId].length < initialLen) {
                this.saveBOMRecipes(recipes);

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
            assertManagerRole('Reset Master BOM ke Default');
            const seed = window.GINDACO_SEED;
            if (seed && seed.bom_recipes) {
                localStorage.setItem(DB_KEYS.BOM, JSON.stringify(seed.bom_recipes));
                localStorage.setItem('gindaco_bom_sanitized_v3', 'true');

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
        // SALES IMPORT HISTORY — Auto-Deduct Stock (Manager-Only & per Branch)
        // =====================================================================

        getSalesImportHistory: function() {
            this.init();
            const branch = resolveAuthorizedBranch(undefined, 'Baca Riwayat Impor Penjualan');
            const raw = localStorage.getItem(branchStorageKey(DB_KEYS.SALES_HISTORY, branch));
            return raw ? JSON.parse(raw) : [];
        },

        loadSalesImportHistoryAsync: async function(requestedBranch) {
            const activeBranch = resolveAuthorizedBranch(requestedBranch, 'Muat Riwayat Impor Cloud');
            const sb = this.getSupabase();

            if (sb && this.isManager()) {
                try {
                    const { data, error } = await sb
                        .from('sales_imports')
                        .select('*')
                        .eq('branch', activeBranch)
                        .order('tanggal', { ascending: false });

                    if (!error && data) {
                        const filtered = data.filter(row => normalizeBranchSlug(row.branch) === normalizeBranchSlug(activeBranch));
                        localStorage.setItem(branchStorageKey(DB_KEYS.SALES_HISTORY, activeBranch), JSON.stringify(filtered));
                        return filtered;
                    }
                } catch (err) {
                    console.warn('GindacoDB: Supabase load sales_imports error:', err);
                }
            }

            return this.getSalesImportHistory();
        },

        syncInventoryToSPKCache: function(allBahan) {
            const user = getVerifiedCurrentUser();
            if (!user) return;
            const spkKey = branchStorageKey(DB_KEYS.SPK_MATERIALS, user.outlet);
            const rawSpk = localStorage.getItem(spkKey);
            if (!rawSpk) return;
            try {
                const spkState = JSON.parse(rawSpk);
                if (!spkState || !Array.isArray(spkState.materials)) return;
                const stockByKode = {};
                allBahan.forEach(b => {
                    stockByKode[String(b.kode_bahan).trim()] = parseFloat(b.stok_aktual || 0);
                });
                let orderItems = 0;
                let totalQtyOrder = 0;
                spkState.materials.forEach(m => {
                    const kb = String(m.kode_bahan).trim();
                    if (stockByKode[kb] !== undefined) {
                        const prevSaran = m.saran_order;
                        m.stok_fisik = stockByKode[kb];
                        const target = parseFloat(m.target_stok || 0);
                        const newSaran = target > m.stok_fisik ? parseFloat((target - m.stok_fisik).toFixed(2)) : 0.0;
                        if (m.order_final === undefined || m.order_final === prevSaran) {
                            m.order_final = newSaran;
                        }
                        m.saran_order = newSaran;
                        m.is_order = newSaran > 0;
                    }
                    if (m.is_order) orderItems++;
                    totalQtyOrder += parseFloat(m.saran_order || 0);
                });
                if (spkState.stats) {
                    spkState.stats.total_order_items = orderItems;
                    spkState.stats.total_qty_order = parseFloat(totalQtyOrder.toFixed(2));
                }
                localStorage.setItem(spkKey, JSON.stringify(spkState));
            } catch (e) {
                console.warn('Sync inventory to SPK cache warning:', e);
            }
        },

        saveSalesImportBatch: async function(batch) {
            const manager = assertManagerRole('Simpan Batch Impor Penjualan');
            this.init();
            const branch = normalizeBranchName(manager.outlet);
            const history = this.getSalesImportHistory();

            const batchId = 'IMP_' + Date.now().toString(36).toUpperCase();
            const deductions = Array.isArray(batch.deductions) ? batch.deductions : [];
            const periodeLabel = (batch.periode || '').trim() || (batch.filename || 'Impor POS');

            const newBatch = {
                id: batchId,
                branch: branch,
                filename: batch.filename || 'unknown.csv',
                periode: periodeLabel,
                tanggal: new Date().toISOString(),
                status: 'Selesai',
                total_bahan_terdampak: deductions.length,
                total_qty_terpakai: parseFloat(deductions.reduce((s, d) => s + (parseFloat(d.jumlah_terpakai) || 0), 0).toFixed(4)),
                deductions: deductions,
                created_by: manager.nama || 'Manager'
            };

            history.unshift(newBatch);
            localStorage.setItem(branchStorageKey(DB_KEYS.SALES_HISTORY, branch), JSON.stringify(history));

            if (deductions.length > 0) {
                const historisList = this.getHistoris();
                let maxHistId = historisList.reduce((max, h) => Math.max(max, parseInt(h.id, 10) || 0), 0);
                deductions.forEach(d => {
                    maxHistId++;
                    historisList.push({
                        id: maxHistId,
                        batch_id: batchId,
                        branch: branch,
                        id_bahan: d.id,
                        kode_bahan: d.kode_bahan,
                        nama_bahan: d.nama_bahan,
                        satuan: d.satuan,
                        periode: periodeLabel,
                        pemakaian_aktual: parseFloat(d.jumlah_terpakai) || 0
                    });
                });
                localStorage.setItem(branchStorageKey(DB_KEYS.HISTORIS, branch), JSON.stringify(historisList));
            }

            if (batch.menu_sales && ((Array.isArray(batch.menu_sales) && batch.menu_sales.length > 0) || Object.keys(batch.menu_sales).length > 0)) {
                this.saveMonthlyDataset(
                    periodeLabel,
                    newBatch.filename,
                    batch.menu_sales,
                    batch.raw_row_count || 0
                );
            }

            let cloudSynced = false;
            let cloudError = null;
            const sb = this.getSupabase();
            const insertRow = {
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
            };
            if (sb) {
                try {
                    const { error } = await sb.from('sales_imports').insert([insertRow]);
                    if (error) {
                        cloudError = error.message || 'Gagal sinkronisasi ke Supabase sales_imports';
                        enqueuePendingSync(branch, 'insert', 'sales_imports', { data: [insertRow] });
                    } else {
                        cloudSynced = true;
                    }
                } catch (err) {
                    cloudError = err.message || String(err);
                    enqueuePendingSync(branch, 'insert', 'sales_imports', { data: [insertRow] });
                }
            } else {
                enqueuePendingSync(branch, 'insert', 'sales_imports', { data: [insertRow] });
            }

            return { ...newBatch, cloudSynced, cloudError };
        },

        rollbackSalesImportBatch: async function(batchId) {
            const manager = assertManagerRole('Rollback Impor Penjualan');
            this.init();
            const branch = normalizeBranchName(manager.outlet);
            const history = this.getSalesImportHistory();
            const idx = history.findIndex(b => b.id === batchId);
            if (idx === -1) return false;

            const batch = history[idx];
            if (batch.branch && normalizeBranchSlug(batch.branch) !== normalizeBranchSlug(branch)) {
                throw new Error('Akses Ditolak (403): Tidak dapat me-rollback batch milik cabang lain.');
            }

            const allBahan = this.getBahanBaku();
            const sb = this.getSupabase();
            const updatePromises = [];

            for (const d of (batch.deductions || [])) {
                const bahan = allBahan.find(b => String(b.kode_bahan).trim() === String(d.kode_bahan).trim() || b.id === d.id);
                if (bahan) {
                    const restored = parseFloat((parseFloat(bahan.stok_aktual || 0) + parseFloat(d.jumlah_terpakai || 0)).toFixed(4));
                    bahan.stok_aktual = restored;

                    if (sb) {
                        updatePromises.push(
                            sb.from('materials')
                                .update({ stok_aktual: restored, updated_at: new Date().toISOString() })
                                .eq('branch', branch)
                                .eq('kode_bahan', bahan.kode_bahan)
                        );
                    }
                }
            }

            writeBranchBahanCacheInternal(branch, allBahan);
            this.syncInventoryToSPKCache(allBahan);

            const historisList = this.getHistoris();
            const filteredHistoris = historisList.filter(h => h.batch_id !== batchId);
            if (filteredHistoris.length !== historisList.length) {
                localStorage.setItem(branchStorageKey(DB_KEYS.HISTORIS, branch), JSON.stringify(filteredHistoris));
            }

            history.splice(idx, 1);
            localStorage.setItem(branchStorageKey(DB_KEYS.SALES_HISTORY, branch), JSON.stringify(history));

            if (sb) {
                try {
                    await Promise.all(updatePromises);
                    await sb.from('sales_imports').delete().eq('id', batchId).eq('branch', branch);
                } catch (err) {
                    console.warn('Supabase rollback sales_imports error:', err);
                    enqueuePendingSync(branch, 'delete_by_id_branch', 'sales_imports', { id: batchId });
                }
            }

            return true;
        },

        executeStockDeduction: async function(deductions) {
            const manager = assertManagerRole('Eksekusi Pemotongan Stok Penjualan');
            this.init();
            if (!Array.isArray(deductions) || deductions.length === 0) {
                throw new Error('Daftar pemotongan bahan baku kosong.');
            }

            const branch = normalizeBranchName(manager.outlet);
            const allBahan = this.getBahanBaku();
            const sb = this.getSupabase();
            const updatePromises = [];
            let updatedCount = 0;

            deductions.forEach(d => {
                const bahan = allBahan.find(b => String(b.kode_bahan).trim() === String(d.kode_bahan).trim() || b.id === d.id);
                if (bahan) {
                    const sisa = parseFloat((parseFloat(bahan.stok_aktual || 0) - parseFloat(d.jumlah_terpakai || 0)).toFixed(4));
                    bahan.stok_aktual = sisa;
                    updatedCount++;

                    if (sb) {
                        updatePromises.push(
                            sb.from('materials')
                                .update({ stok_aktual: sisa, updated_at: new Date().toISOString() })
                                .eq('branch', branch)
                                .eq('kode_bahan', bahan.kode_bahan)
                        );
                    }
                }
            });

            writeBranchBahanCacheInternal(branch, allBahan);
            this.syncInventoryToSPKCache(allBahan);

            let cloudSynced = false;
            let cloudError = null;
            if (sb && updatePromises.length > 0) {
                try {
                    const results = await Promise.all(updatePromises);
                    const firstErr = results.find(r => r && r.error);
                    if (firstErr && firstErr.error) {
                        cloudError = firstErr.error.message || 'Sebagian stok gagal disinkronkan ke Cloud.';
                        deductions.forEach(d => {
                            const b = allBahan.find(x => String(x.kode_bahan).trim() === String(d.kode_bahan).trim());
                            if (b) {
                                enqueuePendingSync(branch, 'update_material_kode', 'materials', {
                                    kode_bahan: b.kode_bahan,
                                    data: { stok_aktual: b.stok_aktual, updated_at: new Date().toISOString() }
                                });
                            }
                        });
                    } else {
                        cloudSynced = true;
                    }
                } catch (err) {
                    cloudError = err.message || String(err);
                    deductions.forEach(d => {
                        const b = allBahan.find(x => String(x.kode_bahan).trim() === String(d.kode_bahan).trim());
                        if (b) {
                            enqueuePendingSync(branch, 'update_material_kode', 'materials', {
                                kode_bahan: b.kode_bahan,
                                data: { stok_aktual: b.stok_aktual, updated_at: new Date().toISOString() }
                            });
                        }
                    });
                }
            }

            return { updatedCount, cloudSynced, cloudError };
        },

        // =====================================================================
        // FORECAST & SPK STATE (Strict Alpha Validation + Branch Isolation + RBAC)
        // =====================================================================

        processWeeklySPK: function(menuW1, menuW2, alpha = 0.3, bufferUnit = 'days', bufferValue = 1.0) {
            const user = requireAuthenticatedUser('Kalkulasi Weekly Forecasting & SPK');

            // BUG-03: Tolak Alpha kosong, NaN, Infinity, nonnumerik, atau di luar [0.1, 0.9]
            const alphaValidation = this.parseAndValidateAlpha(alpha);
            if (!alphaValidation.valid) {
                throw new Error(alphaValidation.message);
            }
            const validAlpha = alphaValidation.value;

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

                // Rumus Single Exponential Smoothing (TIDAK DIUBAH)
                const rawForecast = (validAlpha * aktualSekarang) + ((1.0 - validAlpha) * ramalanLalu);
                const forecastSistem = parseFloat(rawForecast.toFixed(2));
                const finalForecast = forecastSistem;
                const stokAkhir = parseFloat(b.stok_aktual || 0);

                // Rumus Dynamic Safety Stock (TIDAK DIUBAH)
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
                branch: normalizeBranchName(user.outlet),
                materials: spkMaterials,
                alpha: validAlpha,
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

            // BUG-01: Hanya Store Manager yang memutasi state resmi SPK di database;
            // Staff dapat menjalankan simulasi Weekly Forecasting secara read-only.
            if (user.level === 'manager') {
                this.saveSPKState(state);
            }
            return state;
        },

        getSPKState: function() {
            this.init();
            const branch = resolveAuthorizedBranch(undefined, 'Baca State Rekomendasi SPK');
            const raw = localStorage.getItem(branchStorageKey(DB_KEYS.SPK_MATERIALS, branch));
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
                return {
                    branch: branch,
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
            }
            return JSON.parse(raw);
        },

        loadSPKStateAsync: async function(requestedBranch) {
            const activeBranch = resolveAuthorizedBranch(requestedBranch, 'Muat State SPK Cloud');
            const sb = this.getSupabase();

            if (sb) {
                try {
                    const { data, error } = await sb
                        .from('weekly_forecasts')
                        .select('*')
                        .eq('branch', activeBranch)
                        .maybeSingle();

                    if (!error && data && data.materials && normalizeBranchSlug(data.branch) === normalizeBranchSlug(activeBranch)) {
                        const alphaCheck = this.parseAndValidateAlpha(data.alpha);
                        const safeAlpha = alphaCheck.valid ? alphaCheck.value : 0.3;
                        const state = {
                            branch: activeBranch,
                            materials: data.materials,
                            alpha: safeAlpha,
                            buffer_unit: data.buffer_unit || 'days',
                            buffer_value: parseFloat(data.buffer_value || 1.0),
                            stats: data.stats || {},
                            w1_dataset_id: data.w1_dataset_id,
                            w2_dataset_id: data.w2_dataset_id,
                            updated_at: data.updated_at
                        };
                        localStorage.setItem(branchStorageKey(DB_KEYS.SPK_MATERIALS, activeBranch), JSON.stringify(state));
                        return state;
                    }
                } catch (err) {
                    console.warn('GindacoDB: Supabase load SPK state error:', err);
                }
            }

            return this.getSPKState();
        },

        saveSPKState: function(state) {
            const manager = assertManagerRole('Simpan State Rekomendasi SPK');
            if (!state || typeof state !== 'object') {
                throw new Error('Data state SPK tidak valid.');
            }

            const branch = normalizeBranchName(manager.outlet);
            const existing = this.getSPKState();

            // BUG-03: Jangan pernah menyimpan nilai Alpha yang tidak valid ke LocalStorage maupun database!
            let validAlpha = existing && this.isValidAlpha(existing.alpha) ? existing.alpha : 0.3;
            if (state.alpha !== undefined) {
                const alphaValidation = this.parseAndValidateAlpha(state.alpha);
                if (!alphaValidation.valid) {
                    throw new Error(alphaValidation.message);
                }
                validAlpha = alphaValidation.value;
            }

            const normalizedState = {
                ...existing,
                ...state,
                branch: branch,
                alpha: validAlpha,
                updated_at: state.updated_at || new Date().toISOString()
            };

            localStorage.setItem(branchStorageKey(DB_KEYS.SPK_MATERIALS, branch), JSON.stringify(normalizedState));

            const sb = this.getSupabase();
            const upsertRow = {
                branch: branch,
                alpha: normalizedState.alpha,
                buffer_unit: normalizedState.buffer_unit,
                buffer_value: normalizedState.buffer_value,
                materials: normalizedState.materials,
                stats: normalizedState.stats || {},
                w1_dataset_id: normalizedState.w1_dataset_id || null,
                w2_dataset_id: normalizedState.w2_dataset_id || null,
                updated_at: normalizedState.updated_at
            };
            if (sb) {
                sb.from('weekly_forecasts').upsert(upsertRow, { onConflict: 'branch' }).then(({ error }) => {
                    if (error) {
                        console.warn('Supabase upsert weekly_forecast error:', error);
                        enqueuePendingSync(branch, 'upsert', 'weekly_forecasts', {
                            data: upsertRow,
                            options: { onConflict: 'branch' }
                        });
                    }
                }).catch(() => {
                    enqueuePendingSync(branch, 'upsert', 'weekly_forecasts', {
                        data: upsertRow,
                        options: { onConflict: 'branch' }
                    });
                });
            } else {
                enqueuePendingSync(branch, 'upsert', 'weekly_forecasts', {
                    data: upsertRow,
                    options: { onConflict: 'branch' }
                });
            }
            return normalizedState;
        }
    };

    async function provisionBranchMaterialsInternal(branch, sb, canWriteDirect) {
        const seed = window.GINDACO_SEED || {};
        const masterList = (seed.bahan_baku || []).map(b => ({ ...b, branch: branch }));
        if (!sb || !masterList.length) return masterList;

        // Coba RPC server-side terlebih dahulu (berjalan aman baik untuk Staff maupun Manager pada cabang baru)
        try {
            await sb.rpc('rpc_provision_branch_materials');
            const { data, error } = await sb
                .from('materials')
                .select('*')
                .eq('branch', branch)
                .order('id', { ascending: true });
            if (!error && data && data.length > 0) {
                return data;
            }
        } catch (_) {}

        if (!canWriteDirect) {
            return masterList;
        }

        const rowsToInsert = masterList.map(b => ({
            branch: branch,
            kode_bahan: b.kode_bahan,
            nama_bahan: b.nama_bahan,
            satuan: b.satuan,
            stok_aktual: parseFloat(b.stok_aktual || 0),
            safety_stock: parseFloat(b.safety_stock || 0)
        }));

        try {
            const { data, error } = await sb.from('materials').insert(rowsToInsert).select();
            if (!error && data && data.length > 0) {
                return data;
            }
        } catch (err) {
            console.warn('Provision materials fallback error:', err);
        }

        return masterList;
    }

    // Auto initialize on script load
    GindacoDB.init();

    // Freeze GindacoDB agar fungsi RBAC & isolasi cabang tidak dapat di-override dari browser console
    Object.freeze(GindacoDB);
    try {
        Object.defineProperty(window, 'GindacoDB', {
            value: GindacoDB,
            writable: false,
            configurable: false
        });
    } catch (_) {
        window.GindacoDB = GindacoDB;
    }

})(window);
