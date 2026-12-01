-- Opnect sector and Kenya county classification migration
-- Run once against the existing Opnect MySQL database after the original schema.

CREATE TABLE IF NOT EXISTS counties (
 county_id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 county_code CHAR(3) NOT NULL UNIQUE,
 county_name VARCHAR(100) NOT NULL UNIQUE,
 is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS publisher_sectors (
 publisher_profile_id BIGINT UNSIGNED NOT NULL,
 sector_id INT UNSIGNED NOT NULL,
 is_primary BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (publisher_profile_id, sector_id),
 INDEX idx_publisher_sectors_sector (sector_id),
 FOREIGN KEY (publisher_profile_id) REFERENCES publisher_profiles(publisher_profile_id) ON DELETE CASCADE,
 FOREIGN KEY (sector_id) REFERENCES sectors(sector_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS publisher_counties (
 publisher_profile_id BIGINT UNSIGNED NOT NULL,
 county_id SMALLINT UNSIGNED NOT NULL,
 is_headquarters BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (publisher_profile_id, county_id),
 INDEX idx_publisher_counties_county (county_id),
 FOREIGN KEY (publisher_profile_id) REFERENCES publisher_profiles(publisher_profile_id) ON DELETE CASCADE,
 FOREIGN KEY (county_id) REFERENCES counties(county_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

INSERT IGNORE INTO sectors (sector_name, description, is_active) VALUES
('Agriculture and Agribusiness', NULL, 1),
('Business and Entrepreneurship', NULL, 1),
('Education and Training', NULL, 1),
('Technology and Innovation', NULL, 1),
('Health and Medical Services', NULL, 1),
('Finance, Banking and Insurance', NULL, 1),
('Engineering and Manufacturing', NULL, 1),
('Construction and Real Estate', NULL, 1),
('Transport and Logistics', NULL, 1),
('Energy and Environment', NULL, 1),
('Tourism, Hospitality and Travel', NULL, 1),
('Media, Communication and Entertainment', NULL, 1),
('Government and Public Administration', NULL, 1),
('Non-Governmental Organisations and Development', NULL, 1),
('Legal Services and Law', NULL, 1),
('Science and Research', NULL, 1),
('Security and Emergency Services', NULL, 1),
('Arts, Culture and Creative Industries', NULL, 1),
('Retail and Trade', NULL, 1),
('Community Development and Social Services', NULL, 1),
('Sports and Recreation', NULL, 1),
('Religious and Faith-Based Organisations', NULL, 1),
('Mining and Natural Resources', NULL, 1),
('Other / General', NULL, 1);

INSERT IGNORE INTO counties (county_code, county_name) VALUES
('001', 'Mombasa'),
('002', 'Kwale'),
('003', 'Kilifi'),
('004', 'Tana River'),
('005', 'Lamu'),
('006', 'Taita-Taveta'),
('007', 'Garissa'),
('008', 'Wajir'),
('009', 'Mandera'),
('010', 'Marsabit'),
('011', 'Isiolo'),
('012', 'Meru'),
('013', 'Tharaka-Nithi'),
('014', 'Embu'),
('015', 'Kitui'),
('016', 'Machakos'),
('017', 'Makueni'),
('018', 'Nyandarua'),
('019', 'Nyeri'),
('020', 'Kirinyaga'),
('021', 'Murang''a'),
('022', 'Kiambu'),
('023', 'Turkana'),
('024', 'West Pokot'),
('025', 'Samburu'),
('026', 'Trans Nzoia'),
('027', 'Uasin Gishu'),
('028', 'Elgeyo-Marakwet'),
('029', 'Nandi'),
('030', 'Baringo'),
('031', 'Laikipia'),
('032', 'Nakuru'),
('033', 'Narok'),
('034', 'Kajiado'),
('035', 'Kericho'),
('036', 'Bomet'),
('037', 'Kakamega'),
('038', 'Vihiga'),
('039', 'Bungoma'),
('040', 'Busia'),
('041', 'Siaya'),
('042', 'Kisumu'),
('043', 'Homa Bay'),
('044', 'Migori'),
('045', 'Kisii'),
('046', 'Nyamira'),
('047', 'Nairobi City');

-- opportunity_locations already permits multiple county rows per opportunity.
-- The API uses this controlled counties list and supports All Counties (National).
