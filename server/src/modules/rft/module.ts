import router, { startRftAlertWorker, warmRftReport } from './routes';

/** RFT Report ITC-SK: the checker of the Excel sources (page "ตรวจข้อมูล RFT"); dashboards / import follow. */
export default { router, warm: warmRftReport, startAlert: startRftAlertWorker };
