CREATE FUNCTION scrobble_tally_bulk_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(727007, track_id)
  FROM (SELECT track_id FROM old_plays UNION SELECT track_id FROM new_plays) AS affected
  ORDER BY track_id;

  WITH plays AS (
    SELECT user_id, artist_id, track_id, -1 AS delta FROM old_plays
    UNION ALL
    SELECT user_id, artist_id, track_id, 1 FROM new_plays
  ), credits AS (
    SELECT user_id, artist_id, delta FROM plays
    UNION ALL
    SELECT p.user_id, c.artist_id, p.delta FROM plays p JOIN track_artists c USING (track_id)
  ), changes AS (
    SELECT user_id, artist_id, sum(delta) AS delta FROM credits
    WHERE artist_id IS NOT NULL GROUP BY user_id, artist_id HAVING sum(delta) <> 0
  ), removed AS (
    DELETE FROM user_artists t USING changes c
    WHERE t.user_id = c.user_id AND t.artist_id = c.artist_id AND t.plays + c.delta <= 0
  ), reduced AS (
    UPDATE user_artists t SET plays = t.plays + c.delta FROM changes c
    WHERE t.user_id = c.user_id AND t.artist_id = c.artist_id AND c.delta < 0 AND t.plays + c.delta > 0
  )
  INSERT INTO user_artists (user_id, artist_id, plays)
  SELECT user_id, artist_id, delta FROM changes WHERE delta > 0 ORDER BY user_id, artist_id
  ON CONFLICT (user_id, artist_id) DO UPDATE SET plays = user_artists.plays + EXCLUDED.plays;

  WITH changes AS (
    SELECT user_id, album_id, sum(delta) AS delta FROM (
      SELECT user_id, album_id, -1 AS delta FROM old_plays
      UNION ALL
      SELECT user_id, album_id, 1 FROM new_plays
    ) AS plays WHERE album_id IS NOT NULL GROUP BY user_id, album_id HAVING sum(delta) <> 0
  ), removed AS (
    DELETE FROM user_albums t USING changes c
    WHERE t.user_id = c.user_id AND t.album_id = c.album_id AND t.plays + c.delta <= 0
  ), reduced AS (
    UPDATE user_albums t SET plays = t.plays + c.delta FROM changes c
    WHERE t.user_id = c.user_id AND t.album_id = c.album_id AND c.delta < 0 AND t.plays + c.delta > 0
  )
  INSERT INTO user_albums (user_id, album_id, plays)
  SELECT user_id, album_id, delta FROM changes WHERE delta > 0 ORDER BY user_id, album_id
  ON CONFLICT (user_id, album_id) DO UPDATE SET plays = user_albums.plays + EXCLUDED.plays;

  WITH changes AS (
    SELECT user_id, track_id, sum(delta) AS delta FROM (
      SELECT user_id, track_id, -1 AS delta FROM old_plays
      UNION ALL
      SELECT user_id, track_id, 1 FROM new_plays
    ) AS plays GROUP BY user_id, track_id HAVING sum(delta) <> 0
  ), removed AS (
    DELETE FROM user_tracks t USING changes c
    WHERE t.user_id = c.user_id AND t.track_id = c.track_id AND t.plays + c.delta <= 0
  ), reduced AS (
    UPDATE user_tracks t SET plays = t.plays + c.delta FROM changes c
    WHERE t.user_id = c.user_id AND t.track_id = c.track_id AND c.delta < 0 AND t.plays + c.delta > 0
  )
  INSERT INTO user_tracks (user_id, track_id, plays)
  SELECT user_id, track_id, delta FROM changes WHERE delta > 0 ORDER BY user_id, track_id
  ON CONFLICT (user_id, track_id) DO UPDATE SET plays = user_tracks.plays + EXCLUDED.plays;

  RETURN NULL;
END $$;
--> statement-breakpoint
DROP TRIGGER scrobbles_tally_au ON scrobbles;
--> statement-breakpoint
CREATE TRIGGER scrobbles_tally_au AFTER UPDATE ON scrobbles
REFERENCING OLD TABLE AS old_plays NEW TABLE AS new_plays
FOR EACH STATEMENT EXECUTE FUNCTION scrobble_tally_bulk_update();
