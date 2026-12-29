/**
 * assets/js/supabase_client.js
 * Supabase Cloud Database Client for Gindaco SPK
 * Connects to: https://nyxuzuqgxtrwrcssdyyq.supabase.co
 * Automatically attaches verified x-gindaco-token header for PostgreSQL RLS enforcement.
 */

(function(window) {
    'use strict';

    const SUPABASE_URL = 'https://nyxuzuqgxtrwrcssdyyq.supabase.co';
    const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im55eHV6dXFneHRyd3Jjc3NkeXlxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMyMDM4MjUsImV4cCI6MjEwODc3OTgyNX0.A4GvIprM0K2uELkwMQ9M_cSzIFsDbG-afoTnFpGi4KM';

    let client = null;
    let activeSessionToken = null;

    // Hydrate initial token from stored session if present
    try {
        const rawUser = window.localStorage.getItem('gindaco_current_user');
        if (rawUser && rawUser !== 'null' && rawUser !== 'undefined') {
            const parsed = JSON.parse(rawUser);
            if (parsed && typeof parsed.session_token === 'string' && parsed.session_token.trim()) {
                activeSessionToken = parsed.session_token.trim();
            }
        }
    } catch (_) {}

    function authenticatedFetch(input, init) {
        const opts = Object.assign({}, init || {});
        const headers = new Headers(opts.headers || {});
        if (activeSessionToken) {
            headers.set('x-gindaco-token', activeSessionToken);
        }
        opts.headers = headers;
        return window.fetch(input, opts);
    }

    function initClient() {
        if (client) return client;

        if (window.supabase && typeof window.supabase.createClient === 'function') {
            try {
                client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
                    auth: {
                        persistSession: true,
                        autoRefreshToken: true
                    },
                    global: {
                        fetch: authenticatedFetch
                    }
                });
                console.log('✅ Supabase Client initialized successfully for Gindaco SPK');
            } catch (err) {
                console.error('❌ Failed to create Supabase client:', err);
            }
        } else {
            console.warn('⚠️ Supabase JS SDK (supabase-js) not loaded yet.');
        }

        return client;
    }

    initClient();

    window.SupabaseConfig = Object.freeze({
        URL: SUPABASE_URL,
        ANON_KEY: SUPABASE_ANON_KEY,
        getClient: function() {
            return client || initClient();
        },
        setSessionToken: function(token) {
            activeSessionToken = (typeof token === 'string' && token.trim()) ? token.trim() : null;
        },
        clearSessionToken: function() {
            activeSessionToken = null;
        }
    });

    window.supabaseClient = initClient();

})(window);
