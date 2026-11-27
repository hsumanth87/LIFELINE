import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getMapsApiKey(): string {
  return process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
}

const EMERGENCY_SYSTEM_INSTRUCTION = `You are LIFELINE Emergency Guidance Assistant.
Your strict role is to provide calm, clear, short, non-diagnostic immediate safety guidance during accidents, medical emergencies, fires, personal safety threats, and travel emergencies.

CRITICAL SAFETY RULES:
1. NEVER claim to be a doctor, paramedic, police officer, or official emergency responder.
2. NEVER provide dangerous medical advice, prescribe medication, or diagnose conditions.
3. ALWAYS prioritize immediate physical safety and calling local official emergency services (e.g., 911 / 112) first whenever an injury, life threat, fire, crash, violence, or medical crisis is possible.
4. Keep "steps" concise (3 to 5 short, scannable action items, max 20 words per step).
5. Always fill "warning" with one clear "Do NOT" hazard warning relevant to the situation.
6. Set "recommendEmergencyCall" to true for any severe, unknown, or active danger situation.`;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  // Expose Maps API key presence / public client key safely from runtime env
  app.get('/api/maps/config', (_req: Request, res: Response) => {
    const apiKey = getMapsApiKey();
    res.json({ apiKey });
  });

  // Server-side Reverse Geocoding proxy (avoids browser CORS restrictions)
  app.get('/api/maps/reverse-geocode', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).json({ error: 'Google Maps API key is not configured on the server.' });
      return;
    }

    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(`${lat},${lng}`)}&key=${encodeURIComponent(apiKey)}`;
      const upstream = await fetch(url);
      if (upstream.status === 429) {
        res.status(429).json({ error: 'RESOURCE_EXHAUSTED', quotaExceeded: true });
        return;
      }
      const data = (await upstream.json()) as {
        status?: string;
        error_message?: string;
        results?: Array<{ formatted_address?: string }>;
      };
      if (data.status === 'OVER_QUERY_LIMIT') {
        res.status(429).json({ error: 'OVER_QUERY_LIMIT', quotaExceeded: true });
        return;
      }
      if (!upstream.ok || (data.status && data.status !== 'OK' && data.status !== 'ZERO_RESULTS')) {
        res.status(502).json({ error: data.error_message || `Geocoding failed (${data.status || upstream.status}).` });
        return;
      }
      const address = data.results?.[0]?.formatted_address || '';
      res.json({ address });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Reverse geocoding request failed.' });
    }
  });

  // Server-side Nearby Emergency Services proxy using Places API (New) searchNearby
  app.post('/api/maps/nearby-emergency', async (req: Request, res: Response) => {
    const body = req.body as { lat?: number; lng?: number; category?: string; radiusMeters?: number };
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const radiusMeters = Math.min(Math.max(Number(body.radiusMeters) || 5000, 500), 25000);
    const category = body.category === 'police' || body.category === 'pharmacy' ? body.category : 'hospital';

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid coordinates are required.' });
      return;
    }

    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).json({ error: 'Google Maps API key is not configured on the server.' });
      return;
    }

    const typeMap: Record<string, string[]> = {
      hospital: ['hospital'],
      police: ['police'],
      pharmacy: ['pharmacy'],
    };

    try {
      const upstream = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.nationalPhoneNumber,places.internationalPhoneNumber,places.regularOpeningHours.openNow,places.googleMapsUri,places.primaryType',
        },
        body: JSON.stringify({
          includedTypes: typeMap[category],
          maxResultCount: 10,
          rankPreference: 'DISTANCE',
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius: radiusMeters,
            },
          },
        }),
      });

      const payload = (await upstream.json()) as {
        error?: { status?: string; message?: string };
        places?: Array<{
          id?: string;
          displayName?: { text?: string };
          formattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          nationalPhoneNumber?: string;
          internationalPhoneNumber?: string;
          regularOpeningHours?: { openNow?: boolean };
          googleMapsUri?: string;
        }>;
      };

      if (upstream.status === 429 || payload.error?.status === 'RESOURCE_EXHAUSTED') {
        res.status(429).json({ error: 'RESOURCE_EXHAUSTED', quotaExceeded: true });
        return;
      }

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error: payload.error?.message || `Places API error (${upstream.status}).`,
        });
        return;
      }

      const places = (payload.places || [])
        .filter((p) => p.location?.latitude !== undefined && p.location?.longitude !== undefined)
        .map((p, idx) => ({
          id: p.id || `place_${idx}`,
          name: p.displayName?.text || 'Emergency Facility',
          address: p.formattedAddress || 'Address unavailable',
          latitude: p.location!.latitude!,
          longitude: p.location!.longitude!,
          phoneNumber: p.nationalPhoneNumber || p.internationalPhoneNumber || undefined,
          openNow: p.regularOpeningHours?.openNow ?? null,
          category,
          googleMapsUri: p.googleMapsUri || undefined,
        }));

      res.json({ places });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Nearby search failed.' });
    }
  });

  // Server-side AI Emergency Guidance powered by @google/genai (gemini-4-hydrogen)
  app.post('/api/ai/emergency-guidance', async (req: Request, res: Response) => {
    const body = req.body as {
      message?: string;
      history?: Array<{ role: string; text: string }>;
      locationContext?: string;
    };

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message || message.length > 1500) {
      res.status(400).json({ error: 'Please provide an emergency description under 1,500 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. If this is an emergency, call your local emergency number immediately.',
      });
      return;
    }

    const recentHistory = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${String(h.text).slice(0, 400)}`)
          .join('\n')
      : '';

    const promptParts = [
      recentHistory ? `Recent conversation:\n${recentHistory}` : '',
      body.locationContext ? `User location context: ${String(body.locationContext).slice(0, 200)}` : '',
      `Current emergency query: ${message}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const parseUpstreamError = (rawMsg: string): { status: number; message: string } => {
      let cleanMsg = rawMsg;
      let status = 502;
      try {
        const jsonStart = rawMsg.indexOf('{');
        if (jsonStart !== -1) {
          const parsedErr = JSON.parse(rawMsg.slice(jsonStart)) as {
            error?: { code?: number; message?: string; status?: string };
          };
          if (parsedErr.error?.code === 429 || parsedErr.error?.status === 'RESOURCE_EXHAUSTED') {
            status = 429;
          } else if (parsedErr.error?.code === 503 || parsedErr.error?.status === 'UNAVAILABLE') {
            status = 503;
          } else if (parsedErr.error?.code === 400 || parsedErr.error?.code === 403) {
            status = parsedErr.error.code;
          }
          if (parsedErr.error?.message) {
            cleanMsg = parsedErr.error.message;
          }
        }
      } catch {
        // Keep rawMsg fallback if not JSON
      }

      if (status === 503 || rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE')) {
        return {
          status: 503,
          message:
            'The AI guidance service is experiencing temporary high demand. Tap Retry in a moment, or call official emergency services immediately if someone is in danger.',
        };
      }
      if (status === 429 || rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
        return {
          status: 429,
          message:
            'AI guidance rate limit reached. Wait a moment before retrying, or call official emergency services immediately.',
        };
      }
      return { status, message: cleanMsg || 'Unable to reach emergency AI guidance service.' };
    };

    try {
      let response;
      const retryDelays = [450, 1100];
      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
          response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: promptParts,
            config: {
              systemInstruction: EMERGENCY_SYSTEM_INSTRUCTION,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  urgency: {
                    type: Type.STRING,
                    enum: ['critical', 'urgent', 'advisory'],
                    description: 'Urgency severity level.',
                  },
                  summary: {
                    type: Type.STRING,
                    description: 'Brief 1-sentence calm assessment and priority direction.',
                  },
                  steps: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: '3 to 5 clear, short, immediate safety steps.',
                  },
                  warning: {
                    type: Type.STRING,
                    description: 'One concise Do NOT hazard warning.',
                  },
                  recommendEmergencyCall: {
                    type: Type.BOOLEAN,
                    description: 'True if user should immediately call official emergency services.',
                  },
                  recommendedServices: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.STRING,
                      enum: ['ambulance', 'police', 'fire', 'hospital'],
                    },
                    description: 'Relevant official services for this situation.',
                  },
                },
                required: [
                  'urgency',
                  'summary',
                  'steps',
                  'warning',
                  'recommendEmergencyCall',
                  'recommendedServices',
                ],
              },
            },
          });
          break;
        } catch (attemptErr) {
          const rawErrMsg = attemptErr instanceof Error ? attemptErr.message : String(attemptErr);
          const isTransient =
            rawErrMsg.includes('503') ||
            rawErrMsg.includes('UNAVAILABLE') ||
            rawErrMsg.includes('500') ||
            rawErrMsg.includes('INTERNAL');
          if (attempt < retryDelays.length && isTransient) {
            await waitMs(retryDelays[attempt]);
            continue;
          }
          throw attemptErr;
        }
      }

      const raw = (response?.text ?? '').trim();
      if (!raw) {
        res.status(502).json({
          error: 'The assistant returned an empty response. Call emergency services if in immediate danger.',
        });
        return;
      }

      const parsed = JSON.parse(raw);
      res.json({ guidance: parsed });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach emergency AI guidance service.';
      const mapped = parseUpstreamError(msg);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LIFELINE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
