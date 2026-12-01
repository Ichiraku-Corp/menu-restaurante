-- Textos de la carta (auditoría del 30/11, D6): el SQL de datos corrige los 7 textos como están hoy en producción,
-- respeta lo que ya se cambió a mano y corre una sola vez. Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
-- Otras pruebas cambian o borran platos: los que falten se crean para esta prueba
insert into public.dishes (category_id, name)
select (select min(id) from public.categories), x.n
from (values ('Pollo Saiyan'), ('Luffy'), ('Sanji'), ('Rengoku'), ('Kyubi'), ('Taiyaki'), ('Jugo Natural')) x(n)
where not exists (select 1 from public.dishes d where d.name = x.n);
-- Como está hoy en producción (el seed ya trae lo corregido)
update public.dishes set subtitle = 'サイヤ人じん' where name = 'Pollo Saiyan';
update public.dishes set subtitle = 'ルフ' where name = 'Luffy';
update public.dishes set subtitle = 'さん治' where name = 'Sanji';
update public.dishes set subtitle = '連合' where name = 'Rengoku';
update public.dishes set description = 'Arroz salteado con maíz, cebollín, zanahoria, jamón ahumado, gyosas y pollo agridulce.' where name = 'Kyubi';
update public.dishes set description = 'Waffles en forma de pescado. Cubierto de chocolate.' where name = 'Taiyaki';
-- Uno ya lo cambió el dueño a mano: no se toca
update public.dishes set description = 'Exprimido al momento.' where name = 'Jugo Natural';
\ir ../datos-aud-textos.sql
select prueba.ok((select string_agg(name || '=' || subtitle, ' ' order by name) from public.dishes
                  where name in ('Pollo Saiyan', 'Luffy', 'Sanji', 'Rengoku'))
                 = 'Luffy=ルフィ Pollo Saiyan=サイヤ人 Rengoku=レンゴク Sanji=サンジ',
  'los nombres en japonés quedan bien (サイヤ人, ルフィ, サンジ y レンゴク)');
select prueba.ok((select description from public.dishes where name = 'Kyubi') like '%gyozas%'
             and (select description from public.dishes where name = 'Taiyaki') = 'Waffles en forma de pescado. Cubiertos de chocolate.',
  '«gyozas» en el Kyubi y «Cubiertos de chocolate» en el Taiyaki');
select prueba.ok((select description from public.dishes where name = 'Jugo Natural') = 'Exprimido al momento.',
  'un texto que el dueño ya cambió desde Gestión no se pisa');
-- Segunda vez: no cambia nada aunque alguien vuelva a escribir lo viejo
update public.dishes set subtitle = 'ルフ' where name = 'Luffy';
\ir ../datos-aud-textos.sql
select prueba.ok((select subtitle from public.dishes where name = 'Luffy') = 'ルフ' and exists (select 1 from public.pos_kv where key = 'aud_textos_platos'),
  'corre una sola vez: la segunda no cambia nada');
rollback;
-- El seed ya trae los textos corregidos (instalaciones nuevas y pruebas)
select prueba.ok((select count(*) from public.dishes where subtitle in ('サイヤ人じん', 'ルフ', 'さん治', '連合')
                    or description like '%gyosas%' or description like '%Cubierto de chocolate%' or description = 'Perfecta para un día caluroso.') = 0,
  'el seed no trae ninguno de los textos viejos');
\echo 'TODAS LAS PRUEBAS DE TEXTOS DE LA CARTA PASARON'
