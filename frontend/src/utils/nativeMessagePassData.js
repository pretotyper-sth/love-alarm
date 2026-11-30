import { IAP } from '@apps-in-toss/web-framework';
import { api } from './api';
import { createMessagePassData } from './messagePassData.js';

export const messagePassData = createMessagePassData({ api, getIAP: () => api.isPreview ? api.messagePassIAP : IAP });
