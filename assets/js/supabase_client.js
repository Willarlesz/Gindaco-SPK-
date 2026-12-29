/**
 * assets/js/supabase_client.js
 * Supabase Cloud Database Client for Gindaco SPK
 * Connects to: https://nyxuzuqgxtrwrcssdyyq.supabase.co
 */

(function(window) {
    'use strict';

    const SUPABASE_URL = 'https://nyxuzuqgxtrwrcssdyyq.supabase.co';
    const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im55eHV6dXFneHRyd3Jjc3NkeXlxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMyMDM4MjUsImV4cCI6MjEwODc3OTgyNX0.A4GvIprM0K2uELkwMQ9M_cSzIFsDbG-afoTnFpGi4KM';

    let client = null;

    function initClient() {
        if (client) return client;

        if (window.supabase && typeof window.supabase.createClient === 'function') {
            try {
                client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
                    auth: {
                        persistSession: true,
                        autoRefreshToken: true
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

    // Auto-init on script execution
    initClient();

    window.SupabaseConfig = {
        URL: SUPABASE_URL,
        ANON_KEY: SUPABASE_ANON_KEY,
        getClient: function() {
            return client || initClient();
        }
    };

    // Expose directly as window.supabaseClient
    window.supabaseClient = initClient();

})(window);

