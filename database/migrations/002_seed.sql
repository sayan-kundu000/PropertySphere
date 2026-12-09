-- PropertySphere Synthetic Seed Data (Non-sensitive test records only)

INSERT INTO users (id, email, password_hash, full_name, role, phone) VALUES
  ('11111111-1111-1111-1111-111111111101', 'owner@propertysphere.dev', '$2a$10$dummyhashowner0000000000000000000000000000000000', 'Aarav Mehta', 'property_owner', '+91-9800000001'),
  ('11111111-1111-1111-1111-111111111102', 'broker@propertysphere.dev', '$2a$10$dummyhashbroker000000000000000000000000000000000', 'Priya Sharma', 'broker', '+91-9800000002'),
  ('11111111-1111-1111-1111-111111111103', 'prospect@propertysphere.dev', '$2a$10$dummyhashprosp0000000000000000000000000000000000', 'Rohan Verma', 'prospective_tenant', '+91-9800000003'),
  ('11111111-1111-1111-1111-111111111104', 'tenant@propertysphere.dev', '$2a$10$dummyhashtenant000000000000000000000000000000000', 'Ananya Nair', 'active_tenant', '+91-9800000004'),
  ('11111111-1111-1111-1111-111111111105', 'facility@propertysphere.dev', '$2a$10$dummyhashfacil0000000000000000000000000000000000', 'Vikram Rao', 'facility_manager', '+91-9800000005'),
  ('11111111-1111-1111-1111-111111111106', 'admin@propertysphere.dev', '$2a$10$dummyhashadmin0000000000000000000000000000000000', 'Kavita Iyer', 'admin', '+91-9800000006')
ON CONFLICT (email) DO NOTHING;

INSERT INTO properties (id, owner_id, broker_id, facility_manager_id, name, property_type, address_line, city, state, postal_code, latitude, longitude, estimated_market_value, amenities) VALUES
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', '11111111-1111-1111-1111-111111111102', '11111111-1111-1111-1111-111111111105', 'Emerald Heights Residences', 'apartment', '14 Indiranagar 100ft Road', 'Bengaluru', 'Karnataka', '560038', 12.9716, 77.6412, 18500000, '["EV Charging","24x7 Security","Solar Roof","Co-working Lounge"]'),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111101', '11111111-1111-1111-1111-111111111102', '11111111-1111-1111-1111-111111111105', 'Harborview Tech Lofts', 'studio', '88 Bandra West Carter Road', 'Mumbai', 'Maharashtra', '400050', 19.0607, 72.8266, 26000000, '["Sea Deck","Gym","Fiber Internet","Concierge"]'),
  ('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111101', '11111111-1111-1111-1111-111111111102', '11111111-1111-1111-1111-111111111105', 'Parkside Courtyard Villas', 'townhouse', '42 Koregaon Park Lane 7', 'Pune', 'Maharashtra', '411001', 18.5362, 73.8940, 14200000, '["Private Garden","Power Backup","Rainwater Harvesting"]')
ON CONFLICT (id) DO NOTHING;
