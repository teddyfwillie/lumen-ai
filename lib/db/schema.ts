import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Application-side copy of the signed-in user.
 *
 * Neon Auth (Managed Better Auth) owns the source of truth in the
 * `neon_auth.user` table. This table mirrors the fields the app needs for
 * joins, foreign keys, and product data, and is kept in sync by a database
 * trigger created in `drizzle/0001_sync_neon_auth_users.sql`.
 */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    role: text("role").notNull().default("user"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("users_email_idx").on(table.email)],
);

/**
 * A user-created notebook.
 *
 * `coverPreset` holds a built-in gradient cover id, while uploaded covers store
 * an object key in `coverImageKey`. The public URL is derived at read time so
 * branch-scoped storage endpoints never end up baked into the database.
 */
export const notebooks = pgTable(
  "notebooks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    pageTemplate: text("page_template").notNull().default("blank"),
    coverPreset: text("cover_preset"),
    coverImageKey: text("cover_image_key"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("notebooks_user_id_updated_at_idx").on(
      table.userId,
      table.updatedAt,
    ),
  ],
);

/**
 * An individual page inside a notebook.
 *
 * Pages are ordered by `position`. The template id is stored per page so a
 * notebook can mix lined, grid, and planner layouts. Deleting a notebook
 * cascades to its pages.
 */
export const notebookPages = pgTable(
  "notebook_pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    notebookId: uuid("notebook_id")
      .notNull()
      .references(() => notebooks.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    template: text("template").notNull().default("blank"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("notebook_pages_notebook_id_position_idx").on(
      table.notebookId,
      table.position,
    ),
  ],
);

export type Notebook = typeof notebooks.$inferSelect;
export type NewNotebook = typeof notebooks.$inferInsert;
export type NotebookPage = typeof notebookPages.$inferSelect;
export type NewNotebookPage = typeof notebookPages.$inferInsert;
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
