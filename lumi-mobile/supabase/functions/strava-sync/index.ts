// Supabase Edge Function: strava-sync
// Handles Garmin -> Strava -> Lumi OAuth token exchange, refresh & activity sync.
// Required Supabase Edge Function Secrets (set in Dashboard -> Edge Functions -> Secrets):
//   STRAVA_CLIENT_ID
//   STRAVA_CLIENT_SECRET
// Optional:
//   STRAVA_REDIRECT_URI (defaults to https://www.strava.com/oauth/mobile/authorized or custom)

import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonRes(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function mapSport(type: string): 'run' | 'swim' | 'cycle' | 'gym' | 'other' {
  const t = (type || '').toLowerCase();
  if (t.includes('run')) return 'run';
  if (t.includes('swim')) return 'swim';
  if (t.includes('ride') || t.includes('cycl') || t.includes('bike')) return 'cycle';
  if (t.includes('weight') || t.includes('workout') || t.includes('crossfit') || t.includes('hiit')) {
    return 'gym';
  }
  return 'other';
}

function formatPace(sport: string, movingSec: number, distanceM: number): string | undefined {
  if (!movingSec || !distanceM || distanceM <= 0) return undefined;
  if (sport === 'run') {
    const secPerKm = movingSec / (distanceM / 1000);
    const m = Math.floor(secPerKm / 60);
    const s = Math.round(secPerKm % 60);
    return `${m}:${String(s).padStart(2, '0')} /km`;
  }
  if (sport === 'swim') {
    const secPer100 = movingSec / (distanceM / 100);
    const m = Math.floor(secPer100 / 60);
    const s = Math.round(secPer100 % 60);
    return `${m}:${String(s).padStart(2, '0')} /100m`;
  }
  if (sport === 'cycle') {
    const kmh = distanceM / 1000 / (movingSec / 3600);
    return `${kmh.toFixed(1)} km/h`;
  }
  return undefined;
}

function estimateCalories(sport: string, movingSec: number, avgHr?: number): number {
  const mins = movingSec / 60;
  const baseRate =
    sport === 'run' ? 10.5 : sport === 'swim' ? 9.5 : sport === 'cycle' ? 8.5 : 6.5;
  const hrFactor = avgHr && avgHr > 90 ? Math.min(1.4, Math.max(0.75, avgHr / 145)) : 1;
  return Math.max(10, Math.round(mins * baseRate * hrFactor));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const clientId = Deno.env.get('STRAVA_CLIENT_ID') ?? '';
    const clientSecret = Deno.env.get('STRAVA_CLIENT_SECRET') ?? '';

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonRes({ error: 'Thiếu Authorization token.' }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return jsonRes({ error: 'Chưa đăng nhập hoặc phiên hết hạn.' }, 401);
    }
    const userId = userData.user.id;
    const admin = createClient(supabaseUrl, serviceKey);

    const payload = (await req.json().catch(() => ({}))) as {
      action?: string;
      code?: string;
      redirectUri?: string;
      daysBack?: number;
    };
    const action = payload.action ?? 'status';

    if (action === 'status') {
      const configured = Boolean(clientId && clientSecret);
      const { data: conn } = await admin
        .from('strava_connections')
        .select('athlete_id, athlete_name, updated_at')
        .eq('user_id', userId)
        .maybeSingle();

      return jsonRes({
        configured,
        connected: Boolean(conn),
        athleteName: conn?.athlete_name ?? null,
        athleteId: conn?.athlete_id ?? null,
        updatedAt: conn?.updated_at ?? null,
      });
    }

    if (!clientId || !clientSecret) {
      return jsonRes(
        {
          error: 'STRAVA_NOT_CONFIGURED',
          message:
            'Chưa cấu hình STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET trong Supabase Edge Functions → Secrets.',
        },
        400
      );
    }

    if (action === 'auth_url') {
      const redirectUri = payload.redirectUri || 'https://lumi-journal.app/strava-callback';
      const url =
        `https://www.strava.com/oauth/authorize?client_id=${encodeURIComponent(clientId)}` +
        `&response_type=code` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&approval_prompt=force` +
        `&scope=activity:read_all`;
      return jsonRes({ url, redirectUri });
    }

    if (action === 'exchange') {
      const code = (payload.code ?? '').trim();
      if (!code) return jsonRes({ error: 'Thiếu mã xác thực (code) từ Strava.' }, 400);

      const tokenRes = await fetch('https://www.strava.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          grant_type: 'authorization_code',
        }),
      });

      const tokenJson = (await tokenRes.json()) as Record<string, unknown>;
      if (!tokenRes.ok || !tokenJson.access_token) {
        return jsonRes(
          { error: 'Không đổi được token Strava.', detail: tokenJson },
          400
        );
      }

      const athlete = (tokenJson.athlete ?? {}) as Record<string, unknown>;
      const athleteName = [athlete.firstname, athlete.lastname]
        .filter(Boolean)
        .join(' ')
        .trim();

      await admin.from('strava_connections').upsert({
        user_id: userId,
        athlete_id: athlete.id ? Number(athlete.id) : null,
        athlete_name: athleteName || 'Strava Athlete',
        access_token: String(tokenJson.access_token),
        refresh_token: String(tokenJson.refresh_token),
        expires_at: Number(tokenJson.expires_at ?? 0),
        updated_at: new Date().toISOString(),
      });

      return jsonRes({
        connected: true,
        athleteName: athleteName || 'Strava Athlete',
      });
    }

    if (action === 'disconnect') {
      await admin.from('strava_connections').delete().eq('user_id', userId);
      return jsonRes({ connected: false });
    }

    if (action === 'sync') {
      const { data: conn } = await admin
        .from('strava_connections')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (!conn) {
        return jsonRes({ error: 'Chưa kết nối tài khoản Strava.' }, 400);
      }

      let accessToken = String(conn.access_token);
      const nowSec = Math.floor(Date.now() / 1000);

      if (Number(conn.expires_at) <= nowSec + 120) {
        const refreshRes = await fetch('https://www.strava.com/oauth/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: conn.refresh_token,
            grant_type: 'refresh_token',
          }),
        });
        const refreshJson = (await refreshRes.json()) as Record<string, unknown>;
        if (!refreshRes.ok || !refreshJson.access_token) {
          return jsonRes({ error: 'Không làm mới được token Strava. Hãy kết nối lại.' }, 401);
        }
        accessToken = String(refreshJson.access_token);
        await admin
          .from('strava_connections')
          .update({
            access_token: accessToken,
            refresh_token: String(refreshJson.refresh_token ?? conn.refresh_token),
            expires_at: Number(refreshJson.expires_at ?? nowSec + 3600),
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', userId);
      }

      const daysBack = Math.min(60, Math.max(1, Number(payload.daysBack) || 14));
      const afterEpoch = nowSec - daysBack * 86400;

      const actRes = await fetch(
        `https://www.strava.com/api/v3/athlete/activities?after=${afterEpoch}&per_page=40`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!actRes.ok) {
        return jsonRes({ error: `Strava API lỗi (HTTP ${actRes.status}).` }, 502);
      }
      const activities = (await actRes.json()) as Array<Record<string, unknown>>;

      const rows = [];
      for (const act of activities) {
        const sport = mapSport(String(act.sport_type ?? act.type ?? ''));
        const movingSec = Number(act.moving_time ?? act.elapsed_time ?? 0);
        const distanceM = Number(act.distance ?? 0);
        const avgHr = act.average_heartrate ? Math.round(Number(act.average_heartrate)) : undefined;
        const maxHr = act.max_heartrate ? Math.round(Number(act.max_heartrate)) : undefined;
        const caloriesBurned =
          act.calories && Number(act.calories) > 0
            ? Math.round(Number(act.calories))
            : estimateCalories(sport, movingSec, avgHr);

        const localDateRaw = String(act.start_date_local ?? act.start_date ?? '');
        const dateKey = localDateRaw.slice(0, 10) || new Date().toISOString().slice(0, 10);
        const stravaId = String(act.id);

        rows.push({
          id: `strava-${stravaId}`,
          user_id: userId,
          type: 'workout',
          date: dateKey,
          created_at: String(act.start_date ?? new Date().toISOString()),
          title: String(act.name ?? 'Buổi tập Strava'),
          note: act.description ? String(act.description) : 'Đồng bộ tự động từ Strava (Garmin)',
          accent_emoji: sport === 'run' ? '🏃' : sport === 'swim' ? '🏊' : sport === 'cycle' ? '🚴' : '💪',
          accent_bg1: '#EBF3FF',
          accent_bg2: '#D9E8FF',
          calories: caloriesBurned,
          workout: {
            sport,
            durationMin: Math.max(1, Math.round(movingSec / 60)),
            distanceKm: distanceM > 0 ? Number((distanceM / 1000).toFixed(2)) : undefined,
            pace: formatPace(sport, movingSec, distanceM),
            avgHr,
            maxHr,
            caloriesBurned,
            stravaActivityId: stravaId,
            source: 'strava',
          },
          is_favorite: false,
        });
      }

      if (rows.length > 0) {
        const { error: upsertErr } = await admin
          .from('log_entries')
          .upsert(rows, { onConflict: 'id' });
        if (upsertErr) {
          return jsonRes({ error: upsertErr.message }, 500);
        }
      }

      return jsonRes({
        syncedCount: rows.length,
        entries: rows,
      });
    }

    return jsonRes({ error: 'Action không hợp lệ.' }, 400);
  } catch (err) {
    return jsonRes(
      { error: err instanceof Error ? err.message : 'Lỗi máy chủ không xác định.' },
      500
    );
  }
});
