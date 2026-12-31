-- Who closed a workstream when an agent did. All NULL when a person confirmed
-- the delivery, and once it is open again.

ALTER TABLE workstream ADD COLUMN closed_by_agent TEXT;
ALTER TABLE workstream ADD COLUMN closed_by_mission TEXT;
-- The person's words. NULL when every milestone was validated.
ALTER TABLE workstream ADD COLUMN closed_request TEXT;
