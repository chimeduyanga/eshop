-- Trigram matching for fuzzy product search (products_name_trgm_idx). Must exist before the init migration.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
