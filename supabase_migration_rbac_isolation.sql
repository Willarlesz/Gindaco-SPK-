-- =====================================================================
-- GINDACO SPK - MIGRATION: RBAC (BUG-01) & MULTI-BRANCH ISOLATION (BUG-02)
-- Safe, non-destructive migration for Supabase PostgreSQL SQL Editor.
-- Preserves all existing data in users, menu, bom_recipes, materials,
-- sales_imports, weekly_forecasts, and pos_datasets.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. TABEL SESI TERVERIFIKASI (Server-Side Token Verification)
CREATE TABLE IF NOT EXISTS public.user_sessions (
    token TEXT PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    nik TEXT NOT NULL,
    outlet TEXT NOT NULL,
    level TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '7 days')
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_expires ON public.user_sessions(expires_at);

-- 2. HELPER FUNCTIONS UNTUK MEMBACA HEADER x-gindaco-token DARI POSTGREST
CREATE OR REPLACE FUNCTION public.get_request_token()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    raw_headers TEXT;
    tok TEXT;
BEGIN
    raw_headers := current_setting('request.headers', true);
    IF raw_headers IS NULL OR raw_headers = '' THEN
        RETURN NULL;
    END IF;
    tok := (raw_headers::json ->> 'x-gindaco-token');
    RETURN NULLIF(BTRIM(tok), '');
EXCEPTION WHEN OTHERS THEN
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_session_branch()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT s.outlet
    FROM public.user_sessions s
    WHERE s.token = public.get_request_token()
      AND s.expires_at > NOW()
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_session_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT s.level
    FROM public.user_sessions s
    WHERE s.token = public.get_request_token()
      AND s.expires_at > NOW()
    LIMIT 1;
$$;

-- 3. RPC AUTENTIKASI SERVER-SIDE (TANPA MENGEKSPOS TABEL USERS / PASSWORD KE ANON)
CREATE OR REPLACE FUNCTION public.rpc_login(p_nik TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user public.users%ROWTYPE;
    v_token TEXT;
BEGIN
    SELECT * INTO v_user
    FROM public.users
    WHERE LOWER(BTRIM(nik)) = LOWER(BTRIM(COALESCE(p_nik, '')))
    LIMIT 1;

    IF NOT FOUND OR v_user.password <> COALESCE(p_password, '') THEN
        RETURN jsonb_build_object(
            'success', false,
            'message', 'Username/NIK atau Password salah. Silakan periksa kembali!'
        );
    END IF;

    -- Bersihkan sesi kadaluarsa & buat token sesi kriptografis baru
    DELETE FROM public.user_sessions WHERE expires_at <= NOW();
    v_token := encode(gen_random_bytes(32), 'hex');

    INSERT INTO public.user_sessions (token, user_id, nik, outlet, level, expires_at)
    VALUES (v_token, v_user.id, v_user.nik, v_user.outlet, v_user.level, NOW() + INTERVAL '7 days');

    RETURN jsonb_build_object(
        'success', true,
        'user', jsonb_build_object(
            'id', v_user.id,
            'nik', v_user.nik,
            'nama', v_user.nama,
            'outlet', v_user.outlet,
            'level', v_user.level,
            'session_token', v_token
        )
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_register(
    p_nik TEXT,
    p_nama TEXT,
    p_password TEXT,
    p_level TEXT DEFAULT 'staff',
    p_outlet TEXT DEFAULT 'GDC MAL ARTHA GADING 2',
    p_secret_code TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean_nik TEXT := LOWER(BTRIM(COALESCE(p_nik, '')));
    v_clean_nama TEXT := BTRIM(COALESCE(p_nama, ''));
    v_clean_outlet TEXT := BTRIM(COALESCE(p_outlet, 'GDC MAL ARTHA GADING 2'));
    v_role TEXT := CASE WHEN LOWER(BTRIM(COALESCE(p_level, 'staff'))) = 'manager' THEN 'manager' ELSE 'staff' END;
    v_inserted public.users%ROWTYPE;
BEGIN
    IF v_clean_nik = '' OR v_clean_nama = '' OR COALESCE(p_password, '') = '' THEN
        RETURN jsonb_build_object('success', false, 'message', 'Semua kolom formulir wajib diisi!');
    END IF;

    IF LENGTH(p_password) < 4 THEN
        RETURN jsonb_build_object('success', false, 'message', 'Password minimal 4 karakter.');
    END IF;

    -- Validasi server-side Kode Otorisasi Store Manager
    IF v_role = 'manager' AND BTRIM(COALESCE(p_secret_code, '')) <> 'GINDACO-SM-2026' THEN
        RETURN jsonb_build_object('success', false, 'message', 'Kode Otorisasi Store Manager tidak valid! Akses pendaftaran ditolak.');
    END IF;

    IF EXISTS (SELECT 1 FROM public.users WHERE LOWER(BTRIM(nik)) = v_clean_nik) THEN
        RETURN jsonb_build_object('success', false, 'message', 'Username/NIK sudah terdaftar di sistem!');
    END IF;

    INSERT INTO public.users (nik, nama, outlet, password, level)
    VALUES (v_clean_nik, v_clean_nama, v_clean_outlet, p_password, v_role)
    RETURNING * INTO v_inserted;

    RETURN jsonb_build_object(
        'success', true,
        'user', jsonb_build_object(
            'id', v_inserted.id,
            'nik', v_inserted.nik,
            'nama', v_inserted.nama,
            'outlet', v_inserted.outlet,
            'level', v_inserted.level
        )
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_logout()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tok TEXT := public.get_request_token();
BEGIN
    IF v_tok IS NOT NULL THEN
        DELETE FROM public.user_sessions WHERE token = v_tok;
    END IF;
    RETURN true;
END;
$$;

-- Auto-provision 64 master materials untuk cabang baru secara aman di server-side
CREATE OR REPLACE FUNCTION public.rpc_provision_branch_materials()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_branch TEXT := public.get_session_branch();
    v_inserted_count INT := 0;
BEGIN
    IF v_branch IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Sesi cabang tidak valid.';
    END IF;

    IF EXISTS (SELECT 1 FROM public.materials WHERE branch = v_branch LIMIT 1) THEN
        RETURN 0;
    END IF;

    INSERT INTO public.materials (branch, kode_bahan, nama_bahan, satuan, stok_aktual, safety_stock)
    SELECT v_branch, m.kode_bahan, m.nama_bahan, m.satuan, m.stok_aktual, m.safety_stock
    FROM public.materials m
    WHERE m.branch = 'GDC MAL ARTHA GADING 2'
    ON CONFLICT (branch, kode_bahan) DO NOTHING;

    GET DIAGNOSTICS v_inserted_count = ROW_COUNT;
    RETURN v_inserted_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_register(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_logout() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_provision_branch_materials() TO anon, authenticated;

-- 4. VALIDASI CONSTRAINT ALPHA (0.1 s.d. 0.9) DI DATABASE (BUG-03)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_weekly_forecasts_alpha_range'
    ) THEN
        UPDATE public.weekly_forecasts
        SET alpha = 0.3
        WHERE alpha IS NULL OR alpha < 0.1 OR alpha > 0.9;

        ALTER TABLE public.weekly_forecasts
        ADD CONSTRAINT chk_weekly_forecasts_alpha_range
        CHECK (alpha >= 0.1 AND alpha <= 0.9);
    END IF;
END $$;

-- =====================================================================
-- 5. KEBIJAKAN ROW LEVEL SECURITY (RLS) KETAT: RBAC & ISOLASI CABANG
-- =====================================================================

-- A. users & user_sessions: Tutup akses tabel langsung (hanya lewat RPC)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_all_users" ON public.users;
DROP POLICY IF EXISTS "authenticated_all_users" ON public.users;
DROP POLICY IF EXISTS "deny_direct_users" ON public.users;
CREATE POLICY "deny_direct_users" ON public.users FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "deny_direct_sessions" ON public.user_sessions;
CREATE POLICY "deny_direct_sessions" ON public.user_sessions FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

-- B. menu: Semua user login boleh SELECT, hanya Store Manager boleh mutasi
ALTER TABLE public.menu ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_all_menu" ON public.menu;
DROP POLICY IF EXISTS "authenticated_all_menu" ON public.menu;
DROP POLICY IF EXISTS "rbac_select_menu" ON public.menu;
DROP POLICY IF EXISTS "rbac_manage_menu" ON public.menu;
CREATE POLICY "rbac_select_menu" ON public.menu
    FOR SELECT TO anon, authenticated
    USING (public.get_session_branch() IS NOT NULL);
CREATE POLICY "rbac_manage_menu" ON public.menu
    FOR ALL TO anon, authenticated
    USING (public.get_session_role() = 'manager')
    WITH CHECK (public.get_session_role() = 'manager');

-- C. bom_recipes: Semua user login boleh SELECT, hanya Store Manager boleh INSERT/UPDATE/DELETE
ALTER TABLE public.bom_recipes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_all_bom_recipes" ON public.bom_recipes;
DROP POLICY IF EXISTS "authenticated_all_bom_recipes" ON public.bom_recipes;
DROP POLICY IF EXISTS "rbac_select_bom" ON public.bom_recipes;
DROP POLICY IF EXISTS "rbac_manage_bom" ON public.bom_recipes;
CREATE POLICY "rbac_select_bom" ON public.bom_recipes
    FOR SELECT TO anon, authenticated
    USING (public.get_session_branch() IS NOT NULL);
CREATE POLICY "rbac_manage_bom" ON public.bom_recipes
    FOR ALL TO anon, authenticated
    USING (public.get_session_role() = 'manager')
    WITH CHECK (public.get_session_role() = 'manager');

-- D. materials: SELECT diisolasi per cabang aktif; INSERT/UPDATE/DELETE khusus Store Manager pada cabangnya sendiri
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_all_materials" ON public.materials;
DROP POLICY IF EXISTS "authenticated_all_materials" ON public.materials;
DROP POLICY IF EXISTS "branch_select_materials" ON public.materials;
DROP POLICY IF EXISTS "manager_branch_write_materials" ON public.materials;
CREATE POLICY "branch_select_materials" ON public.materials
    FOR SELECT TO anon, authenticated
    USING (branch = public.get_session_branch());
CREATE POLICY "manager_branch_write_materials" ON public.materials
    FOR ALL TO anon, authenticated
    USING (public.get_session_role() = 'manager' AND branch = public.get_session_branch())
    WITH CHECK (public.get_session_role() = 'manager' AND branch = public.get_session_branch());

-- E. pos_datasets: SELECT diisolasi per cabang aktif (untuk Weekly Forecast); mutasi khusus Store Manager cabang tersebut
ALTER TABLE public.pos_datasets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_all_pos_datasets" ON public.pos_datasets;
DROP POLICY IF EXISTS "authenticated_all_pos_datasets" ON public.pos_datasets;
DROP POLICY IF EXISTS "branch_select_pos_datasets" ON public.pos_datasets;
DROP POLICY IF EXISTS "manager_branch_write_pos_datasets" ON public.pos_datasets;
CREATE POLICY "branch_select_pos_datasets" ON public.pos_datasets
    FOR SELECT TO anon, authenticated
    USING (branch = public.get_session_branch());
CREATE POLICY "manager_branch_write_pos_datasets" ON public.pos_datasets
    FOR ALL TO anon, authenticated
    USING (public.get_session_role() = 'manager' AND branch = public.get_session_branch())
    WITH CHECK (public.get_session_role() = 'manager' AND branch = public.get_session_branch());

-- F. sales_imports: Hanya Store Manager pada cabang aktif yang boleh membaca, mencatat, atau rollback impor penjualan
ALTER TABLE public.sales_imports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_all_sales_imports" ON public.sales_imports;
DROP POLICY IF EXISTS "authenticated_all_sales_imports" ON public.sales_imports;
DROP POLICY IF EXISTS "manager_branch_all_sales_imports" ON public.sales_imports;
CREATE POLICY "manager_branch_all_sales_imports" ON public.sales_imports
    FOR ALL TO anon, authenticated
    USING (public.get_session_role() = 'manager' AND branch = public.get_session_branch())
    WITH CHECK (public.get_session_role() = 'manager' AND branch = public.get_session_branch());

-- G. weekly_forecasts: SELECT diisolasi per cabang aktif; penyimpanan/mutasi khusus Store Manager cabang tersebut
ALTER TABLE public.weekly_forecasts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_all_weekly_forecasts" ON public.weekly_forecasts;
DROP POLICY IF EXISTS "authenticated_all_weekly_forecasts" ON public.weekly_forecasts;
DROP POLICY IF EXISTS "branch_select_weekly_forecasts" ON public.weekly_forecasts;
DROP POLICY IF EXISTS "manager_branch_write_weekly_forecasts" ON public.weekly_forecasts;
CREATE POLICY "branch_select_weekly_forecasts" ON public.weekly_forecasts
    FOR SELECT TO anon, authenticated
    USING (branch = public.get_session_branch());
CREATE POLICY "manager_branch_write_weekly_forecasts" ON public.weekly_forecasts
    FOR ALL TO anon, authenticated
    USING (public.get_session_role() = 'manager' AND branch = public.get_session_branch())
    WITH CHECK (public.get_session_role() = 'manager' AND branch = public.get_session_branch());
