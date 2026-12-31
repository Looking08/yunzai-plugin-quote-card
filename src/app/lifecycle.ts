import { startRequests, stopRequests } from './requests';
import { clearSessions } from '../services/message/session';
import { warmupRenderer, disposeRenderer } from '../services/renderer';

export const lifecycle = {
  onCreated() {
    startRequests();
    warmupRenderer();
  },
  onDispose() {
    stopRequests();
    clearSessions();
    return disposeRenderer();
  }
};
