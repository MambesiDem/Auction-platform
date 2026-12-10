-- Text a business shows on its public store page.
ALTER TABLE seller_profiles ADD COLUMN tagline varchar(120);
ALTER TABLE seller_profiles ADD COLUMN about varchar(1000);
