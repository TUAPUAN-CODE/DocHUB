import router from './routes';
import { startColdRoom } from './recorder';

/** F3QCRM02 cold room temperature report: XWEB → one row per room every 4 hours, defrost told apart from a real problem (docs/COLD_ROOM.md) */
export default { router, start: startColdRoom };
