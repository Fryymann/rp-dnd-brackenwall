import { getApp } from '#lib/server/app.js';

// Opening the page rereads the outline file.
export const load = () => ({ view: getApp().reload() });
