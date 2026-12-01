import { numeric, pgTable, text } from "drizzle-orm/pg-core";

export const invoice = pgTable("invoice", {
  id: text().primaryKey(),
  status: text().notNull(),
  total: numeric().notNull().default("0"),
});
