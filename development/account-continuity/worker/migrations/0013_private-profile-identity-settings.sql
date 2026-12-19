-- Private, owner-managed profile attributes.
-- Saving these values does not publish a public profile or expose them to unauthenticated requests.
ALTER TABLE auth_accounts ADD COLUMN public_handle TEXT;
ALTER TABLE auth_accounts ADD COLUMN display_name TEXT NOT NULL DEFAULT '';
ALTER TABLE auth_accounts ADD COLUMN biography TEXT NOT NULL DEFAULT '';
ALTER TABLE auth_accounts ADD COLUMN profile_representation TEXT NOT NULL DEFAULT 'unspecified'
  CHECK (profile_representation IN ('unspecified','person','organization','bot','ai_agent'));

-- A public handle is optional, normalized by the Worker and unique when present.
CREATE UNIQUE INDEX IF NOT EXISTS auth_accounts_public_handle_unique_idx
  ON auth_accounts(public_handle COLLATE NOCASE)
  WHERE public_handle IS NOT NULL;
