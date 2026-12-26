import fs from 'fs';
import http from 'http';
import { attachLive } from './modules/ai/live';
import path from 'path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env';
import { getPool } from './config/db';
import { authenticate } from './middleware/auth';
import { errorHandler } from './middleware/error';
import { logger } from './shared/logger';
import { initSocket } from './socket';
import { purgeExpiredTrash } from './services/purge';
import { leaderTask, leaderTasks, releaseLeases } from './services/leader';
import { NODE_ID, clusterEnabled } from './services/cluster';
import { applyMigrations, applySeeds } from './scripts/migrate';
import accessRoutes from './routes/access';
import activityRoutes from './routes/activity';
import auditRoutes from './routes/audit';
import authRoutes from './routes/auth';
import cellRoutes from './routes/cells';
import columnRoutes from './routes/columns';
import dashboardRoutes from './routes/dashboards';
import favoriteRoutes from './routes/favorites';
import fileRoutes from './routes/files';
import folderRoutes from './routes/folders';
import notificationRoutes from './routes/notifications';
import rowRoutes from './routes/rows';
import searchRoutes from './routes/search';
import sheetRoutes from './routes/sheets';
import themeRoutes from './routes/themes';
import trashRoutes from './routes/trash';
import oauthRoutes from './routes/oauth';
import pdfRoutes from './routes/pdf';
import unionRoutes from './routes/union';
import { shareManageRouter, sharePublicRouter } from './routes/share';
import './modules/autostamp/module'; // before formulas: they may read the stamped date / name
import './modules/fillFrom/module'; // before formulas: a formula may read the filled value
import formulaModule from './modules/formula/module';
import revisionsModule, { ensureTypedBaselines } from './modules/revisions/module';
import tagsModule from './modules/tags/module';
import accountRequestsModule from './modules/accountRequests/module';
import dataSearchModule from './modules/dataSearch/module';
import monitorModule from './modules/monitor/module';
import pageAccessModule from './modules/pageAccess/module';
import appInfoModule from './modules/appInfo/module';
import layout3dModule from './modules/layout3d/module';
import newsModule from './modules/news/module';
import appsModule from './modules/apps/module';
import dashAcksModule from './modules/dashAcks/module';
import workspaceModule, { attachWorkspaceProxyUpgrade, workspaceProxy } from './modules/workspace/module';
import { ensureRootAccount } from './scripts/rootAccount';
import { ensureMdInPipe } from './modules/mdInPipe/bootstrap';
import exportArchiveModule from './modules/exportArchive/module';
import approvalsModule from './modules/approvals/module';
import inkcodeModule, { startPlanFolderWatcher } from './modules/inkcode/module';
import aiModule from './modules/ai/module';
import connectorsModule, { startConnectorScheduler } from './modules/connectors/module';
import { startRftSyncScheduler } from './modules/rft/sync';
import rftModule from './modules/rft/module';
import netweightModule from './modules/netweight/module';
import xwebModule from './modules/xweb/module';
import coldRoomModule from './modules/coldRoom/module';
import defectRateModule from './modules/defectRate/module';
import mdAnalysisModule from './modules/mdAnalysis/module';
import delayReportModule, { ensureColdDelayConnector, ensureDelayConnector, runDelayBackfill } from './modules/delayReport/module';
import './modules/alerts/module';
import scanModule from './modules/scan/module';
import mixModule from './modules/mix/module';
import linesModule from './modules/lines/module';
import traceModule from './modules/trace/module';
import formLayoutModule from './modules/formLayout/module';
import devicesModule, { startGateway } from './modules/devices/module';
import lineAlertsModule, { startLineWorker } from './modules/lineAlerts/module';
import uploadRoutes from './routes/uploads';
import userRoutes from './routes/users';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(monitorModule.trafficMeter); // counts every request (admin Monitor page)
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
// Workspace: ระบบภายในใต้ /x/<slug>/ — ก่อน express.json เพื่อส่งต่อ body ดิบ (modules/workspace/proxy.ts)
app.use(workspaceProxy);
app.use(cors({ origin: env.corsOrigins, credentials: true }));
// the LINE webhook signature is checked against the exact bytes LINE sent
app.use(express.json({ limit: '5mb', verify: (req, _res, buf) => { if (req.url?.startsWith('/api/line/webhook')) (req as any).rawBody = buf; } }));
app.use(cookieParser());
app.use('/uploads', express.static(path.resolve(env.uploadDir), { maxAge: '7d', index: false }));

app.get('/api/health', async (_req, res) => {
  try {
    await (await getPool()).request().query('SELECT 1 AS ok');
    res.json({ success: true, data: { status: 'ok', db: 'up', node: NODE_ID, cluster: clusterEnabled, runs: leaderTasks(), time: new Date().toISOString() } });
  } catch {
    res.status(503).json({ success: false, error: { code: 'DB_DOWN', message: 'Database unavailable' } });
  }
});

app.use('/api', rateLimit({ windowMs: 60_000, max: env.rateLimitPerMin, standardHeaders: true, legacyHeaders: false }));
app.use('/api/auth', authRoutes);
app.use('/api/auth', oauthRoutes);
app.use('/api/auth', accountRequestsModule.publicRouter);
app.use('/api', sharePublicRouter);
app.use('/api', appInfoModule.publicRouter);
app.use('/api', lineAlertsModule.webhook);
app.use('/api', devicesModule.ingest);
app.use('/api', authenticate);
for (const r of [
  userRoutes, folderRoutes, fileRoutes, sheetRoutes, columnRoutes, rowRoutes, cellRoutes, accessRoutes, auditRoutes,
  favoriteRoutes, activityRoutes, searchRoutes, notificationRoutes, themeRoutes, dashboardRoutes, uploadRoutes, trashRoutes, shareManageRouter, unionRoutes, pdfRoutes, formulaModule.router, exportArchiveModule.router, approvalsModule.router, connectorsModule.router, delayReportModule.router, aiModule.router, inkcodeModule.router, lineAlertsModule.router, scanModule.router, mixModule.router, linesModule.router, traceModule.router, formLayoutModule.router, devicesModule.router, revisionsModule.router, tagsModule.router, accountRequestsModule.router, dataSearchModule.router, monitorModule.router, pageAccessModule.router, newsModule.router, appInfoModule.router, appsModule.router, dashAcksModule.router, workspaceModule.router, rftModule.router, netweightModule.router, xwebModule.router, coldRoomModule.router, defectRateModule.router, mdAnalysisModule.router, layout3dModule.router,
]) app.use('/api', r);
app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'ไม่พบ API ที่เรียก' } });
});
app.use(errorHandler);

if (env.serveClientDir) {
  const dir = path.resolve(env.serveClientDir);
  if (fs.existsSync(path.join(dir, 'index.html'))) {
    app.use(appInfoModule.manifestRouter); // the configured app name under the phone icon
    app.use(express.static(dir, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(dir, 'index.html')));
    logger.info(`Serving client from ${dir}`);
  }
}

const server = http.createServer(app);
initSocket(server);
attachLive(server);
attachWorkspaceProxyUpgrade(server);

getPool()
  .then(() => applyMigrations())
  .then(() => ensureRootAccount().catch((e) => logger.error(`Root account not checked: ${e?.message}`)))
  .then(() => ensureMdInPipe().catch((e) => logger.error(`MD in pipe: ไม่ได้สร้างไฟล์ F3QCPFB7 (จะลองใหม่ตอนเปิดระบบครั้งหน้า): ${e?.message}`)))
  .then(() => ensureTypedBaselines().catch((e) => logger.error(`Doc types: first Revs not checked: ${e?.message}`)))
  .then(() => {
    monitorModule.startTrafficFlush();
    server.listen(env.port, '0.0.0.0', () => {
      logger.info(`DataSheet Pro API listening on http://0.0.0.0:${env.port} (LAN: http://172.48.0.116:${env.port})`);
      // seeds can be large (data seeds of tens of thousands of rows): they run after the server is up, so the web never waits for them
      void applySeeds().catch((e) => logger.error(`Seeds skipped: ${e?.message}`)).then(() => { logger.info('Seeds done'); rftModule.warm();
        // RFT Report: the monthly data-entry files of every year up to 2030 (copied from the year already there; once complete it does nothing)
        leaderTask('rft-daily-sync', () => startRftSyncScheduler());
        leaderTask('rft-years', () => { void rftModule.ensureYears().catch((e) => logger.warn(`RFT years: ${(e as Error).message}`)); });
      });
    });
    // jobs that must run on ONE server: whoever holds the lease runs them, another server takes over if it stops (see services/leader.ts)
    leaderTask('trash-purge', () => { void purgeExpiredTrash(); const t = setInterval(() => void purgeExpiredTrash(), 6 * 3600_000); return () => clearInterval(t); });
    leaderTask('line-alerts', startLineWorker);
    // DelayHUB → รายงาน Delay F3PFPF67: connector from .env (DELAYHUB_URL / DELAYHUB_EXPORT_KEY), before the scheduler starts
    // … and DelayHUB's cold-room QC Check records → "Delay Cold Storage"
    leaderTask('connectors', () => { void ensureColdDelayConnector().catch((e) => logger.warn(`DelayHUB cold connector: ${(e as Error).message}`)); void ensureDelayConnector().then((id) => { if (id) void runDelayBackfill(id).catch((e) => logger.warn(`DelayHUB back-fill: ${(e as Error).message}`)); }).catch((e) => logger.warn(`DelayHUB connector: ${(e as Error).message}`)); return startConnectorScheduler(); });
    leaderTask('rfid-gateway', startGateway);
    leaderTask('inkcode-plan-folder', startPlanFolderWatcher);
    // F3QCRM02: cold room temperatures from the XWEB, one row per room every 4 hours
    leaderTask('cold-room', coldRoomModule.start);
    for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => void releaseLeases().finally(() => process.exit(0)));
  })
  .catch((err) => {
    logger.error(`Cannot connect to SQL Server: ${err?.message}`);
    process.exit(1);
  });

const shutdown = () => {
  logger.info('Shutting down…');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);