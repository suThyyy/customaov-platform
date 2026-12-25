import { createClient } from 'npm:@supabase/supabase-js@2'
import { errorResponse, handleMatchHistoryRequest } from '../_shared/match_history.ts'
import { handleSyncTickRequest } from '../_shared/match_history_sync_tick.ts'

Deno.serve(async (req: Request) => {
  try {
    const url = Deno.env.get('SUPABASE_URL')
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !serviceKey) {
      return new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'Missing Supabase env' } }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      })
    }

    const client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const action = new URL(req.url).pathname.split('/').filter(Boolean).pop()
    // Cron/pg_net gọi không có JWT người dùng; xác thực bằng x-match-history-job-secret.
    if (action === 'sync-tick') return await handleSyncTickRequest(req, client as any)
    return await handleMatchHistoryRequest(req, client as any)
  } catch (err) {
    return errorResponse(err)
  }
})

