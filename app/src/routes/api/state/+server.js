import { getApp } from '#lib/server/app.js';

export const GET = () => Response.json(getApp().view());
