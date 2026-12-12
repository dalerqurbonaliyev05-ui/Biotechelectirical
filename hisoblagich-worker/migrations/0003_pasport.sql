-- Qurilma pasporti: model va nominal quvvat koeffitsienti (PF). Ikkalasi ixtiyoriy.
-- PF bo'lsa, tasniflash sakrash PF'ini shu qiymatga solishtiradi (engine/nilm.js, ratedPf).
ALTER TABLE hm_devices ADD COLUMN model TEXT;
ALTER TABLE hm_devices ADD COLUMN rated_pf REAL;
