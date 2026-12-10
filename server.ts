import express from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// In-memory sliding window rate-limiter for anti-bot view evaluation (non-persistent telemetry cache)
const recentViewerTimestamps = new Map<string, number[]>();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'worldly-server', timestamp: new Date().toISOString() });
  });

  // Server-side Media Metadata Validation (MIME & size limits)
  app.post('/api/media/validate', (req, res) => {
    const { mimeType, sizeBytes, category } = req.body ?? {};
    if (typeof mimeType !== 'string' || typeof sizeBytes !== 'number' || typeof category !== 'string') {
      res.status(400).json({ valid: false, error: 'Invalid media validation payload.' });
      return;
    }

    const allowedImage = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const allowedVideo = ['video/mp4', 'video/webm', 'video/quicktime'];
    const allowedAudio = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav'];

    if (category === 'image') {
      if (!allowedImage.includes(mimeType)) {
        res.status(400).json({ valid: false, error: 'Unsupported image format. Use JPEG, PNG, WebP, or GIF.' });
        return;
      }
      if (sizeBytes <= 0 || sizeBytes > 10 * 1024 * 1024) {
        res.status(400).json({ valid: false, error: 'Image must be 10 MB or smaller.' });
        return;
      }
    } else if (category === 'video') {
      if (!allowedVideo.includes(mimeType)) {
        res.status(400).json({ valid: false, error: 'Unsupported video format. Use MP4, WebM, or MOV.' });
        return;
      }
      if (sizeBytes <= 0 || sizeBytes > 50 * 1024 * 1024) {
        res.status(400).json({ valid: false, error: 'Video must be 50 MB or smaller.' });
        return;
      }
    } else if (category === 'audio') {
      if (!allowedAudio.some((prefix) => mimeType.startsWith(prefix.split(';')[0]))) {
        res.status(400).json({ valid: false, error: 'Unsupported audio recording format.' });
        return;
      }
      if (sizeBytes <= 0 || sizeBytes > 10 * 1024 * 1024) {
        res.status(400).json({ valid: false, error: 'Voice message must be 10 MB or smaller.' });
        return;
      }
    } else {
      res.status(400).json({ valid: false, error: 'Unknown media category.' });
      return;
    }

    res.json({ valid: true });
  });

  // Anti-Bot & Legitimate View Evaluation Endpoint
  app.post('/api/views/evaluate', (req, res) => {
    const { viewerId, videoId, watchDurationSec, minWatchSeconds = 3 } = req.body ?? {};
    if (typeof viewerId !== 'string' || typeof videoId !== 'string' || typeof watchDurationSec !== 'number') {
      res.status(400).json({ error: 'Invalid view evaluation payload.' });
      return;
    }

    const now = Date.now();
    const userAgent = req.get('user-agent') || '';
    const botPattern = /bot|crawler|spider|headless|curl|wget|python-requests/i;

    if (botPattern.test(userAgent)) {
      res.json({ isLegitimate: false, flagReason: 'Automated user-agent detected' });
      return;
    }

    if (watchDurationSec < Number(minWatchSeconds)) {
      res.json({ isLegitimate: false, flagReason: `Watch duration below ${minWatchSeconds}s threshold` });
      return;
    }

    // Check rapid burst velocity across distinct videos (>12 views in 60s)
    const history = (recentViewerTimestamps.get(viewerId) || []).filter((ts) => now - ts < 60_000);
    history.push(now);
    recentViewerTimestamps.set(viewerId, history);

    if (history.length > 12) {
      res.json({ isLegitimate: false, flagReason: 'Burst velocity anomaly (>12 views/min)' });
      return;
    }

    res.json({ isLegitimate: true, flagReason: '' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WORLDLY server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WORLDLY server:', err);
  process.exit(1);
});
