import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";

export const householdTasks = pgTable("household_tasks", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  category: text("category").notNull(),
  trustStage: integer("trust_stage").notNull().default(1),
  status: text("status").notNull().default("reminder"),
  amountCents: integer("amount_cents"),
  dueAt: timestamp("due_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type HouseholdTask = typeof householdTasks.$inferSelect;
export type NewHouseholdTask = typeof householdTasks.$inferInsert;
