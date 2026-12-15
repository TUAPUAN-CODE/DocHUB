-- DataSheet Pro — Step 35: RFT IR LINE — "จำนวน (NRFT)" must not be more than "จำนวน กันของ" in the same row.
-- Sets validation_rule.notMoreThan on the NRFT column of every sheet that has both columns. Idempotent; data is not touched.
UPDATE c
   SET validation_rule = CASE WHEN ISJSON(c.validation_rule) = 1
                              THEN JSON_MODIFY(c.validation_rule, '$.notMoreThan', N'จำนวน กันของ')
                              ELSE N'{"notMoreThan":"จำนวน กันของ"}' END
  FROM Columns c
 WHERE c.column_name = N'จำนวน (NRFT)'
   AND EXISTS (SELECT 1 FROM Columns o WHERE o.sheet_id = c.sheet_id AND o.column_name = N'จำนวน กันของ')
   AND (c.validation_rule IS NULL OR ISJSON(c.validation_rule) <> 1 OR JSON_VALUE(c.validation_rule, '$.notMoreThan') IS NULL);
GO
