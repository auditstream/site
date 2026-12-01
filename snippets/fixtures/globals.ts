// What the pages leave out: the names that a snippet takes from an earlier one.
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";
import { tagSql } from "@auditstream/node";
import { auditstream, wrapPrisma } from "@auditstream/prisma";

const appPool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const prisma = wrapPrisma(
  new PrismaClient({ adapter: new PrismaPg(appPool), comments: [auditstream()] }),
);
const run = (sql: string, values: unknown[]) => appPool.query(tagSql(sql), values);

declare global {
  var pool: typeof appPool;
  var db: typeof prisma;
  var exec: typeof run;
}
Object.assign(globalThis, { pool: appPool, db: prisma, exec: run });
