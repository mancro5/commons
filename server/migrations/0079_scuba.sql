-- Scooby the Scuba Diver, by the pond: his gear (each tier bought once, each
-- upgrade needing the one before), and the Wels catfish that lurks on the
-- bottom of the bigger ponds (only ever brought up by a diver's harpoon:
-- no weight, so it never bites a line). A dive's what the server set down
-- in the water for it: what's to be found, and how long the air lasts.
INSERT INTO items (id, key, kind, name, rarity, meta) VALUES
    (1400, 'scuba_kit',    'tool', 'Scuba Kit',          2, '{"buy": 300,  "once": true}'),
    (1401, 'scuba_kit_2',  'tool', 'Scuba Kit Mk II',    3, '{"buy": 900,  "once": true, "needs": 1400}'),
    (1402, 'scuba_kit_3',  'tool', 'Scuba Kit Mk III',   4, '{"buy": 2400, "once": true, "needs": 1401}'),
    (1403, 'harpoon',      'tool', 'Harpoon',            2, '{"buy": 250,  "once": true}'),
    (1404, 'harpoon_2',    'tool', 'Barbed Harpoon',     3, '{"buy": 700,  "once": true, "needs": 1403}'),
    (1405, 'harpoon_3',    'tool', 'Pneumatic Harpoon',  4, '{"buy": 1800, "once": true, "needs": 1404}'),
    (1406, 'flippers',     'tool', 'Flippers',           1, '{"buy": 150,  "once": true}'),
    (1407, 'flippers_2',   'tool', 'Fast Flippers',      2, '{"buy": 450,  "once": true, "needs": 1406}'),
    (1408, 'flippers_3',   'tool', 'Jet Fins',           3, '{"buy": 1200, "once": true, "needs": 1407}'),
    (1409, 'wels_catfish', 'fish', 'Wels Catfish',       5, '{"sell": 450, "weight": 0}');

CREATE TABLE scuba_dives (
    id          UUID PRIMARY KEY,
    player_id   UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    pond        TEXT NOT NULL,
    plan        JSONB NOT NULL,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    claimed_at  TIMESTAMPTZ
);
CREATE INDEX scuba_dives_open ON scuba_dives (player_id) WHERE claimed_at IS NULL;
