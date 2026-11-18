import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const garminToken = sqliteTable('garmin_token', {
  id: integer('id').primaryKey(),
  token: text('token').notNull(),
  expiresAt: text('expires_at').notNull(),
});
