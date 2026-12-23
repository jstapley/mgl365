-- ============================================================
-- MGL 365 — Pre-arrival directions email (Water Edge & Cool House)
-- Run in Supabase SQL Editor
-- ============================================================

-- Track whether the directions email has been sent for each booking
ALTER TABLE "mgl-365".bookings
  ADD COLUMN IF NOT EXISTS pre_arrival_directions_sent_at timestamptz;

-- Email template seeded for the cron trigger
INSERT INTO "mgl-365".email_templates (name, trigger, subject, body, active)
VALUES (
  'Pre-Arrival Directions — Water Edge & Cool House',
  'pre_arrival_directions',
  'See you soon at {{villa_name}}!',
  'Hi {{guest_first_name}},

We are looking forward to welcoming you to {{villa_name}}!

Please give me a call or send me a WhatsApp message on +1 (268) 788-5675 when you are leaving the airport so I can be at the house to meet you.

Driving Directions:
When leaving the airport, please enter "Jolly Harbour" into your Maps app. Once you are inside Jolly Harbour, enter "Water Edge 450, North Finger, Jolly Harbour." The house is located at the beach at the very end of the North Finger.

Please avoid entering the house address directly from the airport, as Maps may take you through some of the back roads and villages.

Upon arrival, I will show you around the property, go over a few house essentials and answer any questions you may have.

Safe travels and see you soon!

Best Regards,
Jamie Arnan
MGL 365 Management',
  true
);
