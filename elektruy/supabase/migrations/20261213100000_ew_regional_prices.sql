-- ElektrUy 2026-12: taxminiy bozor narxlari. Toshkent narxi x viloyat koeffitsiyenti (logistika),
-- yaxlitlash: <10 000 -> 100, <100 000 -> 500, aks holda 1 000 so'm. Manba: stroyka.uz, prom.uz, olx.uz, elcab.uz.
-- content/materials.json dagi "prices" bilan bir xil (scripts/build-content.mjs). Admin paneldan tahrirlanadi.
with base(key, price) as (values ('cable_3x1_5',8500),('cable_3x2_5',13000),('cable_4x1_5',11500),('cable_3x4',21000),('socket',32000),('switch_single',28000),('switch_double',36000),('switch_pass',42000),('socket_box',2000),('socket_box_drywall',3500),('junction_box_hidden',7000),('junction_box_open',9000),('corrugated_pipe_16',1300),('cable_channel_16',5500),('clip_16',300),('wago_3',4500),('wago_5',6500),('insulation_tape',8000),('breaker_10a',42000),('breaker_16a',42000),('breaker_20a',47000),('breaker_25a',52000),('gypsum_plaster',22000),('led_bulb',14000),('ceiling_light',110000),('warning_sign',5000),('tool_voltage_tester',55000),('tool_multimeter',120000),('tool_screwdriver_set',95000),('tool_pliers',75000),('tool_wire_stripper',60000),('tool_drill',0),('tool_crown_68',75000),('tool_wall_chaser',0),('tool_cable_detector',95000),('tool_pencil_level',40000),('ppe_kit',50000)),
fac(region, k) as (values ('tashkent_city',1.0),('tashkent',1.0),('syrdarya',1.03),('jizzakh',1.03),('samarkand',1.02),('andijan',1.03),('fergana',1.02),('namangan',1.03),('bukhara',1.04),('navoi',1.04),('kashkadarya',1.05),('surkhandarya',1.07),('khorezm',1.07),('karakalpakstan',1.08)),
upd as (
  update public.ew_materials m set default_price = b.price, updated_at = now()
  from base b where m.key = b.key returning m.id, m.key
)
insert into public.ew_material_prices (material_id, region, price, currency)
select u.id, f.region,
       case when b.price = 0 then 0
            else ceil(b.price * f.k / s.step) * s.step end,
       'UZS'
from upd u join base b on b.key = u.key cross join fac f
cross join lateral (select case when b.price * f.k < 10000 then 100 when b.price * f.k < 100000 then 500 else 1000 end as step) s
on conflict (material_id, region) do update set price = excluded.price, updated_at = now();
