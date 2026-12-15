-- DocHUB seed: Defect Rate (LNW, OVF) — the customer files are named after the customer only (owner's request 2026-12-15):
--   "Defect Rate (LNW, OVF) Soup Cup" → "Soup Cup" · "… Appetizer" → "Appetizer" · "… Selection" → "Selection" · "… Greenies" → "Greenies" ·
--   "… Nutro" → "Nutro" · "… Trio" → "Trio"   (the folder "Defect Rate (LNW, OVF)" already says what they are).
-- Only while a file still has the name zz_defect_rate_v5_customers.sql gave it — a name the users chose is left alone. Idempotent.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
UPDATE f SET file_name = n.new_name, updated_at = SYSUTCDATETIME()
FROM Files f
JOIN (VALUES ('5848cc0a-5310-5085-9d80-45fb42f70a3d', N'Defect Rate (LNW, OVF) Soup Cup', N'Soup Cup'),
             ('79065483-7015-5e11-a9aa-9426bdd7ecb0', N'Defect Rate (LNW, OVF) Appetizer', N'Appetizer'),
             ('aa3ea563-ec26-5d27-9a14-77f8cb7f0808', N'Defect Rate (LNW, OVF) Selection', N'Selection'),
             ('1c9f75df-ac71-50ab-942a-f3df661f023c', N'Defect Rate (LNW, OVF) Greenies', N'Greenies'),
             ('1800ece3-c75d-5684-84a3-44bc01a117f0', N'Defect Rate (LNW, OVF) Nutro', N'Nutro'),
             ('796a7df7-d9fc-54b7-97ef-fd82b990631c', N'Defect Rate (LNW, OVF) Trio', N'Trio')) n (file_id, old_name, new_name)
  ON f.file_id = n.file_id AND f.file_name = n.old_name;
SELECT N'done' AS result;
