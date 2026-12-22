-- Session ids are now sha256 of the cookie's token, so a leaked database holds no live sessions.
-- Sessions written the old way (the token itself) can not be matched any more: drop them. Everyone signs in once more.
DELETE FROM "sessions";
